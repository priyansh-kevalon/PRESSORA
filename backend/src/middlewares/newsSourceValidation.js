import { body, param, query } from "express-validator";
import {
  COLLECTED_DUPLICATE_STATUSES,
  COLLECTED_IMPORT_STATUSES,
  COLLECTED_VERIFICATION_STATUSES,
} from "../models/CollectedNews.js";
import { FETCH_HISTORY_STATUSES } from "../models/NewsFetchHistory.js";
import {
  NEWS_SOURCE_TYPES,
  SCRAPE_MODES,
  SOURCE_RELIABILITY_RATINGS,
} from "../models/NewsSource.js";
import { handleValidationErrors } from "./validationMiddleware.js";

const SOURCE_TYPES = Object.values(NEWS_SOURCE_TYPES);
const RELIABILITY_VALUES = Object.values(SOURCE_RELIABILITY_RATINGS);
const SCRAPE_MODE_VALUES = Object.values(SCRAPE_MODES);
const VERIFICATION_VALUES = Object.values(COLLECTED_VERIFICATION_STATUSES);
const DUPLICATE_VALUES = Object.values(COLLECTED_DUPLICATE_STATUSES);
const IMPORT_STATUS_VALUES = Object.values(COLLECTED_IMPORT_STATUSES);
const HISTORY_STATUS_VALUES = Object.values(FETCH_HISTORY_STATUSES);

export const validateSourceIdParam = [
  param("id").isMongoId().withMessage("Invalid news source ID"),
  handleValidationErrors,
];

export const validateCollectedNewsIdParam = [
  param("id").isMongoId().withMessage("Invalid collected news ID"),
  handleValidationErrors,
];

const DISALLOWED_SOURCE_CONTROL_FIELDS = [
  "isFetching",
  "fetchLockUntil",
  "fetchLockOwner",
  "lastFetchAt",
  "nextFetchAt",
  "lastFetchStatus",
  "lastError",
  "consecutiveFailures",
  "successCount",
  "failureCount",
  "totalCollectedCount",
  "isScraping",
  "scrapeLockUntil",
  "scrapeLockOwner",
  "lastScrapeAt",
  "nextScrapeAt",
  "lastScrapeStatus",
  "lastScrapeError",
  "consecutiveScrapeFailures",
  "scrapeBackoffUntil",
];

const rejectInternalSourceControlFields = body().custom((_value, { req }) => {
  for (const field of DISALLOWED_SOURCE_CONTROL_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
      throw new Error(`${field} cannot be set by clients`);
    }
  }
  return true;
});

