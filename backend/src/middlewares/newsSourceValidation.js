import { body, param } from "express-validator";
import {
  COLLECTED_DUPLICATE_STATUSES,
  COLLECTED_IMPORT_STATUSES,
  COLLECTED_VERIFICATION_STATUSES,
} from "../models/CollectedNews.js";
import {
  NEWS_SOURCE_TYPES,
  SOURCE_RELIABILITY_RATINGS,
} from "../models/NewsSource.js";
import { handleValidationErrors } from "./validationMiddleware.js";

const SOURCE_TYPES = Object.values(NEWS_SOURCE_TYPES);
const RELIABILITY_VALUES = Object.values(SOURCE_RELIABILITY_RATINGS);
const VERIFICATION_VALUES = Object.values(COLLECTED_VERIFICATION_STATUSES);
const DUPLICATE_VALUES = Object.values(COLLECTED_DUPLICATE_STATUSES);
const IMPORT_STATUS_VALUES = Object.values(COLLECTED_IMPORT_STATUSES);

export const validateSourceIdParam = [
  param("id").isMongoId().withMessage("Invalid news source ID"),
  handleValidationErrors,
];

export const validateCollectedNewsIdParam = [
  param("id").isMongoId().withMessage("Invalid collected news ID"),
  handleValidationErrors,
];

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
