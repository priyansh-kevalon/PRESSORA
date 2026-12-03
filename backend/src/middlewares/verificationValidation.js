import { body, param, query } from "express-validator";
import env from "../config/env.js";
import {
  CLAIM_HUMAN_STATUSES,
  CLAIM_REVIEW_DECISIONS,
} from "../models/ArticleClaim.js";
import { HUMAN_EVIDENCE_REVIEW_STATUSES } from "../models/VerificationEvidence.js";
import {
  VERIFICATION_JOB_STATUSES,
  VERIFICATION_RISK_LEVELS,
  VERIFICATION_TRIGGER_MODES,
} from "../models/VerificationReport.js";
import { handleValidationErrors } from "./validationMiddleware.js";

const JOB_STATUS_VALUES = Object.values(VERIFICATION_JOB_STATUSES);
const RISK_LEVEL_VALUES = Object.values(VERIFICATION_RISK_LEVELS);
const TRIGGER_MODE_VALUES = Object.values(VERIFICATION_TRIGGER_MODES);
const CLAIM_DECISION_VALUES = Object.values(CLAIM_REVIEW_DECISIONS);
const CLAIM_HUMAN_STATUS_VALUES = Object.values(CLAIM_HUMAN_STATUSES);
const EVIDENCE_REVIEW_VALUES = [
  HUMAN_EVIDENCE_REVIEW_STATUSES.ACCEPTED,
  HUMAN_EVIDENCE_REVIEW_STATUSES.REJECTED,
  HUMAN_EVIDENCE_REVIEW_STATUSES.NEEDS_MORE_REVIEW,
];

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

export const validateListReportClaimsQuery = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  query("humanStatus")
    .optional({ checkFalsy: true })
    .isIn(CLAIM_HUMAN_STATUS_VALUES)
    .withMessage(
      `humanStatus must be one of: ${CLAIM_HUMAN_STATUS_VALUES.join(", ")}`
    ),
  query("disagreementsOnly").optional().isBoolean(),
  handleValidationErrors,
];

export const validateReportClaimParams = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  param("claimId").isMongoId().withMessage("Invalid claim ID"),
  handleValidationErrors,
];

export const validateSubmitClaimReview = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  param("claimId").isMongoId().withMessage("Invalid claim ID"),
  body("decision")
    .isIn(CLAIM_DECISION_VALUES)
    .withMessage(
      `decision must be one of: ${CLAIM_DECISION_VALUES.join(", ")}`
    ),
  body("notes").optional().isString().trim().isLength({ max: 1000 }),
  body("reason").optional().isString().trim().isLength({ max: 1000 }),
  body("expectedVersion").optional().isInt({ min: 0, max: 100000 }),
  handleValidationErrors,
];

export const validateUpdateClaimReview = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  param("claimId").isMongoId().withMessage("Invalid claim ID"),
  body("decision")
    .isIn(CLAIM_DECISION_VALUES)
    .withMessage(
      `decision must be one of: ${CLAIM_DECISION_VALUES.join(", ")}`
    ),
  body("notes").optional().isString().trim().isLength({ max: 1000 }),
  body("reason")
    .isString()
    .trim()
    .isLength({ min: 3, max: 1000 })
    .withMessage("Explicit review update reason (3-1000 characters) is required"),
  body("expectedVersion")
    .isInt({ min: 0, max: 100000 })
    .withMessage("expectedVersion is required when updating an existing review"),
  handleValidationErrors,
];

export const validateReviewEvidence = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  param("evidenceId").isMongoId().withMessage("Invalid evidence ID"),
  body("status")
    .isIn(EVIDENCE_REVIEW_VALUES)
    .withMessage(`status must be one of: ${EVIDENCE_REVIEW_VALUES.join(", ")}`),
  body("reason").optional().isString().trim().isLength({ max: 1000 }),
  body("expectedVersion").optional().isInt({ min: 0, max: 100000 }),
  handleValidationErrors,
];

export const validateAddEditorialNote = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  body("note")
    .isString()
    .trim()
    .isLength({ min: 3, max: 1500 })
    .withMessage("Editorial review note must be between 3 and 1500 characters"),
  handleValidationErrors,
];

export const validateAdditionalEvidenceRequest = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  body("summary")
    .isString()
    .trim()
    .isLength({ min: 3, max: 1000 })
    .withMessage(
      "Additional evidence request summary must be between 3 and 1000 characters"
    ),
  body("claimIds").optional().isArray({ max: 30 }),
  body("claimIds.*").optional().isMongoId().withMessage("Invalid claim ID"),
  handleValidationErrors,
];

export const validateResolveAdditionalEvidence = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  param("requestId")
    .isMongoId()
    .withMessage("Invalid additional evidence request ID"),
  handleValidationErrors,
];

export const validateReadyForSignOff = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  body("expectedVersion").optional().isInt({ min: 0, max: 100000 }),
  handleValidationErrors,
];

export const validateSignOffReport = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  body("notes").optional().isString().trim().isLength({ max: 1500 }),
  body("acknowledgeLimitations")
    .isBoolean()
    .withMessage("acknowledgeLimitations must be a boolean"),
  body("acknowledgeUnresolvedRisks").optional().isBoolean(),
  body("expectedVersion").optional().isInt({ min: 0, max: 100000 }),
  handleValidationErrors,
];

export const validateListReportActivitiesQuery = [
  param("reportId").isMongoId().withMessage("Invalid verification report ID"),
  query("limit").optional().isInt({ min: 1, max: 100 }),
  handleValidationErrors,
];
