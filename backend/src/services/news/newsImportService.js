import env from "../../config/env.js";
import CollectedNews, {
  COLLECTED_IMPORT_METHODS,
  COLLECTED_IMPORT_STATUSES,
  COLLECTED_VERIFICATION_STATUSES,
} from "../../models/CollectedNews.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import NewsSource from "../../models/NewsSource.js";
import ApiError from "../../utils/ApiError.js";
import { stripUnsafeHtmlAndCode } from "../ai/aiProvider.js";
import {
  assertSafeExternalUrl,
  extractHtmlMetadataAndExcerpt,
  fetchSafeExternalText,
} from "../ai/urlFetcher.js";
import { enrichCollectedNewsMetadata } from "./newsCategorizationHelper.js";
import {
  evaluateCollectedItemDuplicates,
  ingestFeedItemsForSource,
} from "./newsCollectionService.js";
import {
  computeCanonicalNewsHash,
  fetchAndParseRssFeed,
  normalizeHttpUrl,
} from "./rssParserService.js";

const mapLangHint = (langHint = "", fallback = "English") => {
  const lower = String(langHint || "").toLowerCase();
  if (lower.startsWith("gu")) return "Gujarati";
  if (lower.startsWith("hi")) return "Hindi";
  if (lower.startsWith("en")) return "English";
  return fallback || "English";
};

export const importNewsFromArticleUrl = async ({
  organizationId,
  actorId,
  payload,
}) => {
  const targetUrl = String(payload.url || "").trim();
  const { finalUrl, rawText } = await fetchSafeExternalText(targetUrl, {
    accept: "text/html, text/plain;q=0.9",
    timeoutMs: env.rss.fetchTimeoutMs,
    maxBytes: env.rss.maxFeedBytes,
    allowedContentTypes: ["text/html", "text/plain"],
  });

  const meta = extractHtmlMetadataAndExcerpt(rawText, finalUrl);
  const headline = stripUnsafeHtmlAndCode(
    payload.headline || meta.headline || ""
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);

  if (headline.length < 3) {
    throw new ApiError(
      400,
      "Unable to extract a valid headline from the URL. Please provide one manually."
    );
  }

  const excerpt = stripUnsafeHtmlAndCode(payload.excerpt || meta.excerpt || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);

  const canonicalUrlHash = computeCanonicalNewsHash({
    originalUrl: finalUrl,
  });

  let sourceDoc = null;
  if (payload.sourceId) {
    sourceDoc = await NewsSource.findOne({
      _id: payload.sourceId,
      organization: organizationId,
    }).select("name sourceType reliabilityRating category language location");
  }

  const dupEval = await evaluateCollectedItemDuplicates({
    organizationId,
    headline,
    excerpt,
    canonicalUrlHash,
  });

  if (dupEval.isExactDuplicate) {
    throw new ApiError(
      409,
      "This article URL has already been collected in your organization."
    );
  }

  const enriched = await enrichCollectedNewsMetadata({
    headline,
    excerpt,
    sourceCategory: payload.category || sourceDoc?.category || "General",
    sourceLanguage:
      payload.language ||
      mapLangHint(meta.langHint, sourceDoc?.language || "English"),
    sourceLocation: payload.location || sourceDoc?.location || {},
  });

  const created = await CollectedNews.create({
    organization: organizationId,
    source: sourceDoc?._id || null,
    sourceNameSnapshot:
      sourceDoc?.name ||
      payload.sourceName ||
      new URL(finalUrl).hostname.replace(/^www\./, ""),
    sourceTypeSnapshot: sourceDoc?.sourceType || "manual_url",
    sourceReliabilitySnapshot: sourceDoc?.reliabilityRating || "pending",
    headline,
    excerpt,
    originalUrl: normalizeHttpUrl(finalUrl),
    canonicalUrlHash,
    publishedAt: meta.publishedAt,
    author: payload.author || meta.author || "",
    imageUrl: meta.imageUrl || "",
    language: enriched.language,
    category: payload.category || enriched.category,
    suggestedCategory: enriched.suggestedCategory,
    suggestedKeywords: enriched.suggestedKeywords,
    location: enriched.location,
    shortSummary: enriched.shortSummary,
    aiMetadata: enriched.aiMetadata,
    duplicateStatus: dupEval.duplicateStatus,
    duplicateGroupId: dupEval.duplicateGroupId,
    duplicateMatches: dupEval.duplicateMatches,
    verificationStatus: COLLECTED_VERIFICATION_STATUSES.PENDING,
    importMethod: COLLECTED_IMPORT_METHODS.URL,
    importStatus: COLLECTED_IMPORT_STATUSES.COLLECTED,
    createdBy: actorId,
  });

  if (sourceDoc) {
    await NewsSource.updateOne(
      { _id: sourceDoc._id },
      { $inc: { totalCollectedCount: 1 } }
    );
  }

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    action: "news_import.url",
    summary: `Imported news metadata from URL "${created.headline.slice(0, 75)}"`,
    metadata: { collectedNewsId: created._id, originalUrl: created.originalUrl },
  });

  return created;
};

