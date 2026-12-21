import crypto from "node:crypto";
import env from "../../config/env.js";
import Article, { ARTICLE_STATUSES } from "../../models/Article.js";
import CollectedNews, {
  COLLECTED_DUPLICATE_STATUSES,
  COLLECTED_IMPORT_METHODS,
  COLLECTED_IMPORT_STATUSES,
  COLLECTED_VERIFICATION_STATUSES,
} from "../../models/CollectedNews.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import NewsFetchHistory, {
  FETCH_HISTORY_STATUSES,
  FETCH_TRIGGER_TYPES,
} from "../../models/NewsFetchHistory.js";
import NewsSource, {
  NEWS_SOURCE_TYPES,
  SOURCE_FETCH_STATUSES,
} from "../../models/NewsSource.js";
import ApiError from "../../utils/ApiError.js";
import { buildSafeRegexFilter } from "../../utils/regexHelper.js";
import { computeTextSimilarity } from "../ai/aiDuplicateService.js";
import { fetchSafeExternalText } from "../ai/urlFetcher.js";
import { enrichCollectedNewsMetadata } from "./newsCategorizationHelper.js";
import {
  computeCanonicalNewsHash,
  fetchAndParseRssFeed,
} from "./rssParserService.js";
import { signMediaUrlIfManaged } from "../../utils/mediaAccessUrl.js";
import { resolveArticleLanguageFields } from "../../utils/languageUtils.js";

const formatCollectedDraftArticle = (articleDoc, fallbackOrganizationId) => {
  if (!articleDoc) return articleDoc;
  const plain =
    typeof articleDoc.toObject === "function"
      ? articleDoc.toObject()
      : { ...articleDoc };
  const organizationId = plain.organization?._id
    ? plain.organization._id.toString()
    : plain.organization?.toString() || fallbackOrganizationId?.toString() || "";

  if (plain.featuredImage && typeof plain.featuredImage === "object") {
    plain.featuredImage = {
      ...plain.featuredImage,
      ...(plain.featuredImage.url !== undefined
        ? {
            url: signMediaUrlIfManaged(
              plain.featuredImage.url || "",
              organizationId
            ),
          }
        : {}),
    };
  }

  return plain;
};

const FEED_BASED_TYPES = new Set([
  NEWS_SOURCE_TYPES.RSS,
  NEWS_SOURCE_TYPES.ATOM,
  NEWS_SOURCE_TYPES.GOVERNMENT,
  NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
  NEWS_SOURCE_TYPES.LOCAL,
]);

