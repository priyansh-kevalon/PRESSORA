import EditorialActivity from "../../models/EditorialActivity.js";
import CollectedNews, {
  COLLECTED_VERIFICATION_STATUSES,
} from "../../models/CollectedNews.js";
import NewsFetchHistory, {
  FETCH_HISTORY_STATUSES,
} from "../../models/NewsFetchHistory.js";
import NewsSource, {
  NEWS_SOURCE_TYPES,
  SOURCE_RELIABILITY_RATINGS,
} from "../../models/NewsSource.js";
import ApiError from "../../utils/ApiError.js";
import { buildSafeRegexFilter } from "../../utils/regexHelper.js";
import { assertSafeExternalUrl } from "../ai/urlFetcher.js";
import { canonicalizeUrlForDedup, normalizeHttpUrl } from "./rssParserService.js";

const FEED_REQUIRED_TYPES = new Set([
  NEWS_SOURCE_TYPES.RSS,
  NEWS_SOURCE_TYPES.ATOM,
]);

const sanitizeLocation = (location = {}) => ({
  country: String(location?.country || "").trim().slice(0, 80),
  state: String(location?.state || "").trim().slice(0, 80),
  stateCode: String(location?.stateCode || "").trim().toUpperCase().slice(0, 20),
  district: String(location?.district || "").trim().slice(0, 120),
  districtCode: String(location?.districtCode || "").trim().slice(0, 40),
  city: String(location?.city || "").trim().slice(0, 80),
  label:
    String(location?.label || "").trim().slice(0, 140) ||
    [location?.city, location?.district, location?.state, location?.country]
      .map((part) => String(part || "").trim())
      .filter(Boolean)
      .join(", "),
});

export const getNewsSourcesStats = async (organizationId) => {
  const [
    totalSources,
    activeSources,
    rssFeeds,
    totalCollectedNews,
    failedFetches,
    pendingVerification,
    recentFetchActivity,
  ] = await Promise.all([
    NewsSource.countDocuments({ organization: organizationId }),
    NewsSource.countDocuments({ organization: organizationId, isActive: true }),
    NewsSource.countDocuments({
      organization: organizationId,
      feedUrl: { $type: "string", $ne: "" },
    }),
    CollectedNews.countDocuments({ organization: organizationId }),
    NewsFetchHistory.countDocuments({
      organization: organizationId,
      status: FETCH_HISTORY_STATUSES.FAILED,
    }),
    CollectedNews.countDocuments({
      organization: organizationId,
      verificationStatus: COLLECTED_VERIFICATION_STATUSES.PENDING,
    }),
    NewsFetchHistory.find({ organization: organizationId })
      .populate("source", "name sourceType")
      .populate("actor", "fullName")
      .sort({ createdAt: -1 })
      .limit(8),
  ]);

  return {
    totalSources,
    activeSources,
    rssFeeds,
    totalCollectedNews,
    failedFetches,
    pendingVerification,
    recentFetchActivity,
  };
};

export const listNewsSources = async (organizationId, query = {}) => {
  const {
    page = 1,
    limit = 12,
    search = "",
    sourceType = "",
    reliabilityRating = "",
    isActive = "",
    sortBy = "createdAt",
    sortOrder = "desc",
  } = query;

  const filter = { organization: organizationId };

  if (sourceType) filter.sourceType = sourceType;
  if (reliabilityRating) filter.reliabilityRating = reliabilityRating;
  if (isActive === "true" || isActive === true) filter.isActive = true;
  if (isActive === "false" || isActive === false) filter.isActive = false;

  const safeSearchRegex = buildSafeRegexFilter(search, 120);
  if (safeSearchRegex) {
    filter.$or = [
      { name: safeSearchRegex },
      { category: safeSearchRegex },
      { language: safeSearchRegex },
      { websiteUrl: safeSearchRegex },
      { feedUrl: safeSearchRegex },
      { "location.label": safeSearchRegex },
    ];
  }

  const parsedPage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const parsedLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 12, 1), 100);
  const allowedSort = new Set([
    "createdAt",
    "name",
    "lastFetchAt",
    "totalCollectedCount",
    "reliabilityRating",
  ]);
  const safeSort = allowedSort.has(sortBy) ? sortBy : "createdAt";
  const sortDir = sortOrder === "asc" ? 1 : -1;

  const [sources, total] = await Promise.all([
    NewsSource.find(filter)
      .populate("createdBy", "fullName email")
      .populate("verifiedBy", "fullName email")
      .sort({ [safeSort]: sortDir, _id: -1 })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit),
    NewsSource.countDocuments(filter),
  ]);

  return {
    sources,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      pages: Math.max(1, Math.ceil(total / parsedLimit)),
    },
  };
};

