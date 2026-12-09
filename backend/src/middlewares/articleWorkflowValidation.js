import { body, param, query } from "express-validator";
import { handleValidationErrors } from "./validationMiddleware.js";
import { ARTICLE_STATUSES } from "../models/Article.js";
import { EDITORIAL_COMMENT_TYPES } from "../models/EditorialReviewComment.js";
import { getLanguageByCode, normalizeLanguageCode } from "../utils/languageUtils.js";

const optionalLanguageCodeRule = body("languageCode")
  .optional({ checkFalsy: true })
  .trim()
  .isLength({ max: 20 })
  .withMessage("Language code cannot exceed 20 characters")
  .bail()
  .custom((value) => {
    const normalized = normalizeLanguageCode(value);
    if (!normalized || !getLanguageByCode(normalized)) {
      throw new Error("Language code is not supported");
    }
    return true;
  });

const optionalVersionRule = body("expectedVersion")
  .optional({ values: "undefined" })
  .isInt({ min: 0 })
  .withMessage("expectedVersion must be a non-negative integer");

export const validateArticleIdParam = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  handleValidationErrors,
];

export const validateListArticlesQuery = [
  query("status")
    .optional({ checkFalsy: true })
    .isIn(Object.values(ARTICLE_STATUSES))
    .withMessage("Invalid article status filter"),
  query("authorId")
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid author ID filter"),
  query("assignedReviewer")
    .optional({ checkFalsy: true })
    .custom((val) => val === "me" || /^[a-f\d]{24}$/i.test(String(val)))
    .withMessage("assignedReviewer must be 'me' or a valid Mongo ID"),
  query("newspaperId")
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid newspaper ID filter"),
  query("categoryId")
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid category ID filter"),
  query("page").optional().isInt({ min: 1 }).withMessage("Invalid page"),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("Limit must be between 1 and 50"),
  handleValidationErrors,
];

export const validateCreateWorkflowArticle = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Article title is required")
    .isLength({ min: 3, max: 200 })
    .withMessage("Article title must be between 3 and 200 characters"),
  body("section").optional().trim().isLength({ max: 60 }),
  body("summary").optional().trim().isLength({ max: 600 }),
  body("content").optional().isString().isLength({ max: 50000 }),
  body("language").optional({ checkFalsy: true }).trim().isLength({ min: 2, max: 60 }),
  optionalLanguageCodeRule,
  body("newspaperId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("categoryId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("status")
    .optional()
    .isIn([ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED])
    .withMessage("New articles can only be created as Draft or Submitted"),
  handleValidationErrors,
];

export const validateUpdateWorkflowArticle = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("title")
    .optional()
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage("Article title must be between 3 and 200 characters"),
  body("section").optional().trim().isLength({ max: 60 }),
  body("summary").optional().trim().isLength({ max: 600 }),
  body("content").optional().isString().isLength({ max: 50000 }),
  body("language").optional({ checkFalsy: true }).trim().isLength({ min: 2, max: 60 }),
  optionalLanguageCodeRule,
  body("newspaperId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("categoryId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateSubmitArticle = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("note").optional().trim().isLength({ max: 2000 }),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateWorkflowVersionAction = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateReopenDraft = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("note").optional().trim().isLength({ max: 2000 }),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateAssignReviewer = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("reviewerId")
    .notEmpty()
    .withMessage("reviewerId is required")
    .isMongoId()
    .withMessage("Invalid reviewer ID"),
  body("note").optional().trim().isLength({ max: 2000 }),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateRequestChanges = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("comment")
    .trim()
    .notEmpty()
    .withMessage("Editorial change feedback is required")
    .isLength({ min: 3, max: 2000 })
    .withMessage("Feedback must be between 3 and 2000 characters"),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateApproveArticle = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("comment").optional().trim().isLength({ max: 2000 }),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateRejectArticle = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("reason")
    .custom((val, { req }) => {
      const candidate = String(val ?? req.body?.comment ?? "").trim();
      if (candidate.length < 3 || candidate.length > 2000) {
        throw new Error("Rejection reason must be between 3 and 2000 characters");
      }
      return true;
    }),
  optionalVersionRule,
  handleValidationErrors,
];

export const validatePublishArticle = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("note").optional().trim().isLength({ max: 2000 }),
  optionalVersionRule,
  handleValidationErrors,
];

export const validateAddArticleComment = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("comment")
    .trim()
    .notEmpty()
    .withMessage("Comment text is required")
    .isLength({ min: 2, max: 2000 })
    .withMessage("Comment must be between 2 and 2000 characters"),
  body("type")
    .optional()
    .isIn(Object.values(EDITORIAL_COMMENT_TYPES))
    .withMessage("Invalid comment type"),
  handleValidationErrors,
];

export const validateListNotificationsQuery = [
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 50 }),
  handleValidationErrors,
];

export const validateNotificationIdParam = [
  param("notificationId").isMongoId().withMessage("Invalid notification ID"),
  handleValidationErrors,
];