const isTransientFetchError = (err) => {
  const status = err?.statusCode || 500;
  if ([502, 503, 504, 429].includes(status)) return true;
  const msg = String(err?.message || "").toLowerCase();
  return msg.includes("timed out") || msg.includes("failed to retrieve content");
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const evaluateCollectedItemDuplicates = async ({
  organizationId,
  headline = "",
  excerpt = "",
  content = "",
  canonicalUrlHash = "",
  excludeCollectedId = null,
  collectionCenterId = null,
}) => {
  const candidateBody = excerpt || content;
  const centerFilter = collectionCenterId
    ? { collectionCenter: collectionCenterId }
    : {};

  if (canonicalUrlHash) {
    const exactQuery = {
      organization: organizationId,
      ...centerFilter,
      canonicalUrlHash,
    };
    if (excludeCollectedId) {
      exactQuery._id = { $ne: excludeCollectedId };
    }
    const exactMatch = await CollectedNews.findOne(exactQuery).select(
      "headline duplicateGroupId"
    );
    if (exactMatch) {
      return {
        isExactDuplicate: true,
        duplicateStatus: COLLECTED_DUPLICATE_STATUSES.CONFIRMED_DUPLICATE,
        duplicateGroupId:
          exactMatch.duplicateGroupId ||
          `dup-${crypto
            .createHash("sha1")
            .update(exactMatch._id.toString())
            .digest("hex")
            .slice(0, 10)}`,
        duplicateMatches: [
          {
            targetType: "collected",
            targetId: exactMatch._id,
            title: exactMatch.headline,
            similarityScore: 100,
            reason: "Identical canonical source URL or GUID",
          },
        ],
      };
    }
  }

  const collectedQuery = { organization: organizationId, ...centerFilter };
  if (excludeCollectedId) {
    collectedQuery._id = { $ne: excludeCollectedId };
  }

  const [recentCollected, recentArticles] = await Promise.all([
    CollectedNews.find(collectedQuery)
      .select("headline excerpt duplicateGroupId")
      .sort({ createdAt: -1 })
      .limit(120),
    collectionCenterId
      ? Promise.resolve([])
      : Article.find({ organization: organizationId })
      .select("title summary")
      .sort({ updatedAt: -1 })
      .limit(100),
  ]);

  const matches = [];
  let sharedGroupId = "";

  for (const existing of recentCollected) {
    const score = computeTextSimilarity({
      titleA: headline,
      bodyA: candidateBody,
      titleB: existing.headline,
      bodyB: existing.excerpt,
    });
    if (score.titleScore >= 0.52 || score.combinedScore >= 0.42) {
      if (!sharedGroupId && existing.duplicateGroupId) {
        sharedGroupId = existing.duplicateGroupId;
      }
      matches.push({
        targetType: "collected",
        targetId: existing._id,
        title: existing.headline.slice(0, 260),
        similarityScore: score.similarityScore,
        reason:
          score.titleScore >= 0.65
            ? "High headline similarity with collected item"
            : "Topic and excerpt overlap with collected item",
        existingDoc: existing,
      });
    }
  }

  for (const article of recentArticles) {
    const score = computeTextSimilarity({
      titleA: headline,
      bodyA: candidateBody,
      titleB: article.title,
      bodyB: article.summary,
    });
    if (score.titleScore >= 0.55 || score.combinedScore >= 0.45) {
      matches.push({
        targetType: "article",
        targetId: article._id,
        title: article.title.slice(0, 260),
        similarityScore: score.similarityScore,
        reason: "Similar to existing newsroom article",
      });
    }
  }

  matches.sort((a, b) => b.similarityScore - a.similarityScore);
  const topMatches = matches.slice(0, 5);

  if (topMatches.length === 0) {
    return {
      isExactDuplicate: false,
      duplicateStatus: COLLECTED_DUPLICATE_STATUSES.UNIQUE,
      duplicateGroupId: "",
      duplicateMatches: [],
    };
  }

  const groupId =
    sharedGroupId ||
    `dup-${crypto
      .createHash("sha1")
      .update(`${organizationId}:${headline.toLowerCase().slice(0, 80)}`)
      .digest("hex")
      .slice(0, 10)}`;

  // Link back matched collected items into the same duplicate group if not already grouped.
  const collectedIdsToGroup = topMatches
    .filter((m) => m.targetType === "collected" && m.existingDoc && !m.existingDoc.duplicateGroupId)
    .map((m) => m.targetId);

  if (collectedIdsToGroup.length > 0) {
    await CollectedNews.updateMany(
      {
        _id: { $in: collectedIdsToGroup },
        organization: organizationId,
        ...centerFilter,
      },
      {
        $set: {
          duplicateGroupId: groupId,
        },
      }
    );
  }

  return {
    isExactDuplicate: false,
    duplicateStatus: COLLECTED_DUPLICATE_STATUSES.POSSIBLE_DUPLICATE,
    duplicateGroupId: groupId,
    duplicateMatches: topMatches.map((m) => ({
      targetType: m.targetType,
      targetId: m.targetId,
      title: m.title,
      similarityScore: m.similarityScore,
      reason: m.reason,
    })),
  };
};

export const ingestFeedItemsForSource = async ({
  organizationId,
  source,
  items = [],
  actorId = null,
  importMethod = COLLECTED_IMPORT_METHODS.RSS,
}) => {
  let itemsImported = 0;
  let duplicatesSkipped = 0;
  const importedDocs = [];

  for (const item of items) {
    const canonicalUrlHash = computeCanonicalNewsHash({
      originalUrl: item.originalUrl,
      guid: item.guid,
      sourceId: source?._id?.toString() || "",
    });

    const orFilters = [];
    if (canonicalUrlHash) orFilters.push({ canonicalUrlHash });
    if (source?._id && item.guid) {
      orFilters.push({ source: source._id, guid: item.guid });
    }

    if (orFilters.length > 0) {
      const existing = await CollectedNews.findOne({
        organization: organizationId,
        $or: orFilters,
      }).select("_id");

      if (existing) {
        duplicatesSkipped += 1;
        continue;
      }
    }

    const dupEval = await evaluateCollectedItemDuplicates({
      organizationId,
      headline: item.headline,
      excerpt: item.excerpt,
      canonicalUrlHash,
    });

    if (dupEval.isExactDuplicate) {
      duplicatesSkipped += 1;
      continue;
    }

    const enriched = await enrichCollectedNewsMetadata({
      headline: item.headline,
      excerpt: item.excerpt,
      sourceCategory: source?.category || "General",
      sourceLanguage: source?.language || "English",
      sourceLocation: source?.location || {},
      feedCategories: item.feedCategories || [],
    });

    try {
      const created = await CollectedNews.create({
        organization: organizationId,
        source: source?._id || null,
        sourceNameSnapshot: source?.name || "",
        sourceTypeSnapshot: source?.sourceType || "",
        sourceReliabilitySnapshot: source?.reliabilityRating || "pending",
        headline: item.headline,
        excerpt: item.excerpt,
        originalUrl: item.originalUrl,
        canonicalUrlHash,
        guid: item.guid,
        publishedAt: item.publishedAt,
        author: item.author,
        imageUrl: item.imageUrl,
        language: enriched.language,
        category: enriched.category,
        suggestedCategory: enriched.suggestedCategory,
        suggestedKeywords: enriched.suggestedKeywords,
        location: enriched.location,
        shortSummary: enriched.shortSummary,
        aiMetadata: enriched.aiMetadata,
        duplicateStatus: dupEval.duplicateStatus,
        duplicateGroupId: dupEval.duplicateGroupId,
        duplicateMatches: dupEval.duplicateMatches,
        verificationStatus: COLLECTED_VERIFICATION_STATUSES.PENDING,
        importMethod,
        importStatus: COLLECTED_IMPORT_STATUSES.COLLECTED,
        createdBy: actorId,
      });
      itemsImported += 1;
      importedDocs.push(created);
    } catch (err) {
      if (err?.code === 11000) {
        duplicatesSkipped += 1;
        continue;
      }
      throw err;
    }
  }

  return {
    itemsFound: items.length,
    itemsImported,
    duplicatesSkipped,
    importedDocs,
  };
};

export const testNewsSourceConnection = async ({
  organizationId,
  sourceId,
  actorId = null,
}) => {
  const source = await NewsSource.findOne({
    _id: sourceId,
    organization: organizationId,
  });
  if (!source) {
    throw new ApiError(404, "News source not found in this organization.");
  }

  const startedAt = new Date();

  if (!source.feedUrl && !source.websiteUrl) {
    throw new ApiError(
      400,
      "This source has no feed URL or website URL configured to test."
    );
  }

  try {
    let preview;
    if (source.feedUrl && FEED_BASED_TYPES.has(source.sourceType)) {
      const parsed = await fetchAndParseRssFeed(source.feedUrl);
      preview = {
        reachable: true,
        mode: "feed",
        resolvedUrl: parsed.finalUrl,
        feedTitle: parsed.feedTitle || source.name,
        itemCount: parsed.itemCount,
        sampleItems: parsed.items.slice(0, 5),
      };
    } else {
      const targetUrl = source.feedUrl || source.websiteUrl;
      const result = await fetchSafeExternalText(targetUrl, {
        accept: "text/html, application/xml, text/plain;q=0.9",
        timeoutMs: env.rss.fetchTimeoutMs,
        maxBytes: env.rss.maxFeedBytes,
        allowedContentTypes: ["text/html", "xml", "rss", "atom", "text/plain"],
      });
      preview = {
        reachable: true,
        mode: "website",
        resolvedUrl: result.finalUrl,
        feedTitle: source.name,
        itemCount: 0,
        sampleItems: [],
      };
    }

    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt - startedAt);

    await NewsFetchHistory.create({
      organization: organizationId,
      source: source._id,
      triggeredBy: FETCH_TRIGGER_TYPES.TEST,
      actor: actorId,
      status: FETCH_HISTORY_STATUSES.SUCCESS,
      itemsFound: preview.itemCount,
      itemsImported: 0,
      duplicatesSkipped: 0,
      durationMs,
      startedAt,
      finishedAt,
    });

    return {
      ...preview,
      durationMs,
    };
  } catch (err) {
    const finishedAt = new Date();
    const durationMs = Math.max(0, finishedAt - startedAt);

    await NewsFetchHistory.create({
      organization: organizationId,
      source: source._id,
      triggeredBy: FETCH_TRIGGER_TYPES.TEST,
      actor: actorId,
      status: FETCH_HISTORY_STATUSES.FAILED,
      itemsFound: 0,
      itemsImported: 0,
      duplicatesSkipped: 0,
      durationMs,
      errorMessage: String(err?.message || "Connection test failed").slice(0, 600),
      startedAt,
      finishedAt,
    });

    throw err;
  }
};