export const getNewsSourceById = async (organizationId, sourceId) => {
  const source = await NewsSource.findOne({
    _id: sourceId,
    organization: organizationId,
  })
    .populate("createdBy", "fullName email")
    .populate("verifiedBy", "fullName email")
    .populate("updatedBy", "fullName email");

  if (!source) {
    throw new ApiError(404, "News source not found in this organization.");
  }

  const recentHistory = await NewsFetchHistory.find({
    organization: organizationId,
    source: source._id,
  })
    .populate("actor", "fullName email")
    .sort({ createdAt: -1 })
    .limit(10);

  return {
    source,
    recentHistory,
  };
};

export const getNewsSourceHistory = async (organizationId, sourceId, query = {}) => {
  const source = await NewsSource.findOne({
    _id: sourceId,
    organization: organizationId,
  }).select("name sourceType feedUrl lastFetchStatus");

  if (!source) {
    throw new ApiError(404, "News source not found in this organization.");
  }

  const parsedPage = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const parsedLimit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 20, 1), 100);
  const filter = { organization: organizationId, source: source._id };
  if (query.status) filter.status = query.status;

  const [history, total] = await Promise.all([
    NewsFetchHistory.find(filter)
      .populate("actor", "fullName email")
      .sort({ createdAt: -1 })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit),
    NewsFetchHistory.countDocuments(filter),
  ]);

  return {
    source,
    history,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      pages: Math.max(1, Math.ceil(total / parsedLimit)),
    },
  };
};

export const createNewsSource = async ({ organizationId, actorId, payload }) => {
  const sourceType = payload.sourceType || NEWS_SOURCE_TYPES.RSS;
  const rawWebsiteUrl = String(payload.websiteUrl || "").trim();
  const rawFeedUrl = String(payload.feedUrl || "").trim();

  if (FEED_REQUIRED_TYPES.has(sourceType) && !rawFeedUrl) {
    throw new ApiError(400, "Feed URL is required for RSS and Atom news sources.");
  }

  if (rawWebsiteUrl) {
    await assertSafeExternalUrl(rawWebsiteUrl);
  }
  if (rawFeedUrl) {
    await assertSafeExternalUrl(rawFeedUrl);
  }

  const normalizedFeedUrl = rawFeedUrl ? canonicalizeUrlForDedup(rawFeedUrl) : "";
  if (normalizedFeedUrl) {
    const duplicate = await NewsSource.findOne({
      organization: organizationId,
      normalizedFeedUrl,
    }).select("_id name");
    if (duplicate) {
      throw new ApiError(
        409,
        `Feed URL is already registered in this organization under "${duplicate.name}".`
      );
    }
  }

  const fetchIntervalMinutes = Math.min(
    Math.max(Number.parseInt(payload.fetchIntervalMinutes || "60", 10) || 60, 5),
    10080
  );

  // RSS/external sources start as "pending" reliability until explicitly reviewed by an Editor/Admin.
  const source = await NewsSource.create({
    organization: organizationId,
    name: String(payload.name || "").trim(),
    sourceType,
    websiteUrl: rawWebsiteUrl ? normalizeHttpUrl(rawWebsiteUrl) : "",
    feedUrl: rawFeedUrl ? normalizeHttpUrl(rawFeedUrl) : "",
    normalizedFeedUrl,
    category: String(payload.category || "General").trim() || "General",
    language: String(payload.language || "English").trim() || "English",
    location: sanitizeLocation(payload.location),
    description: String(payload.description || "").trim(),
    reliabilityRating: SOURCE_RELIABILITY_RATINGS.PENDING,
    verificationStatus: SOURCE_RELIABILITY_RATINGS.PENDING,
    verificationNotes: String(payload.verificationNotes || "").trim(),
    isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    autoFetchEnabled:
      payload.autoFetchEnabled !== undefined
        ? Boolean(payload.autoFetchEnabled)
        : Boolean(rawFeedUrl),
    fetchIntervalMinutes,
    nextFetchAt: new Date(),
    createdBy: actorId,
  });

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    action: "source.created",
    summary: `Added news source "${source.name}" (${source.sourceType})`,
    metadata: { sourceId: source._id, sourceType: source.sourceType },
  });

  return source;
};

