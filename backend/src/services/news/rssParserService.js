import crypto from "node:crypto";
import Parser from "rss-parser";
import env from "../../config/env.js";
import ApiError from "../../utils/ApiError.js";
import { stripUnsafeHtmlAndCode } from "../ai/aiProvider.js";
import { fetchSafeExternalText } from "../ai/urlFetcher.js";

const feedParser = new Parser({
  customFields: {
    feed: ["language", "subtitle"],
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: true }],
      ["content:encoded", "contentEncoded"],
      ["dc:creator", "dcCreator"],
      ["summary", "atomSummary"],
      ["author", "rawAuthor"],
    ],
  },
});

const stripHtmlTags = (input = "") =>
  stripUnsafeHtmlAndCode(input)
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

export const normalizeHttpUrl = (
  rawUrl = "",
  baseUrl = "",
  maxLength = 600
) => {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return "";
    }
    parsed.hash = "";
    const normalized = parsed.toString();
    return maxLength > 0 ? normalized.slice(0, maxLength) : normalized;
  } catch {
    return "";
  }
};

export const canonicalizeUrlForDedup = (rawUrl = "") => {
  const normalized = normalizeHttpUrl(rawUrl, "", 2048);
  if (!normalized) return "";
  try {
    const parsed = new URL(normalized);
    // Drop common tracking parameters so UTM variants deduplicate accurately.
    const trackingParams = [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
    ];
    for (const param of trackingParams) {
      parsed.searchParams.delete(param);
    }
    parsed.hostname = parsed.hostname.toLowerCase();
    if (parsed.pathname !== "/" && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return normalized.toLowerCase();
  }
};

export const computeCanonicalNewsHash = ({
  originalUrl = "",
  guid = "",
  sourceId = "",
}) => {
  const canonicalUrl = canonicalizeUrlForDedup(originalUrl);
  const key = canonicalUrl
    ? `url:${canonicalUrl}`
    : guid
      ? `guid:${sourceId || "global"}:${String(guid).trim()}`
      : "";

  if (!key) return "";
  return crypto.createHash("sha256").update(key).digest("hex");
};

const extractImageFromFeedItem = (item, baseUrl) => {
  if (item?.enclosure?.url && String(item.enclosure.type || "").startsWith("image")) {
    const safeUrl = normalizeHttpUrl(item.enclosure.url, baseUrl);
    if (safeUrl) return safeUrl;
  }

  const mediaCandidates = [
    ...(Array.isArray(item?.mediaContent) ? item.mediaContent : []),
    ...(Array.isArray(item?.mediaThumbnail) ? item.mediaThumbnail : []),
  ];

  for (const media of mediaCandidates) {
    const url = media?.$?.url || media?.url;
    if (url) {
      const safeUrl = normalizeHttpUrl(url, baseUrl);
      if (safeUrl) return safeUrl;
    }
  }

  return "";
};

const extractAuthorFromFeedItem = (item) => {
  if (typeof item?.creator === "string" && item.creator.trim()) {
    return item.creator.trim().slice(0, 160);
  }
  if (typeof item?.dcCreator === "string" && item.dcCreator.trim()) {
    return item.dcCreator.trim().slice(0, 160);
  }
  if (typeof item?.author === "string" && item.author.trim()) {
    return item.author.trim().slice(0, 160);
  }
  if (item?.rawAuthor?.name) {
    const val = Array.isArray(item.rawAuthor.name)
      ? item.rawAuthor.name[0]
      : item.rawAuthor.name;
    if (typeof val === "string") return val.trim().slice(0, 160);
  }
  return "";
};

export const parseFeedXmlString = async (xmlText, baseUrl = "") => {
  if (!xmlText || !String(xmlText).trim()) {
    throw new ApiError(400, "Feed returned empty XML content.");
  }

  let parsedFeed;
  try {
    parsedFeed = await feedParser.parseString(xmlText);
  } catch {
    throw new ApiError(
      400,
      "Feed returned invalid or unsupported RSS/Atom XML."
    );
  }

  const feedTitle = stripHtmlTags(parsedFeed?.title || "").slice(0, 160);
  const feedLanguage = String(parsedFeed?.language || "").trim().slice(0, 40);
  const rawItems = Array.isArray(parsedFeed?.items) ? parsedFeed.items : [];

  const normalizedItems = [];
  for (const item of rawItems.slice(0, 50)) {
    const headline = stripHtmlTags(item?.title || "").slice(0, 260);
    if (!headline || headline.length < 3) continue;

    // Store only feed-supplied summary/excerpt, never scraping paywalled full text.
    const rawSummary =
      item?.contentSnippet ||
      item?.summary ||
      item?.atomSummary ||
      item?.description ||
      item?.content ||
      item?.contentEncoded ||
      "";
    const excerpt = stripHtmlTags(rawSummary).slice(0, 1800);

    const originalUrl = normalizeHttpUrl(item?.link || item?.id || "", baseUrl);
    const guid = String(item?.guid || item?.id || originalUrl || "")
      .trim()
      .slice(0, 500);

    let publishedAt = null;
    const rawDate = item?.isoDate || item?.pubDate || item?.published;
    if (rawDate) {
      const candidate = new Date(rawDate);
      if (!Number.isNaN(candidate.getTime())) {
        publishedAt = candidate;
      }
    }

    const categories = Array.isArray(item?.categories)
      ? item.categories
          .map((cat) =>
            typeof cat === "string" ? cat.trim() : String(cat?._ || "").trim()
          )
          .filter(Boolean)
          .slice(0, 5)
      : [];

    normalizedItems.push({
      headline,
      excerpt,
      originalUrl,
      guid,
      publishedAt,
      author: extractAuthorFromFeedItem(item),
      imageUrl: extractImageFromFeedItem(item, baseUrl),
      feedCategories: categories,
    });
  }

  return {
    feedTitle,
    feedLanguage,
    feedLink: normalizeHttpUrl(parsedFeed?.link || baseUrl),
    itemCount: normalizedItems.length,
    items: normalizedItems,
  };
};

export const fetchAndParseRssFeed = async (feedUrl) => {
  const { finalUrl, rawText } = await fetchSafeExternalText(feedUrl, {
    accept:
      "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, text/plain;q=0.5",
    timeoutMs: env.rss.fetchTimeoutMs,
    maxBytes: env.rss.maxFeedBytes,
    allowedContentTypes: ["xml", "rss", "atom", "text/plain"],
  });

  const parsed = await parseFeedXmlString(rawText, finalUrl);
  return {
    finalUrl,
    ...parsed,
  };
};