export const validateCreateNewsSource = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Source name is required")
    .isLength({ min: 2, max: 160 })
    .withMessage("Source name must be between 2 and 160 characters"),
  body("sourceType")
    .optional()
    .isIn(SOURCE_TYPES)
    .withMessage(`Source type must be one of: ${SOURCE_TYPES.join(", ")}`),
  body("websiteUrl")
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Website URL must be a valid HTTP or HTTPS URL"),
  body("feedUrl")
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Feed URL must be a valid HTTP or HTTPS URL"),
  body("category").optional().trim().isLength({ max: 60 }),
  body("language").optional().trim().isLength({ max: 60 }),
  body("description").optional().trim().isLength({ max: 1000 }),
  body("fetchIntervalMinutes")
    .optional()
    .isInt({ min: 5, max: 10080 })
    .withMessage("Fetch interval must be between 5 and 10080 minutes"),
  body("autoFetchEnabled").optional().isBoolean(),
  body("isActive").optional().isBoolean(),
  body("scrapingEnabled").optional().isBoolean(),
  body("scrapeMode")
    .optional()
    .isIn(SCRAPE_MODE_VALUES)
    .withMessage(`Scrape mode must be one of: ${SCRAPE_MODE_VALUES.join(", ")}`),
  body("scrapeIntervalMinutes")
    .optional()
    .isInt({ min: 30, max: 10080 })
    .withMessage("Scrape interval must be between 30 and 10080 minutes"),
  body("scrapeMaxPagesPerRun")
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage("Scrape max pages per run must be between 1 and 5"),
  body("scrapeMaxArticleCandidatesPerRun")
    .optional()
    .isInt({ min: 1, max: 40 })
    .withMessage("Scrape max article candidates per run must be between 1 and 40"),
  body("scrapeUseSitemap").optional().isBoolean(),
  body("scrapeUseHomepage").optional().isBoolean(),
  body("scrapeDraftAuthor")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid scrape draft author ID"),
  body("scrapeBackoffBaseMinutes")
    .optional()
    .isInt({ min: 1, max: 1440 })
    .withMessage("Scrape backoff base must be between 1 and 1440 minutes"),
  body("scrapeBackoffMaxMinutes")
    .optional()
    .isInt({ min: 1, max: 10080 })
    .withMessage("Scrape backoff max must be between 1 and 10080 minutes"),
  body().custom((_, { req }) => {
    const baseProvided = Object.prototype.hasOwnProperty.call(req.body || {}, "scrapeBackoffBaseMinutes");
    const maxProvided = Object.prototype.hasOwnProperty.call(req.body || {}, "scrapeBackoffMaxMinutes");
    if (baseProvided && maxProvided) {
      const base = Number(req.body.scrapeBackoffBaseMinutes);
      const max = Number(req.body.scrapeBackoffMaxMinutes);
      if (Number.isInteger(base) && Number.isInteger(max) && max < base) {
        throw new Error("Scrape backoff max must be greater than or equal to the base backoff.");
      }
    }
    return true;
  }),
  body("websiteUrl").custom((value, { req }) => {
    if (req.body?.scrapingEnabled === true || req.body?.scrapingEnabled === "true") {
      const websiteUrl = String(value || "").trim();
      if (!websiteUrl) {
        throw new Error("Website URL is required when website scraping is enabled");
      }
    }
    return true;
  }),
  body("scrapeDraftAuthor").custom((value, { req }) => {
    const enabled = req.body?.scrapingEnabled === true || req.body?.scrapingEnabled === "true";
    if (enabled && !value) {
      throw new Error("A designated scrape draft author is required when website scraping is enabled");
    }
    return true;
  }),
  body("scrapeMode").custom((value, { req }) => {
    const enabled = req.body?.scrapingEnabled === true || req.body?.scrapingEnabled === "true";
    if (enabled && String(value || "") === SCRAPE_MODES.DISABLED) {
      throw new Error("Scrape mode cannot be disabled when website scraping is enabled");
    }
    return true;
  }),
  rejectInternalSourceControlFields,
  handleValidationErrors,
];

