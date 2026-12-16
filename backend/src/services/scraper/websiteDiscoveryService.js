import * as cheerio from "cheerio";
import CollectedNews from "../../models/CollectedNews.js";
import ApiError from "../../utils/ApiError.js";
import {
  resolveSafeExternalTarget,
  SSRF_SECURITY_ERROR_CODES,
} from "../ai/urlFetcher.js";
import {
  canonicalizeUrlForDedup,
  computeCanonicalNewsHash,
  normalizeHttpUrl,
} from "../news/rssParserService.js";
import {
  assertRobotsAllowed,
  checkRobotsPermission,
  fetchWithRobotsCompliance,
  ROBOTS_ERROR_CODES,
} from "./robotsTxtService.js";

export const DISCOVERY_LIMITS = Object.freeze({
  MAX_SITEMAP_DOCUMENTS: 3,
  MAX_SITEMAP_BYTES: 1024 * 1024, // 1 MB
  MAX_SITEMAP_INDEX_LOOKAHEAD: 30,
  MAX_HOMEPAGE_PAGES: 1,
  MAX_CANDIDATE_LINKS: 40,
  MAX_RAW_LINKS_SCANNED: 250,
  MAX_SKIPPED_RECORDED: 120,
  MAX_RSS_HINTS: 10,
  DEFAULT_TIMEOUT_MS: 8000,
});

const clampOptionalDiscoveryLimit = (value, fallback, maximum) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(maximum, Math.max(0, parsed));
};

const EXCLUDED_CONTAINER_SELECTOR = [
  "nav",
  "footer",
  "aside",
  "form",
  "[role='navigation']",
  "[role='banner']",
  "[role='contentinfo']",
  "[role='complementary']",
  "[aria-hidden='true']",
  "[hidden]",
  ".nav",
  ".navbar",
  ".menu",
  ".site-header",
  ".header",
  ".footer",
  ".sidebar",
  ".advertisement",
  ".ad",
  ".ads",
  ".ad-container",
  ".ad-slot",
  ".promo",
  ".sponsored",
  ".cookie-banner",
  ".newsletter",
  ".newsletter-signup",
  ".social-share",
  ".pagination",
  ".pager",
].join(", ");

const BINARY_OR_ASSET_EXTENSION_REGEX =
  /\.(?:jpe?g|png|gif|webp|svg|ico|avif|bmp|tiff?|pdf|docx?|xlsx?|pptx?|zip|rar|7z|tar|gz|bz2|mp3|mp4|m4a|wav|avi|mov|wmv|flv|webm|css|m?js|json|xml|rss|atom|woff2?|ttf|otf|eot|apk|exe|dmg|iso|csv)$/i;

const NON_ARTICLE_SEGMENT_REGEX =
  /^(?:login|signin|sign-in|logout|register|signup|sign-up|auth|oauth|sso|account|profile|settings|password|forgot-password|reset-password|tag|tags|topic|topics|category|categories|section|sections|author|authors|contributor|contributors|writers|page|search|subscribe|subscription|membership|pricing|checkout|cart|about|about-us|contact|contact-us|privacy|privacy-policy|terms|terms-of-service|cookie-policy|cookies|advertise|advertisement|sponsored|ads|ad|promo|careers|jobs|wp-admin|wp-login|wp-json|wp-content|feed|rss|atom|sitemap|archive|archives|newsletter|home|index)$/i;

const PAGINATION_OR_FILTER_QUERY_KEYS = new Set([
  "page",
  "paged",
  "p",
  "offset",
  "cursor",
  "s",
  "search",
  "q",
  "query",
  "filter",
  "sort",
  "order",
  "tag",
  "category",
  "author",
]);

const RSS_LINK_MIME_TYPES = new Set([
  "application/rss+xml",
  "application/atom+xml",
  "application/feed+json",
  "application/rdf+xml",
]);

const parseValidLastModified = (rawValue = "") => {
  const trimmed = String(rawValue || "").trim();
  if (!trimmed) return null;
  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) return null;
  // Ignore implausible pre-1990 or far-future (>7 days ahead) dates
  const minMs = Date.UTC(1990, 0, 1);
  const maxMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
  if (parsedMs < minMs || parsedMs > maxMs) return null;
  return new Date(parsedMs);
};