export const fetchNewsSourceNow = async ({
  organizationId = null,
  sourceId,
  actorId = null,
  triggeredBy = FETCH_TRIGGER_TYPES.MANUAL,
  retryLimit = 2,
  lockOwner = null,
}) => {
  const now = new Date();
  const leaseEnd = new Date(now.getTime() + env.rss.lockLeaseMs);
  const ownerToken = lockOwner || crypto.randomUUID();

  const matchQuery = {
    _id: sourceId,
    $or: [
      { isFetching: false },
      { fetchLockUntil: null },
      { fetchLockUntil: { $lt: now } },
    ],
  };
  if (organizationId) {
    matchQuery.organization = organizationId;
  }

  let source = await NewsSource.findOneAndUpdate(
    matchQuery,
    {
      $set: {
        isFetching: true,
        fetchLockUntil: leaseEnd,
        fetchLockOwner: ownerToken,
      },
    },
    { new: true }
  );

  if (!source) {
    const exists = await NewsSource.findOne(
      organizationId ? { _id: sourceId, organization: organizationId } : { _id: sourceId }
    ).select("_id isFetching");
    if (!exists) {
      throw new ApiError(404, "News source not found in this organization.");
    }
    throw new ApiError(
      409,
      "This news source is already being fetched. Please try again shortly."
    );
  }

  if (!source.isActive && triggeredBy === FETCH_TRIGGER_TYPES.SCHEDULER) {
    await NewsSource.updateOne(
      { _id: source._id, fetchLockOwner: ownerToken },
      { $set: { isFetching: false, fetchLockUntil: null, fetchLockOwner: "" } }
    );
    return null;
  }

  if (!source.feedUrl) {
    await NewsSource.updateOne(
      { _id: source._id, fetchLockOwner: ownerToken },
      { $set: { isFetching: false, fetchLockUntil: null, fetchLockOwner: "" } }
    );
    throw new ApiError(
      400,
      "This source does not have an RSS/Atom feed URL configured."
    );
  }

  const startedAt = new Date();
  let retryCount = 0;

  try {
    let parsedFeed = null;
    let lastError = null;

    for (let attempt = 0; attempt <= retryLimit; attempt += 1) {
      try {
        parsedFeed = await fetchAndParseRssFeed(source.feedUrl);
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (attempt < retryLimit && isTransientFetchError(err)) {
          retryCount += 1;
          await sleep(150 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }

    if (!parsedFeed) {
      throw lastError || new ApiError(502, "Feed fetch did not return data.");
    }

    const method =
      source.sourceType === NEWS_SOURCE_TYPES.ATOM
        ? COLLECTED_IMPORT_METHODS.ATOM
        : COLLECTED_IMPORT_METHODS.RSS;

    const ingested = await ingestFeedItemsForSource({
      organizationId: source.organization,
      source,
      items: parsedFeed.items,
      actorId,
      importMethod: method,
    });

    const finishedAt = new Date();
    const nextFetchAt = new Date(
      finishedAt.getTime() + (source.fetchIntervalMinutes || 60) * 60 * 1000
    );

    const updatedSource = await NewsSource.findOneAndUpdate(
      { _id: source._id },
      {
        $set: {
          lastFetchAt: finishedAt,
          nextFetchAt,
          lastFetchStatus: SOURCE_FETCH_STATUSES.SUCCESS,
          lastError: "",
          consecutiveFailures: 0,
          isFetching: false,
          fetchLockUntil: null,
          fetchLockOwner: "",
        },
        $inc: {
          successCount: 1,
          totalCollectedCount: ingested.itemsImported,
        },
      },
      { new: true }
    );

    const history = await NewsFetchHistory.create({
      organization: source.organization,
      source: source._id,
      triggeredBy,
      actor: actorId,
      status: FETCH_HISTORY_STATUSES.SUCCESS,
      itemsFound: ingested.itemsFound,
      itemsImported: ingested.itemsImported,
      duplicatesSkipped: ingested.duplicatesSkipped,
      durationMs: Math.max(0, finishedAt - startedAt),
      retryCount,
      startedAt,
      finishedAt,
    });

    if (actorId) {
      await EditorialActivity.create({
        organization: source.organization,
        actor: actorId,
        action: "source.fetched",
        summary: `Fetched ${ingested.itemsImported} new items from "${source.name}" (${ingested.duplicatesSkipped} duplicates skipped)`,
        metadata: {
          sourceId: source._id,
          itemsFound: ingested.itemsFound,
          itemsImported: ingested.itemsImported,
          duplicatesSkipped: ingested.duplicatesSkipped,
        },
      });
    }

    return {
      source: updatedSource,
      history,
      ...ingested,
    };
  } catch (err) {
    const finishedAt = new Date();
    const nextFetchAt = new Date(
      finishedAt.getTime() + (source.fetchIntervalMinutes || 60) * 60 * 1000
    );
    const safeMsg = String(err?.message || "Feed fetch failed").slice(0, 600);

    await NewsSource.updateOne(
      { _id: source._id },
      {
        $set: {
          lastFetchAt: finishedAt,
          nextFetchAt,
          lastFetchStatus: SOURCE_FETCH_STATUSES.FAILED,
          lastError: safeMsg,
          isFetching: false,
          fetchLockUntil: null,
          fetchLockOwner: "",
        },
        $inc: {
          consecutiveFailures: 1,
          failureCount: 1,
        },
      }
    );

    await NewsFetchHistory.create({
      organization: source.organization,
      source: source._id,
      triggeredBy,
      actor: actorId,
      status: FETCH_HISTORY_STATUSES.FAILED,
      itemsFound: 0,
      itemsImported: 0,
      duplicatesSkipped: 0,
      durationMs: Math.max(0, finishedAt - startedAt),
      errorMessage: safeMsg,
      retryCount,
      startedAt,
      finishedAt,
    });

    throw err;
  }
};

export const listCollectedNews = async (organizationId, query = {}) => {
  const {
    page = 1,
    limit = 15,
    search = "",
    sourceId = "",
    category = "",
    language = "",
    location = "",
    verificationStatus = "",
    importStatus = "",
    duplicateStatus = "",
    dateFrom = "",
    dateTo = "",
    sortBy = "createdAt",
    sortOrder = "desc",
  } = query;

  const filter = { organization: organizationId };

  if (sourceId) filter.source = sourceId;
  const safeCategoryRegex = buildSafeRegexFilter(category, 60);
  if (safeCategoryRegex) filter.category = safeCategoryRegex;
  const safeLanguageRegex = buildSafeRegexFilter(language, 60);
  if (safeLanguageRegex) filter.language = safeLanguageRegex;
  const safeLocationRegex = buildSafeRegexFilter(location, 140);
  if (safeLocationRegex) filter["location.label"] = safeLocationRegex;
  if (verificationStatus) filter.verificationStatus = verificationStatus;
  if (importStatus) filter.importStatus = importStatus;
  if (duplicateStatus) filter.duplicateStatus = duplicateStatus;

  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) {
      const start = new Date(dateFrom);
      if (!Number.isNaN(start.getTime())) filter.createdAt.$gte = start;
    }
    if (dateTo) {
      const end = new Date(dateTo);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }
    if (Object.keys(filter.createdAt).length === 0) {
      delete filter.createdAt;
    }
  }

  const safeSearchRegex = buildSafeRegexFilter(search, 120);
  if (safeSearchRegex) {
    filter.$or = [
      { headline: safeSearchRegex },
      { excerpt: safeSearchRegex },
      { shortSummary: safeSearchRegex },
      { sourceNameSnapshot: safeSearchRegex },
      { author: safeSearchRegex },
    ];
  }

  const parsedPage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const parsedLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 15, 1), 100);
  const allowedSort = new Set(["createdAt", "publishedAt", "headline", "category"]);
  const safeSortField = allowedSort.has(sortBy) ? sortBy : "createdAt";
  const sortDir = sortOrder === "asc" ? 1 : -1;

  const [items, total] = await Promise.all([
    CollectedNews.find(filter)
      .populate("source", "name sourceType reliabilityRating verificationStatus")
      .populate("verifiedBy", "fullName email")
      .populate("linkedArticle", "title status")
      .sort({ [safeSortField]: sortDir, _id: -1 })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit),
    CollectedNews.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      pages: Math.max(1, Math.ceil(total / parsedLimit)),
    },
  };
};