export const updateNewsSource = async ({
  organizationId,
  sourceId,
  actorId,
  payload,
}) => {
  const source = await NewsSource.findOne({
    _id: sourceId,
    organization: organizationId,
  });

  if (!source) {
    throw new ApiError(404, "News source not found in this organization.");
  }

  if (payload.name !== undefined) {
    source.name = String(payload.name || "").trim();
  }
  if (payload.sourceType !== undefined) {
    source.sourceType = payload.sourceType;
  }

  if (payload.websiteUrl !== undefined) {
    const cleanWeb = String(payload.websiteUrl || "").trim();
    if (cleanWeb) {
      await assertSafeExternalUrl(cleanWeb);
      source.websiteUrl = normalizeHttpUrl(cleanWeb);
    } else {
      source.websiteUrl = "";
    }
  }

  if (payload.feedUrl !== undefined) {
    const cleanFeed = String(payload.feedUrl || "").trim();
    if (cleanFeed) {
      await assertSafeExternalUrl(cleanFeed);
      const nextNormalized = canonicalizeUrlForDedup(cleanFeed);
      const duplicate = await NewsSource.findOne({
        organization: organizationId,
        normalizedFeedUrl: nextNormalized,
        _id: { $ne: source._id },
      }).select("_id name");
      if (duplicate) {
        throw new ApiError(
          409,
          `Feed URL is already registered under "${duplicate.name}".`
        );
      }
      source.feedUrl = normalizeHttpUrl(cleanFeed);
      source.normalizedFeedUrl = nextNormalized;
    } else {
      if (FEED_REQUIRED_TYPES.has(source.sourceType)) {
        throw new ApiError(
          400,
          "Feed URL is required for RSS and Atom news sources."
        );
      }
      source.feedUrl = "";
      source.normalizedFeedUrl = "";
    }
  }

  if (payload.category !== undefined) {
    source.category = String(payload.category || "General").trim() || "General";
  }
  if (payload.language !== undefined) {
    source.language = String(payload.language || "English").trim() || "English";
  }
  if (payload.location !== undefined) {
    source.location = sanitizeLocation(payload.location);
  }
  if (payload.description !== undefined) {
    source.description = String(payload.description || "").trim();
  }
  if (payload.isActive !== undefined) {
    source.isActive = Boolean(payload.isActive);
  }
  if (payload.autoFetchEnabled !== undefined) {
    source.autoFetchEnabled = Boolean(payload.autoFetchEnabled);
  }
  if (payload.fetchIntervalMinutes !== undefined) {
    source.fetchIntervalMinutes = Math.min(
      Math.max(Number.parseInt(payload.fetchIntervalMinutes, 10) || 60, 5),
      10080
    );
  }

  source.updatedBy = actorId;
  await source.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    action: "source.updated",
    summary: `Updated settings for news source "${source.name}"`,
    metadata: { sourceId: source._id },
  });

  return source;
};

export const verifyNewsSourceReliability = async ({
  organizationId,
  sourceId,
  actorId,
  reliabilityRating,
  verificationNotes = "",
}) => {
  const source = await NewsSource.findOne({
    _id: sourceId,
    organization: organizationId,
  });

  if (!source) {
    throw new ApiError(404, "News source not found in this organization.");
  }

  source.reliabilityRating = reliabilityRating;
  source.verificationStatus = reliabilityRating;
  source.verificationNotes = String(verificationNotes || "").trim();
  source.verifiedBy = actorId;
  source.verifiedAt = new Date();
  source.updatedBy = actorId;

  await source.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: actorId,
    action: "source.verified",
    summary: `Marked source "${source.name}" as ${reliabilityRating}`,
    metadata: {
      sourceId: source._id,
      reliabilityRating,
    },
  });

  return source;
};

export const deleteNewsSource = async ({ organizationId, sourceId, actorId }) => {
  const source = await NewsSource.findOneAndDelete({
    _id: sourceId,
    organization: organizationId,
  });

  if (!source) {
    throw new ApiError(404, "News source not found in this organization.");
  }

  await Promise.all([
    CollectedNews.updateMany(
      { organization: organizationId, source: source._id },
      { $set: { source: null } }
    ),
    NewsFetchHistory.deleteMany({
      organization: organizationId,
      source: source._id,
    }),
    EditorialActivity.create({
      organization: organizationId,
      actor: actorId,
      action: "source.deleted",
      summary: `Removed news source "${source.name}"`,
      metadata: { sourceName: source.name },
    }),
  ]);

  return { deletedId: source._id };
};
