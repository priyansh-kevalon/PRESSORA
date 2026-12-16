import EditorialActivity from "../../models/EditorialActivity.js";
import CollectedNews, {
  COLLECTED_VERIFICATION_STATUSES,
} from "../../models/CollectedNews.js";
import NewsFetchHistory, {
  FETCH_HISTORY_STATUSES,
} from "../../models/NewsFetchHistory.js";
import NewsSource, {
  NEWS_SOURCE_TYPES,
  SCRAPE_MODES,
  SOURCE_FETCH_STATUSES,
  SOURCE_RELIABILITY_RATINGS,
} from "../../models/NewsSource.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../../models/OrganizationMembership.js";
import User, { USER_ROLES } from "../../models/User.js";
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

const parseBoolean = (value, fallback) => {
  if (value === undefined) return fallback;
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return Boolean(value);
};

const parseBoundedInt = (value, { fallback, min, max, fieldName = "Value" }) => {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new ApiError(400, `${fieldName} must be an integer.`);
  }
  if (parsed < min || parsed > max) {
    throw new ApiError(400, `${fieldName} must be between ${min} and ${max}.`);
  }
  return parsed;
};

const ALLOWED_SCRAPE_AUTHOR_ROLES = new Set([USER_ROLES.ADMIN, USER_ROLES.EDITOR]);

const normalizeScrapeMode = (value, fallback = SCRAPE_MODES.DISABLED) => {
  const raw = value === undefined || value === null ? "" : String(value).trim().toLowerCase();
  if (!raw) return fallback;
  if (!Object.values(SCRAPE_MODES).includes(raw)) {
    throw new ApiError(400, `Scrape mode must be one of: ${Object.values(SCRAPE_MODES).join(", ")}`);
  }
  return raw;
};

const resolveScrapeDraftAuthor = async ({ organizationId, authorId }) => {
  const normalizedAuthorId = String(authorId || "").trim();
  if (!normalizedAuthorId) {
    throw new ApiError(400, "A designated scrape draft author is required when website scraping is enabled.");
  }

  const user = await User.findById(normalizedAuthorId).select("_id isActive");
  if (!user) {
    throw new ApiError(400, "Designated scrape draft author was not found.");
  }
  if (user.isActive === false) {
    throw new ApiError(400, "Designated scrape draft author must be an active user.");
  }

  const membership = await OrganizationMembership.findOne({
    organization: organizationId,
    user: user._id,
  }).select("role status");
  if (!membership) {
    throw new ApiError(400, "Designated scrape draft author must be a member of this organization.");
  }
  if (membership.status !== MEMBERSHIP_STATUSES.ACTIVE) {
    throw new ApiError(400, "Designated scrape draft author must have an active organization membership.");
  }
  if (!ALLOWED_SCRAPE_AUTHOR_ROLES.has(membership.role)) {
    throw new ApiError(400, "Designated scrape draft author must be an active Admin or Editor in this organization.");
  }

  return user._id;
};