export const getCollectedNewsById = async (organizationId, itemId) => {
  const item = await CollectedNews.findOne({
    _id: itemId,
    organization: organizationId,
  })
    .populate("source", "name sourceType websiteUrl feedUrl reliabilityRating verificationStatus")
    .populate("verifiedBy", "fullName email")
    .populate("linkedArticle", "title status section language");

  if (!item) {
    throw new ApiError(404, "Collected news item not found in this organization.");
  }

  let groupMembers = [];
  if (item.duplicateGroupId) {
    groupMembers = await CollectedNews.find({
      organization: organizationId,
      duplicateGroupId: item.duplicateGroupId,
      _id: { $ne: item._id },
    })
      .select("headline sourceNameSnapshot originalUrl publishedAt duplicateStatus verificationStatus")
      .sort({ createdAt: -1 })
      .limit(10);
  }

  return {
    item,
    groupMembers,
  };
};

export const updateCollectedNewsReview = async ({
  organizationId,
  itemId,
  actorId,
  payload,
}) => {
  const item = await CollectedNews.findOne({
    _id: itemId,
    organization: organizationId,
  });

  if (!item) {
    throw new ApiError(404, "Collected news item not found in this organization.");
  }

  if (payload.verificationStatus !== undefined) {
    item.verificationStatus = payload.verificationStatus;
    item.verifiedBy = actorId;
    item.verifiedAt = new Date();
  }
  if (payload.verificationNotes !== undefined) {
    item.verificationNotes = String(payload.verificationNotes || "").trim();
  }
  if (payload.duplicateStatus !== undefined) {
    item.duplicateStatus = payload.duplicateStatus;
  }
  if (payload.category !== undefined && String(payload.category).trim()) {
    item.category = String(payload.category).trim();
  }
  if (payload.importStatus !== undefined) {
    item.importStatus = payload.importStatus;
  }

  await item.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    action: "collected_news.reviewed",
    summary: `Updated review status for collected news "${item.headline.slice(0, 80)}"`,
    metadata: {
      collectedNewsId: item._id,
      verificationStatus: item.verificationStatus,
      duplicateStatus: item.duplicateStatus,
    },
  });

  return item;
};

