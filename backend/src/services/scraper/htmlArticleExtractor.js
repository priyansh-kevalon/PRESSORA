import { Readability } from "@mozilla/readability";
import * as cheerio from "cheerio";
import { parseHTML } from "linkedom";
import ApiError from "../../utils/ApiError.js";
import { isPrivateOrReservedIp } from "../ai/urlFetcher.js";

export const EXTRACTOR_LIMITS = Object.freeze({
  MAX_HTML_BYTES: 1024 * 1024, // 1 MB
  MAX_CONTENT_CHARS: 25000,
  MIN_CONTENT_CHARS: 80,
  MAX_HEADLINE_CHARS: 260,
  MAX_DESCRIPTION_CHARS: 600,
  MAX_AUTHOR_CHARS: 160,
  MAX_URL_CHARS: 600,
});

export const HTML_EXTRACTOR_ERROR_CODES = Object.freeze({
  INVALID_INPUT: "EXTRACTOR_INVALID_INPUT",
  HTML_TOO_LARGE: "EXTRACTOR_HTML_TOO_LARGE",
  PAYWALLED_CONTENT: "EXTRACTOR_PAYWALLED_CONTENT",
  LOGIN_REQUIRED: "EXTRACTOR_LOGIN_REQUIRED",
  INSUFFICIENT_CONTENT: "EXTRACTOR_INSUFFICIENT_CONTENT",
});

const NOISY_OR_UNSAFE_SELECTORS = [
  "script",
  "style",
  "noscript",
  "iframe",
  "object",
  "embed",
  "svg",
  "canvas",
  "form",
  "button",
  "input",
  "select",
  "textarea",
  "nav",
  "footer",
  "aside",
  "[role='navigation']",
  "[role='banner']",
  "[role='complementary']",
  "[aria-hidden='true']",
  "[hidden]",
  ".advertisement",
  ".ad-container",
  ".ad-slot",
  ".cookie-banner",
  ".newsletter-signup",
  ".comments-section",
  ".related-articles",
  ".social-share",
].join(", ");

const STRONG_PAYWALL_PATTERNS = [
  /\bsubscribe to continue reading\b/i,
  /\bthis article is for (?:paid )?subscribers\b/i,
  /\bmembers[- ]only story\b/i,
  /\balready a subscriber\b/i,
  /\bunlock (?:full access|this article)\b/i,
  /\bsubscription required to read\b/i,
];

const STRONG_LOGIN_WALL_PATTERNS = [
  /\bsign in to (?:continue )?read\b/i,
  /\blog in to (?:continue )?read\b/i,
  /\bcreate a free account to continue\b/i,
  /\bplease log ?in to view this article\b/i,
  /\benable javascript to view this site\b/i,
];

const BLOCKED_MEDIA_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "metadata.google.internal",
  "metadata",
]);

const createExtractorError = (statusCode, message, errorCode) => {
  const err = new ApiError(statusCode, message);
  err.errorCode = errorCode;
  return err;
};

const normalizePlainText = (text = "") =>
  String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const stripHtmlMarkupFromText = (raw = "") => {
  const value = String(raw || "").trim();
  if (!value) return "";
  if (!/<[a-z!/]/i.test(value)) return value;
  const $frag = cheerio.load(value);
  $frag("script, style, noscript, iframe, object, embed, svg").remove();
  return $frag.root().text();
};

const normalizeSingleLine = (text = "", maxLength = 500) =>
  normalizePlainText(text).replace(/\n+/g, " ").trim().slice(0, maxLength);

const normalizeSanitizedMetadataLine = (raw = "", maxLength = 500) =>
  normalizeSingleLine(stripHtmlMarkupFromText(raw), maxLength);

const resolveSafePublicHttpUrl = (rawCandidate = "", baseUrl = "") => {
  const candidate = String(rawCandidate || "").trim();
  if (!candidate || /^javascript:/i.test(candidate) || /^data:/i.test(candidate)) {
    return "";
  }
  try {
    const parsed = baseUrl ? new URL(candidate, baseUrl) : new URL(candidate);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return "";
    }
    if (parsed.username || parsed.password) {
      return "";
    }
    const host = parsed.hostname.toLowerCase();
    const strippedHost =
      host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
    if (
      BLOCKED_MEDIA_HOSTS.has(host) ||
      BLOCKED_MEDIA_HOSTS.has(strippedHost) ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".localhost")
    ) {
      return "";
    }
    // If host is an IP literal, disallow private/loopback/reserved addresses.
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(strippedHost) || strippedHost.includes(":")) {
      if (isPrivateOrReservedIp(strippedHost)) {
        return "";
      }
    }
    return parsed.toString().slice(0, EXTRACTOR_LIMITS.MAX_URL_CHARS);
  } catch {
    return "";
  }
};