const buildScrapeConfig = async ({
  organizationId,
  payload,
  existing = null,
}) => {
  const existingEnabled = Boolean(existing?.scrapingEnabled);
  const scrapingEnabled = parseBoolean(payload.scrapingEnabled, existingEnabled);
  const existingMode = normalizeScrapeMode(existing?.scrapeMode, SCRAPE_MODES.DISABLED);
  let scrapeMode = normalizeScrapeMode(payload.scrapeMode, existingMode);

  if (scrapingEnabled && scrapeMode === SCRAPE_MODES.DISABLED) {
    if (payload.scrapeMode !== undefined) {
      throw new ApiError(400, "Scrape mode cannot be disabled when website scraping is enabled.");
    }
    scrapeMode = SCRAPE_MODES.WEBSITE_DISCOVERY;
  }
  if (!scrapingEnabled) {
    // Batch 3B hardening: disabled sources always persist a disabled mode.
    scrapeMode = SCRAPE_MODES.DISABLED;
  }

  const websiteUrl = String(
    payload.websiteUrl !== undefined ? payload.websiteUrl : existing?.websiteUrl || ""
  ).trim();
  if (scrapingEnabled && !websiteUrl) {
    throw new ApiError(400, "Website URL is required when website scraping is enabled.");
  }

  const scrapeDraftAuthorInput =
    payload.scrapeDraftAuthor !== undefined
      ? payload.scrapeDraftAuthor
      : existing?.scrapeDraftAuthor || null;

  let scrapeDraftAuthor = null;
  if (scrapingEnabled) {
    scrapeDraftAuthor = await resolveScrapeDraftAuthor({
      organizationId,
      authorId: scrapeDraftAuthorInput,
    });
  } else if (scrapeDraftAuthorInput) {
    // If disabled but author provided, validate it to prevent storing invalid cross-org IDs.
    scrapeDraftAuthor = await resolveScrapeDraftAuthor({
      organizationId,
      authorId: scrapeDraftAuthorInput,
    });
  } else {
    scrapeDraftAuthor = existing?.scrapeDraftAuthor || null;
  }

  const scrapeIntervalMinutes = parseBoundedInt(payload.scrapeIntervalMinutes, {
    fallback: Number(existing?.scrapeIntervalMinutes) || 360,
    min: 30,
    max: 10080,
    fieldName: "Scrape interval",
  });
  const scrapeMaxPagesPerRun = parseBoundedInt(payload.scrapeMaxPagesPerRun, {
    fallback: Number(existing?.scrapeMaxPagesPerRun) || 1,
    min: 1,
    max: 5,
    fieldName: "Scrape max pages per run",
  });
  const scrapeMaxArticleCandidatesPerRun = parseBoundedInt(
    payload.scrapeMaxArticleCandidatesPerRun,
    {
      fallback: Number(existing?.scrapeMaxArticleCandidatesPerRun) || 20,
      min: 1,
      max: 40,
      fieldName: "Scrape max article candidates per run",
    }
  );
  const scrapeUseSitemap = parseBoolean(payload.scrapeUseSitemap, existing?.scrapeUseSitemap ?? true);
  const scrapeUseHomepage = parseBoolean(payload.scrapeUseHomepage, existing?.scrapeUseHomepage ?? true);
  const scrapeBackoffBaseMinutes = parseBoundedInt(payload.scrapeBackoffBaseMinutes, {
    fallback: Number(existing?.scrapeBackoffBaseMinutes) || 30,
    min: 1,
    max: 1440,
    fieldName: "Scrape backoff base",
  });
  const scrapeBackoffMaxMinutes = parseBoundedInt(payload.scrapeBackoffMaxMinutes, {
    fallback: Number(existing?.scrapeBackoffMaxMinutes) || 1440,
    min: 1,
    max: 10080,
    fieldName: "Scrape backoff max",
  });
  if (scrapeBackoffMaxMinutes < scrapeBackoffBaseMinutes) {
    throw new ApiError(400, "Scrape backoff max must be greater than or equal to the base backoff.");
  }

  const wasEnabled = existingEnabled;
  const now = new Date();
  const relevantConfigChanged =
    !existing ||
    scrapingEnabled !== existingEnabled ||
    scrapeMode !== existingMode ||
    (payload.websiteUrl !== undefined && websiteUrl !== String(existing?.websiteUrl || "").trim()) ||
    (payload.scrapeDraftAuthor !== undefined &&
      String(scrapeDraftAuthor || "") !== String(existing?.scrapeDraftAuthor || "")) ||
    payload.scrapeIntervalMinutes !== undefined ||
    payload.scrapeMaxPagesPerRun !== undefined ||
    payload.scrapeMaxArticleCandidatesPerRun !== undefined ||
    payload.scrapeUseSitemap !== undefined ||
    payload.scrapeUseHomepage !== undefined ||
    payload.scrapeBackoffBaseMinutes !== undefined ||
    payload.scrapeBackoffMaxMinutes !== undefined;

  let nextScrapeAt = existing?.nextScrapeAt ?? null;
  let lastScrapeStatus = existing?.lastScrapeStatus || SOURCE_FETCH_STATUSES.IDLE;
  let lastScrapeError = existing?.lastScrapeError || "";
  let consecutiveScrapeFailures = Number(existing?.consecutiveScrapeFailures || 0);
  let scrapeBackoffUntil = existing?.scrapeBackoffUntil ?? null;

  if (scrapingEnabled) {
    if (!wasEnabled || !nextScrapeAt) {
      nextScrapeAt = now;
    }
    if (!wasEnabled) {
      lastScrapeStatus = SOURCE_FETCH_STATUSES.IDLE;
      lastScrapeError = "";
      consecutiveScrapeFailures = 0;
      scrapeBackoffUntil = null;
    } else if (relevantConfigChanged) {
      // Safe reset on relevant config changes; keeps state predictable for Batch 3C.
      consecutiveScrapeFailures = 0;
      scrapeBackoffUntil = null;
      if (lastScrapeStatus === SOURCE_FETCH_STATUSES.FAILED) {
        lastScrapeStatus = SOURCE_FETCH_STATUSES.IDLE;
        lastScrapeError = "";
      }
    }
  } else {
    nextScrapeAt = null;
    lastScrapeStatus = SOURCE_FETCH_STATUSES.IDLE;
    lastScrapeError = "";
    consecutiveScrapeFailures = 0;
    scrapeBackoffUntil = null;
  }

  return {
    scrapingEnabled,
    scrapeMode,
    scrapeIntervalMinutes,
    scrapeMaxPagesPerRun,
    scrapeMaxArticleCandidatesPerRun,
    scrapeUseSitemap,
    scrapeUseHomepage,
    scrapeDraftAuthor,
    nextScrapeAt,
    lastScrapeStatus,
    lastScrapeError,
    consecutiveScrapeFailures,
    scrapeBackoffBaseMinutes,
    scrapeBackoffMaxMinutes,
    scrapeBackoffUntil,
  };
};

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

  const scrapeConfig = await buildScrapeConfig({
    organizationId,
    payload: { ...payload, websiteUrl: rawWebsiteUrl },
    existing: null,
  });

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
    ...scrapeConfig,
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

  const scrapeConfig = await buildScrapeConfig({
    organizationId,
    payload: {
      ...payload,
      // Use the normalized/effective website URL so validation reflects final state.
      websiteUrl: source.websiteUrl,
    },
    existing: source,
  });
  Object.assign(source, scrapeConfig);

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