export const getCollectedDuplicateGroups = async (organizationId) => {
  const items = await CollectedNews.find({
    organization: organizationId,
    duplicateStatus: {
      $in: [
        COLLECTED_DUPLICATE_STATUSES.POSSIBLE_DUPLICATE,
        COLLECTED_DUPLICATE_STATUSES.CONFIRMED_DUPLICATE,
      ],
    },
  })
    .populate("source", "name reliabilityRating")
    .sort({ createdAt: -1 })
    .limit(60);

  const grouped = new Map();
  for (const item of items) {
    const key = item.duplicateGroupId || item._id.toString();
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key).push(item);
  }

  return Array.from(grouped.entries()).map(([groupId, groupItems]) => ({
    groupId,
    count: groupItems.length,
    leadHeadline: groupItems[0]?.headline || "",
    items: groupItems,
  }));
};

export const sendCollectedNewsToAiNewsroom = async ({
  organizationId,
  itemId,
  actorId,
  overrides = {},
}) => {
  const item = await CollectedNews.findOne({
    _id: itemId,
    organization: organizationId,
  }).populate("source", "name websiteUrl");

  if (!item) {
    throw new ApiError(404, "Collected news item not found in this organization.");
  }

  if (item.verificationStatus === COLLECTED_VERIFICATION_STATUSES.REJECTED) {
    throw new ApiError(
      400,
      "Rejected collected news items cannot be sent to the AI Newsroom."
    );
  }

  const forceNewDraft = overrides?.forceNewDraft === true;
  if (item.linkedArticle && !forceNewDraft) {
    const existingArticle = await Article.findOne({
      _id: item.linkedArticle,
      organization: organizationId,
    });

    if (existingArticle) {
      return {
        article: formatCollectedDraftArticle(existingArticle, organizationId),
        collectedNews: item,
        reusedExistingDraft: true,
        newsroomUrl: `/dashboard/ai-newsroom?articleId=${existingArticle._id}&collectedNewsId=${item._id}`,
      };
    }
  }

  const draftContent =
    (item.content && item.content.trim()) ||
    item.excerpt ||
    item.shortSummary ||
    item.headline;

  const attributionLabel =
    item.sourceNameSnapshot || item.source?.name || item.author || "External Source";

  const resolvedLanguage = resolveArticleLanguageFields({
    language: overrides.language || item.language || "English",
    fallbackLanguage: "English",
  });

  const draftArticle = await Article.create({
    organization: organizationId,
    author: actorId,
    title: String(overrides.title || item.headline).trim().slice(0, 200),
    section: String(overrides.section || item.category || "General").trim().slice(0, 60),
    language: resolvedLanguage.language.slice(0, 60),
    languageCode: resolvedLanguage.languageCode,
    summary: String(item.shortSummary || item.excerpt || "").trim().slice(0, 600),
    content: draftContent,
    status: ARTICLE_STATUSES.DRAFT,
    sourceInfo: {
      url: String(item.originalUrl || item.source?.websiteUrl || "").slice(0, 500),
      attribution: `Collected from ${attributionLabel}`.slice(0, 240),
    },
    aiMetadata: {
      isAiGenerated: false,
      requiresHumanVerification: true,
    },
  });

  item.importStatus = COLLECTED_IMPORT_STATUSES.DRAFT_CREATED;
  item.linkedArticle = draftArticle._id;
  await item.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    article: draftArticle._id,
    action: "collected_news.sent_to_newsroom",
    summary: `Created Draft article in AI Newsroom from "${item.headline.slice(0, 70)}"`,
    metadata: {
      collectedNewsId: item._id,
      articleId: draftArticle._id,
    },
  });

  return {
    article: formatCollectedDraftArticle(draftArticle, organizationId),
    collectedNews: item,
    reusedExistingDraft: false,
    newsroomUrl: `/dashboard/ai-newsroom?articleId=${draftArticle._id}&collectedNewsId=${item._id}`,
  };
};