const isExcludedAnchorElement = ($, $anchor) => {
  if ($anchor.closest(EXCLUDED_CONTAINER_SELECTOR).length > 0) {
    return true;
  }
  // Top-level site <header> is navigation chrome; <header> inside <article> is valid article header.
  if (
    $anchor.closest("header").length > 0 &&
    $anchor.closest("article").length === 0
  ) {
    return true;
  }
  const relTokens = String($anchor.attr("rel") || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (relTokens.includes("sponsored")) {
    return true;
  }
  return false;
};

const stripCommonPageExtension = (segment = "") =>
  String(segment || "").replace(/\.(?:html?|php|aspx?|jsp)$/i, "");

const classifyCandidateUrlStructure = (
  parsed,
  { discoveredFrom = "homepage", anchorText = "", inArticleTag = false } = {}
) => {
  const pathname = parsed.pathname || "/";
  if (pathname === "/" || /^\/(?:index\.(?:html?|php|aspx?|jsp)|home\/?)$/i.test(pathname)) {
    return { eligible: false, reason: "non_article_path" };
  }

  if (BINARY_OR_ASSET_EXTENSION_REGEX.test(pathname)) {
    return { eligible: false, reason: "binary_or_asset" };
  }

  const segments = pathname
    .split("/")
    .map((seg) => seg.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return { eligible: false, reason: "non_article_path" };
  }

  if (
    segments.some((seg) =>
      NON_ARTICLE_SEGMENT_REGEX.test(stripCommonPageExtension(seg))
    )
  ) {
    return { eligible: false, reason: "non_article_path" };
  }

  for (const key of parsed.searchParams.keys()) {
    if (PAGINATION_OR_FILTER_QUERY_KEYS.has(String(key).toLowerCase())) {
      return { eligible: false, reason: "non_article_path" };
    }
  }

  if (discoveredFrom === "homepage") {
    const cleanAnchor = String(anchorText || "").replace(/\s+/g, " ").trim();
    const lastSeg = segments[segments.length - 1] || "";
    const looksLikeSlugOrDatedPath =
      segments.length >= 2 ||
      /\d{4}/.test(pathname) ||
      (lastSeg.includes("-") && lastSeg.length >= 12) ||
      /\d+$/.test(lastSeg);

    if (!looksLikeSlugOrDatedPath && !(inArticleTag && cleanAnchor.length >= 12)) {
      return { eligible: false, reason: "non_article_path" };
    }
  }

  return { eligible: true, reason: "" };
};

const parseSitemapXmlDocument = (xmlText = "", baseOrigin = "") => {
  const raw = String(xmlText || "").trim();
  if (!raw || !raw.includes("<")) {
    return { valid: false, type: "invalid", entries: [], childSitemaps: [] };
  }

  const $ = cheerio.load(raw, { xmlMode: true });
  const rootEl = $.root().children().first();
  const rootName = String(rootEl?.[0]?.tagName || rootEl?.[0]?.name || "")
    .toLowerCase()
    .replace(/^[^:]+:/, "");

  const hasSitemapIndex =
    rootName === "sitemapindex" || $("sitemapindex > sitemap").length > 0;
  const hasUrlSet = rootName === "urlset" || $("urlset > url").length > 0;

  if (!hasSitemapIndex && !hasUrlSet) {
    return { valid: false, type: "invalid", entries: [], childSitemaps: [] };
  }

  if (hasSitemapIndex) {
    const childSitemaps = [];
    $("sitemapindex > sitemap").each((_idx, el) => {
      const loc = $(el).find("loc").first().text().trim();
      const lastModRaw = $(el).find("lastmod").first().text().trim();
      if (!loc || loc.length > 2000) return;
      try {
        const resolved = new URL(loc, baseOrigin);
        resolved.hash = "";
        childSitemaps.push({
          url: resolved.toString(),
          lastModified: parseValidLastModified(lastModRaw),
        });
      } catch {
        // Ignore malformed sitemap <loc>
      }
    });

    childSitemaps.sort((a, b) => {
      const aTime = a.lastModified ? a.lastModified.getTime() : 0;
      const bTime = b.lastModified ? b.lastModified.getTime() : 0;
      return bTime - aTime;
    });

    return {
      valid: true,
      type: "sitemapindex",
      entries: [],
      childSitemaps,
    };
  }

  const entries = [];
  $("urlset > url").each((_idx, el) => {
    const loc = $(el).find("loc").first().text().trim();
    const lastModRaw = $(el).find("lastmod").first().text().trim();
    if (!loc || loc.length > 2000) return;
    try {
      const resolved = new URL(loc, baseOrigin);
      resolved.hash = "";
      entries.push({
        url: resolved.toString(),
        lastModified: parseValidLastModified(lastModRaw),
        discoveredFrom: "sitemap",
        titleHint: "",
      });
    } catch {
      // Ignore malformed <url><loc>
    }
  });

  entries.sort((a, b) => {
    const aTime = a.lastModified ? a.lastModified.getTime() : 0;
    const bTime = b.lastModified ? b.lastModified.getTime() : 0;
    return bTime - aTime;
  });

  return {
    valid: true,
    type: "urlset",
    entries,
    childSitemaps: [],
  };
};

const extractHomepageLinksAndFeeds = (
  htmlText = "",
  homepageUrl = "",
  expectedOrigin = ""
) => {
  const raw = String(htmlText || "").trim();
  if (!raw || !/<[a-z!/]/i.test(raw)) {
    return {
      usable: false,
      rawLinks: [],
      skippedLinks: [],
      rawRssLinks: [],
    };
  }

  const $ = cheerio.load(raw);
  const rawRssLinks = [];
  const seenRss = new Set();

  $("link[rel~='alternate']").each((_idx, el) => {
    const type = String($(el).attr("type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const href = String($(el).attr("href") || "").trim();
    if (!href || !RSS_LINK_MIME_TYPES.has(type)) return;
    try {
      const resolved = new URL(href, homepageUrl || expectedOrigin);
      resolved.hash = "";
      const cleanHref = resolved.toString();
      if (!seenRss.has(cleanHref)) {
        seenRss.add(cleanHref);
        rawRssLinks.push({
          url: cleanHref,
          type,
          title: String($(el).attr("title") || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 160),
        });
      }
    } catch {
      // Ignore invalid alternate link href
    }
  });

  const rawLinks = [];
  const skippedLinks = [];
  const seenUrls = new Set();

  $("a[href]").each((_idx, el) => {
    if (
      rawLinks.length + skippedLinks.length >=
      DISCOVERY_LIMITS.MAX_RAW_LINKS_SCANNED
    ) {
      return false;
    }

    const $el = $(el);
    const rawHref = String($el.attr("href") || "").trim();
    if (
      !rawHref ||
      rawHref.startsWith("#") ||
      /^(?:javascript|mailto|tel|data):/i.test(rawHref)
    ) {
      return undefined;
    }

    let resolvedUrl;
    try {
      const parsed = new URL(rawHref, homepageUrl || expectedOrigin);
      parsed.hash = "";
      resolvedUrl = parsed.toString();
    } catch {
      skippedLinks.push({
        url: rawHref.slice(0, 300),
        reason: "malformed_url",
        discoveredFrom: "homepage",
      });
      return undefined;
    }

    if (seenUrls.has(resolvedUrl)) {
      return undefined;
    }
    seenUrls.add(resolvedUrl);

    if (isExcludedAnchorElement($, $el)) {
      skippedLinks.push({
        url: resolvedUrl,
        reason: "navigation_or_ad_element",
        discoveredFrom: "homepage",
      });
      return undefined;
    }

    const anchorText = $el.text().replace(/\s+/g, " ").trim().slice(0, 220);
    const inArticleTag = $el.closest("article").length > 0;

    rawLinks.push({
      url: resolvedUrl,
      discoveredFrom: "homepage",
      titleHint: anchorText,
      lastModified: null,
      inArticleTag,
    });
    return undefined;
  });

  return {
    usable: true,
    rawLinks,
    skippedLinks,
    rawRssLinks,
  };
};

/**
 * Bounded article-link discovery from a configured website URL.
 * Validates strict exact-origin, SSRF, and robots.txt rules, strips tracking
 * parameters, and batch-checks CollectedNews to skip already-imported items.
 * Never persists Articles or CollectedNews records.
 */
export const discoverWebsiteArticles = async ({
  organizationId = null,
  websiteUrl,
  maxCandidates = DISCOVERY_LIMITS.MAX_CANDIDATE_LINKS,
  timeoutMs = DISCOVERY_LIMITS.DEFAULT_TIMEOUT_MS,
  checkExistingDuplicates = true,
  // Optional runtime-only budgets; defaults intentionally preserve Batch 3A behavior.
  useSitemap = true,
  useHomepage = true,
  maxSitemapDocuments = DISCOVERY_LIMITS.MAX_SITEMAP_DOCUMENTS,
  maxHomepagePages = DISCOVERY_LIMITS.MAX_HOMEPAGE_PAGES,
} = {}) => {
  const { url: validatedBaseUrl } = await resolveSafeExternalTarget(websiteUrl);
  const expectedOrigin = validatedBaseUrl.origin;
  const effectiveMaxCandidates = Math.min(
    Math.max(Number.parseInt(maxCandidates, 10) || DISCOVERY_LIMITS.MAX_CANDIDATE_LINKS, 1),
    DISCOVERY_LIMITS.MAX_CANDIDATE_LINKS
  );
  const effectiveMaxSitemapDocuments = useSitemap
    ? clampOptionalDiscoveryLimit(
        maxSitemapDocuments,
        DISCOVERY_LIMITS.MAX_SITEMAP_DOCUMENTS,
        DISCOVERY_LIMITS.MAX_SITEMAP_DOCUMENTS
      )
    : 0;
  const effectiveMaxHomepagePages = useHomepage
    ? clampOptionalDiscoveryLimit(
        maxHomepagePages,
        DISCOVERY_LIMITS.MAX_HOMEPAGE_PAGES,
        DISCOVERY_LIMITS.MAX_HOMEPAGE_PAGES
      )
    : 0;

  const robotsMeta = await checkRobotsPermission(validatedBaseUrl.toString(), {
    timeoutMs,
  });

  // Fail closed when origin-level robots.txt policy cannot be verified or blocks access.
  if (
    robotsMeta.status === "unavailable" ||
    robotsMeta.status === "access_restricted"
  ) {
    const err = new ApiError(
      403,
      `Robots.txt policy for ${expectedOrigin} is ${robotsMeta.status}; discovery blocked for compliance.`
    );
    err.errorCode =
      robotsMeta.status === "unavailable"
        ? ROBOTS_ERROR_CODES.UNAVAILABLE
        : ROBOTS_ERROR_CODES.DISALLOWED;
    throw err;
  }

  const warnings = [];
  const skipped = [];
  const pushSkipped = (entry) => {
    if (skipped.length < DISCOVERY_LIMITS.MAX_SKIPPED_RECORDED) {
      skipped.push(entry);
    }
  };

  // 1. Fetch & parse up to MAX_SITEMAP_DOCUMENTS exact-origin sitemaps (<= 1 MB each).
  const initialSitemapQueue = useSitemap ? [...(robotsMeta.sitemaps || [])] : [];
  const fallbackSitemapUrl = `${expectedOrigin}/sitemap.xml`;
  let fallbackQueued = initialSitemapQueue.includes(fallbackSitemapUrl);
  if (useSitemap && initialSitemapQueue.length === 0) {
    initialSitemapQueue.push(fallbackSitemapUrl);
    fallbackQueued = true;
  }

  const sitemapQueue = [...initialSitemapQueue];
  const visitedSitemaps = new Set();
  const discoveredEntries = [];
  let sitemapsFetched = 0;
  let validSitemapParsed = 0;

  while (
    useSitemap &&
    sitemapQueue.length > 0 &&
    sitemapsFetched < effectiveMaxSitemapDocuments
  ) {
    const candidateSitemapUrl = sitemapQueue.shift();
    if (!candidateSitemapUrl || visitedSitemaps.has(candidateSitemapUrl)) {
      continue;
    }

    let parsedSitemapTarget;
    try {
      const resolved = await resolveSafeExternalTarget(candidateSitemapUrl);
      parsedSitemapTarget = resolved.url;
    } catch {
      pushSkipped({
        url: candidateSitemapUrl,
        reason: "ssrf_blocked",
        discoveredFrom: "sitemap",
      });
      continue;
    }

    if (parsedSitemapTarget.origin !== expectedOrigin) {
      pushSkipped({
        url: candidateSitemapUrl,
        reason: "off_origin",
        discoveredFrom: "sitemap",
      });
      continue;
    }

    visitedSitemaps.add(candidateSitemapUrl);
    sitemapsFetched += 1;

    try {
      const { finalUrl, rawText } = await fetchWithRobotsCompliance(
        parsedSitemapTarget.toString(),
        {
          accept: "application/xml, text/xml, text/plain;q=0.8",
          timeoutMs,
          maxBytes: DISCOVERY_LIMITS.MAX_SITEMAP_BYTES,
          allowedContentTypes: ["application/xml", "text/xml", "text/plain"],
          robotsTimeoutMs: timeoutMs,
          allowedOrigin: expectedOrigin,
        }
      );

      if (new URL(finalUrl).origin !== expectedOrigin) {
        warnings.push(
          `Skipped sitemap redirect to off-origin location (${finalUrl}).`
        );
        continue;
      }

      const parsedXml = parseSitemapXmlDocument(rawText, expectedOrigin);
      if (!parsedXml.valid) {
        warnings.push(`Ignored invalid sitemap XML from ${candidateSitemapUrl}.`);
        continue;
      }

      validSitemapParsed += 1;

      if (parsedXml.type === "sitemapindex") {
        const remainingBudget =
          effectiveMaxSitemapDocuments - sitemapsFetched;
        let acceptedFromIndex = 0;

        for (const child of parsedXml.childSitemaps.slice(
          0,
          DISCOVERY_LIMITS.MAX_SITEMAP_INDEX_LOOKAHEAD
        )) {
          if (acceptedFromIndex >= remainingBudget) {
            break;
          }
          if (!child?.url || visitedSitemaps.has(child.url)) {
            continue;
          }

          let parsedChildTarget;
          try {
            const resolvedChild = await resolveSafeExternalTarget(child.url);
            parsedChildTarget = resolvedChild.url;
          } catch {
            pushSkipped({
              url: child.url,
              reason: "ssrf_blocked",
              discoveredFrom: "sitemap",
            });
            continue;
          }

          if (parsedChildTarget.origin !== expectedOrigin) {
            pushSkipped({
              url: child.url,
              reason: "off_origin",
              discoveredFrom: "sitemap",
            });
            continue;
          }

          const cleanChildUrl = parsedChildTarget.toString();
          if (
            visitedSitemaps.has(cleanChildUrl) ||
            sitemapQueue.includes(cleanChildUrl)
          ) {
            continue;
          }

          sitemapQueue.push(cleanChildUrl);
          acceptedFromIndex += 1;
        }
      } else {
        for (const entry of parsedXml.entries) {
          discoveredEntries.push(entry);
          if (discoveredEntries.length >= DISCOVERY_LIMITS.MAX_RAW_LINKS_SCANNED) {
            break;
          }
        }
      }
    } catch (err) {
      if (err?.errorCode === "DISCOVERY_OFF_ORIGIN_REDIRECT") {
        warnings.push(`Blocked off-origin sitemap redirect: ${err.message}`);
      } else if (SSRF_SECURITY_ERROR_CODES.has(err?.errorCode)) {
        warnings.push(`Blocked unsafe sitemap URL (${candidateSitemapUrl}): ${err.message}`);
      } else if (err?.statusCode === 403 && err?.errorCode === ROBOTS_ERROR_CODES.DISALLOWED) {
        warnings.push(`Sitemap disallowed by robots.txt (${candidateSitemapUrl}).`);
      } else {
        warnings.push(`Unable to read sitemap (${candidateSitemapUrl}): ${err.message}`);
      }
    }

    if (
      useSitemap &&
      sitemapQueue.length === 0 &&
      validSitemapParsed === 0 &&
      !fallbackQueued &&
      sitemapsFetched < effectiveMaxSitemapDocuments
    ) {
      sitemapQueue.push(fallbackSitemapUrl);
      fallbackQueued = true;
    }
  }

  // 2. Fetch at most 1 homepage page for article links and RSS autodiscovery hints.
  let homepageFetched = 0;
  const rssHints = [];

  if (useHomepage && homepageFetched < effectiveMaxHomepagePages) {
    try {
      homepageFetched += 1;
      const { finalUrl, rawText } = await fetchWithRobotsCompliance(
        validatedBaseUrl.toString(),
        {
          accept: "text/html, application/xhtml+xml;q=0.9",
          timeoutMs,
          maxBytes: DISCOVERY_LIMITS.MAX_SITEMAP_BYTES,
          allowedContentTypes: ["text/html", "application/xhtml+xml"],
          robotsTimeoutMs: timeoutMs,
          allowedOrigin: expectedOrigin,
        }
      );

      if (new URL(finalUrl).origin !== expectedOrigin) {
        warnings.push(
          `Skipped homepage links after off-origin redirect to ${finalUrl}.`
        );
      } else {
        const extractedHomepage = extractHomepageLinksAndFeeds(
          rawText,
          finalUrl,
          expectedOrigin
        );
        if (!extractedHomepage.usable) {
          warnings.push("Homepage returned an empty or unusable HTML document.");
        } else {
          for (const item of extractedHomepage.skippedLinks) {
            pushSkipped(item);
          }

          for (const hint of extractedHomepage.rawRssLinks) {
            if (rssHints.length >= DISCOVERY_LIMITS.MAX_RSS_HINTS) break;
            try {
              const { url: parsedFeedUrl } = await resolveSafeExternalTarget(hint.url);
              if (parsedFeedUrl.origin !== expectedOrigin) {
                continue;
              }
              rssHints.push({
                url: parsedFeedUrl.toString(),
                type: hint.type,
                title: hint.title,
              });
            } catch {
              // Drop unsafe or malformed RSS autodiscovery hints
            }
          }

          for (const link of extractedHomepage.rawLinks) {
            if (discoveredEntries.length >= DISCOVERY_LIMITS.MAX_RAW_LINKS_SCANNED) {
              break;
            }
            discoveredEntries.push(link);
          }
        }
      }
    } catch (err) {
      if (err?.errorCode === "DISCOVERY_OFF_ORIGIN_REDIRECT") {
        warnings.push(`Blocked off-origin homepage redirect: ${err.message}`);
      } else {
        warnings.push(`Unable to scan homepage (${validatedBaseUrl.toString()}): ${err.message}`);
      }
    }
  }

  // 3. Lexical origin, structural, and intra-batch canonical deduplication.
  const seenCanonicalHashes = new Set();
  const lexicallyEligible = [];

  for (const entry of discoveredEntries) {
    let rawUrl = String(entry.url || "").trim();
    if (!rawUrl || rawUrl.length > 2000) {
      pushSkipped({
        url: rawUrl.slice(0, 300),
        reason: "malformed_url",
        discoveredFrom: entry.discoveredFrom,
      });
      continue;
    }

    let parsedBasic;
    try {
      parsedBasic = new URL(rawUrl, expectedOrigin);
      parsedBasic.hash = "";
      rawUrl = parsedBasic.toString();
    } catch {
      pushSkipped({
        url: rawUrl.slice(0, 300),
        reason: "malformed_url",
        discoveredFrom: entry.discoveredFrom,
      });
      continue;
    }

    if (parsedBasic.origin !== expectedOrigin) {
      pushSkipped({
        url: rawUrl,
        reason: "off_origin",
        discoveredFrom: entry.discoveredFrom,
      });
      continue;
    }

    const classification = classifyCandidateUrlStructure(parsedBasic, {
      discoveredFrom: entry.discoveredFrom,
      anchorText: entry.titleHint,
      inArticleTag: Boolean(entry.inArticleTag),
    });

    if (!classification.eligible) {
      pushSkipped({
        url: rawUrl,
        reason: classification.reason,
        discoveredFrom: entry.discoveredFrom,
      });
      continue;
    }

    const uncappedNormalizedUrl = normalizeHttpUrl(rawUrl, "", 2048);
    const canonicalUrl = canonicalizeUrlForDedup(uncappedNormalizedUrl);
    const canonicalUrlHash = computeCanonicalNewsHash({
      originalUrl: uncappedNormalizedUrl,
    });

    if (!canonicalUrl || !canonicalUrlHash) {
      pushSkipped({
        url: rawUrl,
        reason: "malformed_url",
        discoveredFrom: entry.discoveredFrom,
      });
      continue;
    }

    if (seenCanonicalHashes.has(canonicalUrlHash)) {
      pushSkipped({
        url: rawUrl,
        reason: "duplicate_in_batch",
        discoveredFrom: entry.discoveredFrom,
      });
      continue;
    }

    seenCanonicalHashes.add(canonicalUrlHash);
    lexicallyEligible.push({
      url: uncappedNormalizedUrl,
      canonicalUrl,
      canonicalUrlHash,
      discoveredFrom: entry.discoveredFrom,
      titleHint: entry.titleHint || "",
      lastModified: entry.lastModified || null,
    });
  }

  // 4. Batch-check existing CollectedNews in the same organization before validating/capping candidates.
  let uncollectedCandidates = lexicallyEligible;
  let alreadyCollectedCount = 0;

  if (
    checkExistingDuplicates &&
    organizationId &&
    lexicallyEligible.length > 0
  ) {
    const candidateHashes = lexicallyEligible.map((c) => c.canonicalUrlHash);
    const existingDocs = await CollectedNews.find({
      organization: organizationId,
      canonicalUrlHash: { $in: candidateHashes },
    })
      .select("_id canonicalUrlHash")
      .lean();

    const existingHashSet = new Set(
      existingDocs.map((doc) => doc.canonicalUrlHash).filter(Boolean)
    );

    if (existingHashSet.size > 0) {
      const remaining = [];
      for (const candidate of lexicallyEligible) {
        if (existingHashSet.has(candidate.canonicalUrlHash)) {
          alreadyCollectedCount += 1;
          pushSkipped({
            url: candidate.url,
            reason: "already_collected",
            discoveredFrom: candidate.discoveredFrom,
          });
        } else {
          remaining.push(candidate);
        }
      }
      uncollectedCandidates = remaining;
    }
  }

  // 5. Enforce candidate cap, SSRF validation, exact-origin confirmation, and robots.txt checks.
  const finalCandidates = [];

  for (const candidate of uncollectedCandidates) {
    if (finalCandidates.length >= effectiveMaxCandidates) {
      pushSkipped({
        url: candidate.url,
        reason: "limit_reached",
        discoveredFrom: candidate.discoveredFrom,
      });
      continue;
    }

    try {
      const { url: safeTargetUrl } = await resolveSafeExternalTarget(candidate.url);
      if (safeTargetUrl.origin !== expectedOrigin) {
        pushSkipped({
          url: candidate.url,
          reason: "off_origin",
          discoveredFrom: candidate.discoveredFrom,
        });
        continue;
      }
    } catch {
      pushSkipped({
        url: candidate.url,
        reason: "ssrf_blocked",
        discoveredFrom: candidate.discoveredFrom,
      });
      continue;
    }

    let candidateRobots;
    try {
      candidateRobots = await checkRobotsPermission(candidate.url, {
        timeoutMs,
      });
    } catch {
      pushSkipped({
        url: candidate.url,
        reason: "robots_unavailable",
        discoveredFrom: candidate.discoveredFrom,
      });
      continue;
    }

    if (!candidateRobots.allowed) {
      pushSkipped({
        url: candidate.url,
        reason:
          candidateRobots.status === "unavailable"
            ? "robots_unavailable"
            : "robots_disallowed",
        discoveredFrom: candidate.discoveredFrom,
      });
      continue;
    }

    finalCandidates.push(candidate);
  }

  return {
    websiteUrl: validatedBaseUrl.toString(),
    origin: expectedOrigin,
    limits: {
      maxSitemapDocuments: effectiveMaxSitemapDocuments,
      maxSitemapBytes: DISCOVERY_LIMITS.MAX_SITEMAP_BYTES,
      maxHomepagePages: effectiveMaxHomepagePages,
      maxCandidateLinks: effectiveMaxCandidates,
    },
    robots: {
      status: robotsMeta.status,
      allowedRoot: robotsMeta.allowed,
      crawlDelayMs: robotsMeta.crawlDelayMs || 0,
      robotsUrl: robotsMeta.robotsUrl,
      sitemaps: robotsMeta.sitemaps || [],
    },
    stats: {
      sitemapsFetched,
      homepageFetched,
      rawLinksScanned: discoveredEntries.length,
      eligibleCandidates: finalCandidates.length,
      skippedCount: skipped.length,
      alreadyCollectedCount,
    },
    candidates: finalCandidates,
    skipped,
    rssHints,
    warnings,
  };
};

// Re-exported for verification/caller convenience without duplicating robots helper calls.
export const verifyDiscoveryRootPermission = assertRobotsAllowed;