const parseValidDate = (rawValue = "") => {
  const value = String(rawValue || "").trim();
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const extractJsonLdSignals = ($) => {
  const signals = {
    headline: "",
    description: "",
    author: "",
    publishedAt: null,
    featuredImage: "",
    isAccessibleForFree: null,
  };

  $("script[type='application/ld+json']").each((_, el) => {
    const rawJson = $(el).text();
    if (!rawJson || rawJson.length > 100000) return;

    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return;
    }

    const nodes = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.["@graph"])
        ? parsed["@graph"]
        : [parsed];

    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;

      if (
        node.isAccessibleForFree === false ||
        String(node.isAccessibleForFree).toLowerCase() === "false"
      ) {
        signals.isAccessibleForFree = false;
      }

      if (!signals.headline && typeof node.headline === "string") {
        signals.headline = node.headline;
      }
      if (!signals.description && typeof node.description === "string") {
        signals.description = node.description;
      }
      if (!signals.publishedAt && typeof node.datePublished === "string") {
        signals.publishedAt = parseValidDate(node.datePublished);
      }
      if (!signals.publishedAt && typeof node.dateModified === "string") {
        signals.publishedAt = parseValidDate(node.dateModified);
      }
      if (!signals.author && node.author) {
        const authors = Array.isArray(node.author) ? node.author : [node.author];
        const firstAuthor = authors[0];
        if (typeof firstAuthor === "string") {
          signals.author = firstAuthor;
        } else if (firstAuthor && typeof firstAuthor.name === "string") {
          signals.author = firstAuthor.name;
        }
      }
      if (!signals.featuredImage && node.image) {
        const img = Array.isArray(node.image) ? node.image[0] : node.image;
        if (typeof img === "string") {
          signals.featuredImage = img;
        } else if (img && typeof img.url === "string") {
          signals.featuredImage = img.url;
        }
      }
    }
  });

  return signals;
};

const firstMetaContent = ($, selectors = []) => {
  for (const selector of selectors) {
    const val = $(selector).first().attr("content");
    if (val && String(val).trim()) {
      return String(val).trim();
    }
  }
  return "";
};

const stripUnsafeAttributes = ($) => {
  $("*").each((_, el) => {
    const attribs = el.attribs || {};
    for (const name of Object.keys(attribs)) {
      const lower = name.toLowerCase();
      if (lower.startsWith("on")) {
        $(el).removeAttr(name);
      } else if (
        (lower === "href" || lower === "src") &&
        /^\s*(?:javascript|vbscript):/i.test(String(attribs[name]))
      ) {
        $(el).removeAttr(name);
      }
    }
  });
};

const htmlBlocksToPlainText = (fragmentHtml = "") => {
  if (!fragmentHtml || !String(fragmentHtml).trim()) return "";
  const $frag = cheerio.load(fragmentHtml);
  const blocks = [];
  $frag("h1, h2, h3, h4, p, li, blockquote").each((_, el) => {
    // Avoid duplicating parent blocks that contain nested <p>/<li> children.
    if ($frag(el).find("p, li, blockquote").length > 0) return;
    const text = normalizeSingleLine($frag(el).text(), 5000);
    if (text.length >= 2) {
      blocks.push(text);
    }
  });
  if (blocks.length > 0) {
    return blocks.join("\n\n");
  }
  return normalizePlainText($frag.root().text());
};

const truncateAtWordBoundary = (text = "", maxChars = EXTRACTOR_LIMITS.MAX_CONTENT_CHARS) => {
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > maxChars * 0.7) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced.trim();
};

/**
 * Extracts sanitized, plain-text structured article data from raw external HTML
 * using Cheerio + linkedom + @mozilla/readability without executing JavaScript.
 */