export const validateUpdateNewsSource = [
  param("id").isMongoId().withMessage("Invalid news source ID"),
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 160 })
    .withMessage("Source name must be between 2 and 160 characters"),
  body("sourceType").optional().isIn(SOURCE_TYPES),
  body("websiteUrl")
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Website URL must be a valid HTTP or HTTPS URL"),
  body("feedUrl")
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Feed URL must be a valid HTTP or HTTPS URL"),
  body("category").optional().trim().isLength({ max: 60 }),
  body("language").optional().trim().isLength({ max: 60 }),
  body("description").optional().trim().isLength({ max: 1000 }),
  body("fetchIntervalMinutes")
    .optional()
    .isInt({ min: 5, max: 10080 })
    .withMessage("Fetch interval must be between 5 and 10080 minutes"),
  body("autoFetchEnabled").optional().isBoolean(),
  body("isActive").optional().isBoolean(),
  body("scrapingEnabled").optional().isBoolean(),
  body("scrapeMode")
    .optional()
    .isIn(SCRAPE_MODE_VALUES)
    .withMessage(`Scrape mode must be one of: ${SCRAPE_MODE_VALUES.join(", ")}`),
  body("scrapeIntervalMinutes")
    .optional()
    .isInt({ min: 30, max: 10080 })
    .withMessage("Scrape interval must be between 30 and 10080 minutes"),
  body("scrapeMaxPagesPerRun")
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage("Scrape max pages per run must be between 1 and 5"),
  body("scrapeMaxArticleCandidatesPerRun")
    .optional()
    .isInt({ min: 1, max: 40 })
    .withMessage("Scrape max article candidates per run must be between 1 and 40"),
  body("scrapeUseSitemap").optional().isBoolean(),
  body("scrapeUseHomepage").optional().isBoolean(),
  body("scrapeDraftAuthor")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid scrape draft author ID"),
  body("scrapeBackoffBaseMinutes")
    .optional()
    .isInt({ min: 1, max: 1440 })
    .withMessage("Scrape backoff base must be between 1 and 1440 minutes"),
  body("scrapeBackoffMaxMinutes")
    .optional()
    .isInt({ min: 1, max: 10080 })
    .withMessage("Scrape backoff max must be between 1 and 10080 minutes"),
  body().custom((_, { req }) => {
    const baseProvided = Object.prototype.hasOwnProperty.call(req.body || {}, "scrapeBackoffBaseMinutes");
    const maxProvided = Object.prototype.hasOwnProperty.call(req.body || {}, "scrapeBackoffMaxMinutes");
    if (baseProvided && maxProvided) {
      const base = Number(req.body.scrapeBackoffBaseMinutes);
      const max = Number(req.body.scrapeBackoffMaxMinutes);
      if (Number.isInteger(base) && Number.isInteger(max) && max < base) {
        throw new Error("Scrape backoff max must be greater than or equal to the base backoff.");
      }
    }
    return true;
  }),
  body("websiteUrl").custom((value, { req }) => {
    const enabled = req.body?.scrapingEnabled;
    if ((enabled === true || enabled === "true") && Object.prototype.hasOwnProperty.call(req.body || {}, "websiteUrl")) {
      const websiteUrl = String(value || "").trim();
      if (!websiteUrl) {
        throw new Error("Website URL is required when website scraping is enabled");
      }
    }
    return true;
  }),
  body("scrapeDraftAuthor").custom((value, { req }) => {
    const enabled = req.body?.scrapingEnabled;
    if ((enabled === true || enabled === "true") && Object.prototype.hasOwnProperty.call(req.body || {}, "scrapeDraftAuthor") && !value) {
      throw new Error("A designated scrape draft author is required when website scraping is enabled");
    }
    return true;
  }),
  body("scrapeMode").custom((value, { req }) => {
    const enabled = req.body?.scrapingEnabled === true || req.body?.scrapingEnabled === "true";
    if (enabled && String(value || "") === SCRAPE_MODES.DISABLED) {
      throw new Error("Scrape mode cannot be disabled when website scraping is enabled");
    }
    return true;
  }),
  rejectInternalSourceControlFields,
  handleValidationErrors,
];

export const validateVerifySourceReliability = [
  param("id").isMongoId().withMessage("Invalid news source ID"),
  body("reliabilityRating")
    .isIn(RELIABILITY_VALUES)
    .withMessage(
      `Reliability rating must be one of: ${RELIABILITY_VALUES.join(", ")}`
    ),
  body("verificationNotes")
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Verification notes cannot exceed 1000 characters"),
  handleValidationErrors,
];

export const validateReviewCollectedNews = [
  param("id").isMongoId().withMessage("Invalid collected news ID"),
  body("verificationStatus").optional().isIn(VERIFICATION_VALUES),
  body("duplicateStatus").optional().isIn(DUPLICATE_VALUES),
  body("importStatus").optional().isIn(IMPORT_STATUS_VALUES),
  body("category").optional().trim().isLength({ min: 2, max: 60 }),
  body("verificationNotes").optional().trim().isLength({ max: 600 }),
  handleValidationErrors,
];

