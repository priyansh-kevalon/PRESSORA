import { body, param, query } from "express-validator";
import env from "../config/env.js";
import {
  VERIFICATION_JOB_STATUSES,
  VERIFICATION_RISK_LEVELS,
  VERIFICATION_TRIGGER_MODES,
} from "../models/VerificationReport.js";
import { handleValidationErrors } from "./validationMiddleware.js";

const JOB_STATUS_VALUES = Object.values(VERIFICATION_JOB_STATUSES);
const RISK_LEVEL_VALUES = Object.values(VERIFICATION_RISK_LEVELS);
const TRIGGER_MODE_VALUES = Object.values(VERIFICATION_TRIGGER_MODES);

export const validateVerificationArticleParam = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  handleValidationErrors,
];

export const validateVerificationReportParam = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  handleValidationErrors,
];

export const validateRunArticleVerification = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("triggerMode")
    .optional()
    .isIn(TRIGGER_MODE_VALUES)
    .withMessage(
      `triggerMode must be one of: ${TRIGGER_MODE_VALUES.join(", ")}`
    ),
  body("editorUrls")
    .optional()
    .isArray({ max: env.verification.maxEvidenceUrls })
    .withMessage(
      `editorUrls must be an array with at most ${env.verification.maxEvidenceUrls} items`
    ),
  body("editorUrls.*")
    .optional()
    .isString()
    .trim()
    .isLength({ min: 5, max: 600 })
    .withMessage("Each evidence URL must be a valid URL string."),
  body("officialNotes")
    .optional()
    .isArray({ max: 10 })
    .withMessage("officialNotes must be an array with at most 10 items"),
  body("officialNotes.*.title")
    .optional()
    .isString()
    .trim()
    .isLength({ min: 2, max: 260 })
    .withMessage("Official note title must be between 2 and 260 characters"),
  body("officialNotes.*.excerpt")
    .optional()
    .isString()
    .trim()
    .isLength({ max: 2500 }),
  body("officialNotes.*.documentUrl")
    .optional({ checkFalsy: true })
    .isString()
    .trim()
    .isLength({ max: 600 }),
  handleValidationErrors,
];

export const validateRetryVerificationReport = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  body("triggerMode")
    .optional()
    .isIn(TRIGGER_MODE_VALUES)
    .withMessage(
      `triggerMode must be one of: ${TRIGGER_MODE_VALUES.join(", ")}`
    ),
  handleValidationErrors,
];

export const validateListVerificationReportsQuery = [
  query("status")
    .optional({ checkFalsy: true })
    .isIn(JOB_STATUS_VALUES)
    .withMessage(`status must be one of: ${JOB_STATUS_VALUES.join(", ")}`),
  query("riskLevel")
    .optional({ checkFalsy: true })
    .isIn(RISK_LEVEL_VALUES)
    .withMessage(`riskLevel must be one of: ${RISK_LEVEL_VALUES.join(", ")}`),
  query("articleId")
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage("articleId must be a valid MongoDB ID"),
  query("page").optional().isInt({ min: 1, max: 10000 }),
  query("limit").optional().isInt({ min: 1, max: 50 }),
  handleValidationErrors,
];