export const extractArticleFromHtml = (
  rawHtml,
  {
    url = "",
    maxHtmlBytes = EXTRACTOR_LIMITS.MAX_HTML_BYTES,
    maxContentChars = EXTRACTOR_LIMITS.MAX_CONTENT_CHARS,
    minContentChars = EXTRACTOR_LIMITS.MIN_CONTENT_CHARS,
  } = {}
) => {
  if (typeof rawHtml !== "string" || !rawHtml.trim()) {
    throw createExtractorError(
      400,
      "HTML content is empty or invalid.",
      HTML_EXTRACTOR_ERROR_CODES.INVALID_INPUT
    );
  }

  const byteSize = Buffer.byteLength(rawHtml, "utf8");
  if (byteSize > maxHtmlBytes) {
    throw createExtractorError(
      400,
      `HTML response exceeds maximum extractor limit (${Math.round(maxHtmlBytes / 1024)}KB).`,
      HTML_EXTRACTOR_ERROR_CODES.HTML_TOO_LARGE
    );
  }

  const $ = cheerio.load(rawHtml);
  const jsonLd = extractJsonLdSignals($);

  const hasPasswordLoginForm = $("form input[type='password']").length > 0;
  const canonicalRaw =
    $("link[rel='canonical']").first().attr("href") ||
    firstMetaContent($, ["meta[property='og:url']", "meta[name='twitter:url']"]);
  const canonicalUrl =
    resolveSafePublicHttpUrl(canonicalRaw, url) || resolveSafePublicHttpUrl(url);

  const headlineCandidate =
    firstMetaContent($, [
      "meta[property='og:title']",
      "meta[name='twitter:title']",
    ]) ||
    jsonLd.headline ||
    $("article h1, main h1, h1").first().text() ||
    $("title").first().text();

  const descriptionCandidate =
    firstMetaContent($, [
      "meta[property='og:description']",
      "meta[name='description']",
      "meta[name='twitter:description']",
    ]) || jsonLd.description;

  const authorCandidate =
    firstMetaContent($, [
      "meta[name='author']",
      "meta[property='article:author']",
      "meta[name='parsely-author']",
      "meta[name='dc.creator']",
    ]) ||
    jsonLd.author ||
    $("[rel='author'], .author-name, .byline").first().text();

  const publishedRaw =
    firstMetaContent($, [
      "meta[property='article:published_time']",
      "meta[name='publishdate']",
      "meta[name='pubdate']",
      "meta[property='og:updated_time']",
    ]) || $("time[datetime]").first().attr("datetime");

  const publishedAt = parseValidDate(publishedRaw) || jsonLd.publishedAt || null;

  const featuredImageRaw =
    firstMetaContent($, [
      "meta[property='og:image']",
      "meta[name='twitter:image']",
      "meta[property='og:image:secure_url']",
    ]) || jsonLd.featuredImage;
  const featuredImage = resolveSafePublicHttpUrl(
    featuredImageRaw,
    canonicalUrl || url
  );

  const languageHint = normalizeSingleLine(
    $("html").attr("lang") ||
      firstMetaContent($, ["meta[property='og:locale']"]) ||
      "",
    32
  );

  // Strip scripts, forms, navigation, ads, hidden elements, and inline event handlers
  // before Readability parsing so untrusted markup never enters output.
  $(NOISY_OR_UNSAFE_SELECTORS).remove();
  $(
    "[style*='display:none' i], [style*='display: none' i], [style*='visibility:hidden' i], [style*='visibility: hidden' i]"
  ).remove();
  stripUnsafeAttributes($);

  const sanitizedHtml = $.html();
  const { document } = parseHTML(sanitizedHtml);
  const parsedArticle = new Readability(document, {
    charThreshold: 60,
  }).parse();

  const readabilityText = htmlBlocksToPlainText(parsedArticle?.content || "");
  const fallbackContainer = $("article, main, [role='main']").first();
  const fallbackHtml =
    fallbackContainer.length > 0 ? fallbackContainer.html() : $("body").html();
  const fallbackText = htmlBlocksToPlainText(fallbackHtml || "");

  let content = readabilityText.length >= fallbackText.length * 0.5
    ? readabilityText
    : fallbackText;
  if (!content && parsedArticle?.textContent) {
    content = normalizePlainText(parsedArticle.textContent);
  }
  content = truncateAtWordBoundary(normalizePlainText(content), maxContentChars);

  const rawBodyTextForGateCheck = normalizePlainText($("body").text());

  if (jsonLd.isAccessibleForFree === false && content.length < 1200) {
    throw createExtractorError(
      400,
      "Target article is marked as subscription/paywall-restricted and cannot be scraped.",
      HTML_EXTRACTOR_ERROR_CODES.PAYWALLED_CONTENT
    );
  }

  if (
    STRONG_PAYWALL_PATTERNS.some((pattern) =>
      pattern.test(`${content} ${rawBodyTextForGateCheck.slice(0, 2000)}`)
    ) &&
    content.length < 900
  ) {
    throw createExtractorError(
      400,
      "Target URL appears to be behind a paywall and cannot be scraped.",
      HTML_EXTRACTOR_ERROR_CODES.PAYWALLED_CONTENT
    );
  }

  if (
    (hasPasswordLoginForm && content.length < 600) ||
    (STRONG_LOGIN_WALL_PATTERNS.some((pattern) =>
      pattern.test(`${content} ${rawBodyTextForGateCheck.slice(0, 2000)}`)
    ) &&
      content.length < 700)
  ) {
    throw createExtractorError(
      400,
      "Target URL requires login or JavaScript challenge and cannot be scraped.",
      HTML_EXTRACTOR_ERROR_CODES.LOGIN_REQUIRED
    );
  }

  if (content.length < minContentChars) {
    throw createExtractorError(
      400,
      "Target URL did not contain enough readable article text.",
      HTML_EXTRACTOR_ERROR_CODES.INSUFFICIENT_CONTENT
    );
  }

  const headline = normalizeSanitizedMetadataLine(
    parsedArticle?.title || headlineCandidate || "",
    EXTRACTOR_LIMITS.MAX_HEADLINE_CHARS
  );
  const description = normalizeSanitizedMetadataLine(
    descriptionCandidate || parsedArticle?.excerpt || content.slice(0, 320),
    EXTRACTOR_LIMITS.MAX_DESCRIPTION_CHARS
  );
  const author = normalizeSanitizedMetadataLine(
    parsedArticle?.byline || authorCandidate || "",
    EXTRACTOR_LIMITS.MAX_AUTHOR_CHARS
  );

  const wordCount = content
    .split(/\s+/)
    .filter((token) => token.length > 0).length;

  return {
    headline,
    content,
    description,
    author,
    publishedAt,
    featuredImage,
    canonicalUrl,
    languageHint,
    wordCount,
  };
};