export const importNewsFromRssUrl = async ({
  organizationId,
  actorId,
  payload,
}) => {
  const feedUrl = String(payload.feedUrl || "").trim();
  const parsed = await fetchAndParseRssFeed(feedUrl);
  const maxItems = Math.min(
    Math.max(Number.parseInt(payload.limit || "15", 10) || 15, 1),
    50
  );

  let sourceDoc = null;
  if (payload.sourceId) {
    sourceDoc = await NewsSource.findOne({
      _id: payload.sourceId,
      organization: organizationId,
    });
  }

  const pseudoSource = sourceDoc || {
    _id: null,
    name: String(payload.sourceName || parsed.feedTitle || "Ad-hoc RSS Feed").slice(0, 160),
    sourceType: "rss",
    reliabilityRating: "pending",
    category: payload.category || "General",
    language: payload.language || mapLangHint(parsed.feedLanguage, "English"),
    location: payload.location || {},
  };

  const result = await ingestFeedItemsForSource({
    organizationId,
    source: pseudoSource,
    items: parsed.items.slice(0, maxItems),
    actorId,
    importMethod: COLLECTED_IMPORT_METHODS.RSS,
  });

  if (sourceDoc && result.itemsImported > 0) {
    await NewsSource.updateOne(
      { _id: sourceDoc._id },
      { $inc: { totalCollectedCount: result.itemsImported } }
    );
  }

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    action: "news_import.rss",
    summary: `Imported ${result.itemsImported} RSS items from "${pseudoSource.name}"`,
    metadata: {
      feedUrl: parsed.finalUrl,
      itemsFound: result.itemsFound,
      itemsImported: result.itemsImported,
      duplicatesSkipped: result.duplicatesSkipped,
    },
  });

  return {
    feedTitle: parsed.feedTitle || pseudoSource.name,
    finalUrl: parsed.finalUrl,
    ...result,
  };
};

export const createManualNewsEntry = async ({
  organizationId,
  actorId,
  payload,
}) => {
  const headline = stripUnsafeHtmlAndCode(payload.headline || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);
  const excerpt = stripUnsafeHtmlAndCode(payload.excerpt || "").trim().slice(0, 2500);
  const content = stripUnsafeHtmlAndCode(payload.content || "").trim().slice(0, 20000);
  const rawOriginalUrl = String(payload.originalUrl || "").trim();

  if (rawOriginalUrl) {
    await assertSafeExternalUrl(rawOriginalUrl);
  }

  const originalUrl = rawOriginalUrl ? normalizeHttpUrl(rawOriginalUrl) : "";
  const canonicalUrlHash = originalUrl
    ? computeCanonicalNewsHash({ originalUrl })
    : "";

  let sourceDoc = null;
  if (payload.sourceId) {
    sourceDoc = await NewsSource.findOne({
      _id: payload.sourceId,
      organization: organizationId,
    }).select("name sourceType reliabilityRating category language location");
  }

  const dupEval = await evaluateCollectedItemDuplicates({
    organizationId,
    headline,
    excerpt: excerpt || content.slice(0, 1000),
    content,
    canonicalUrlHash,
  });

  if (dupEval.isExactDuplicate) {
    throw new ApiError(
      409,
      "A collected news item with this exact source URL already exists."
    );
  }

  const enriched = await enrichCollectedNewsMetadata({
    headline,
    excerpt: excerpt || content.slice(0, 1000),
    content,
    sourceCategory: payload.category || sourceDoc?.category || "General",
    sourceLanguage: payload.language || sourceDoc?.language || "English",
    sourceLocation: payload.location || sourceDoc?.location || {},
    useAiEnrichment: payload.runAiCategorization !== false,
  });

  const publishedAt = payload.publishedAt ? new Date(payload.publishedAt) : new Date();

  const created = await CollectedNews.create({
    organization: organizationId,
    source: sourceDoc?._id || null,
    sourceNameSnapshot:
      sourceDoc?.name || String(payload.sourceName || "Manual Desk Entry").trim(),
    sourceTypeSnapshot: sourceDoc?.sourceType || "manual_entry",
    sourceReliabilitySnapshot: sourceDoc?.reliabilityRating || "pending",
    headline,
    excerpt: excerpt || content.slice(0, 1200),
    content,
    originalUrl,
    canonicalUrlHash,
    publishedAt: Number.isNaN(publishedAt.getTime()) ? new Date() : publishedAt,
    author: String(payload.author || "").trim().slice(0, 160),
    language: payload.language || enriched.language,
    category: payload.category || enriched.category,
    suggestedCategory: enriched.suggestedCategory,
    suggestedKeywords: enriched.suggestedKeywords,
    location: payload.location?.label ? payload.location : enriched.location,
    shortSummary: enriched.shortSummary,
    aiMetadata: enriched.aiMetadata,
    duplicateStatus: dupEval.duplicateStatus,
    duplicateGroupId: dupEval.duplicateGroupId,
    duplicateMatches: dupEval.duplicateMatches,
    verificationStatus: COLLECTED_VERIFICATION_STATUSES.PENDING,
    importMethod: COLLECTED_IMPORT_METHODS.MANUAL,
    importStatus: COLLECTED_IMPORT_STATUSES.COLLECTED,
    createdBy: actorId,
  });

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    action: "news_import.manual",
    summary: `Added manual collected news "${created.headline.slice(0, 75)}"`,
    metadata: { collectedNewsId: created._id },
  });

  return created;
};