export const validateImportUrl = [
  body("url")
    .trim()
    .notEmpty()
    .withMessage("Article URL is required")
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Article URL must begin with http:// or https://"),
  body("headline").optional().trim().isLength({ min: 3, max: 260 }),
  body("excerpt").optional().trim().isLength({ max: 2500 }),
  body("sourceId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("category").optional().trim().isLength({ max: 60 }),
  body("language").optional().trim().isLength({ max: 60 }),
  handleValidationErrors,
];

export const validateImportRss = [
  body("feedUrl")
    .trim()
    .notEmpty()
    .withMessage("RSS/Atom feed URL is required")
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Feed URL must begin with http:// or https://"),
  body("sourceId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("limit").optional().isInt({ min: 1, max: 50 }),
  body("category").optional().trim().isLength({ max: 60 }),
  body("language").optional().trim().isLength({ max: 60 }),
  handleValidationErrors,
];

export const validateImportManual = [
  body("headline")
    .trim()
    .notEmpty()
    .withMessage("Headline is required")
    .isLength({ min: 3, max: 260 })
    .withMessage("Headline must be between 3 and 260 characters"),
  body("excerpt").optional().trim().isLength({ max: 2500 }),
  body("content").optional().trim().isLength({ max: 20000 }),
  body("originalUrl")
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Original URL must begin with http:// or https://"),
  body("sourceId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("category").optional().trim().isLength({ max: 60 }),
  body("language").optional().trim().isLength({ max: 60 }),
  body("author").optional().trim().isLength({ max: 160 }),
  handleValidationErrors,
];

export const validateListCollectedNewsQuery = [
  query("sourceId")
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid source ID filter"),
  query("dateFrom")
    .optional({ checkFalsy: true })
    .isISO8601({ strict: true })
    .withMessage("dateFrom must be a valid ISO 8601 date"),
  query("dateTo")
    .optional({ checkFalsy: true })
    .isISO8601({ strict: true })
    .withMessage("dateTo must be a valid ISO 8601 date"),
  query("verificationStatus")
    .optional({ checkFalsy: true })
    .isIn(VERIFICATION_VALUES)
    .withMessage(
      `verificationStatus must be one of: ${VERIFICATION_VALUES.join(", ")}`
    ),
  query("importStatus")
    .optional({ checkFalsy: true })
    .isIn(IMPORT_STATUS_VALUES)
    .withMessage(
      `importStatus must be one of: ${IMPORT_STATUS_VALUES.join(", ")}`
    ),
  query("duplicateStatus")
    .optional({ checkFalsy: true })
    .isIn(DUPLICATE_VALUES)
    .withMessage(
      `duplicateStatus must be one of: ${DUPLICATE_VALUES.join(", ")}`
    ),
  query("sortBy")
    .optional({ checkFalsy: true })
    .isIn(["createdAt", "publishedAt", "headline", "category"])
    .withMessage(
      "sortBy must be one of: createdAt, publishedAt, headline, category"
    ),
  query("sortOrder")
    .optional({ checkFalsy: true })
    .isIn(["asc", "desc"])
    .withMessage("sortOrder must be asc or desc"),
  query("search")
    .optional()
    .isString()
    .isLength({ max: 120 })
    .withMessage("Search query cannot exceed 120 characters"),
  query("category")
    .optional()
    .isString()
    .isLength({ max: 60 })
    .withMessage("Category filter cannot exceed 60 characters"),
  query("language")
    .optional()
    .isString()
    .isLength({ max: 60 })
    .withMessage("Language filter cannot exceed 60 characters"),
  query("location")
    .optional()
    .isString()
    .isLength({ max: 140 })
    .withMessage("Location filter cannot exceed 140 characters"),
  query("page").optional({ checkFalsy: true }).isInt({ min: 1, max: 10000 }),
  query("limit").optional({ checkFalsy: true }).isInt({ min: 1, max: 100 }),
  handleValidationErrors,
];

export const validateSourceHistoryQuery = [
  param("id").isMongoId().withMessage("Invalid news source ID"),
  query("status")
    .optional({ checkFalsy: true })
    .isIn(HISTORY_STATUS_VALUES)
    .withMessage(
      `History status must be one of: ${HISTORY_STATUS_VALUES.join(", ")}`
    ),
  query("page").optional({ checkFalsy: true }).isInt({ min: 1, max: 10000 }),
  query("limit").optional({ checkFalsy: true }).isInt({ min: 1, max: 100 }),
  handleValidationErrors,
];

export const validateSendToAiNewsroom = [
  param("id").isMongoId().withMessage("Invalid collected news ID"),
  body("title")
    .optional({ nullable: true, checkFalsy: true })
    .isString()
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage("Title override must be between 3 and 200 characters"),
  body("section")
    .optional({ nullable: true, checkFalsy: true })
    .isString()
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage("Section override must be between 2 and 60 characters"),
  body("language")
    .optional({ nullable: true, checkFalsy: true })
    .isString()
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage("Language override must be between 2 and 60 characters"),
  body("forceNewDraft")
    .optional()
    .isBoolean({ strict: true })
    .withMessage("forceNewDraft must be a boolean"),
  handleValidationErrors,
];
