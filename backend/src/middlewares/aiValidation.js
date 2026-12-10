import { body, param } from "express-validator";
import { handleValidationErrors } from "./validationMiddleware.js";
import { ARTICLE_STATUSES } from "../models/Article.js";
import { getLanguageByCode, normalizeLanguageCode } from "../utils/languageUtils.js";

const WRITING_TONES = ["Professional", "Neutral", "Informative", "Formal"];
const ARTICLE_LENGTHS = ["Short", "Medium", "Long"];
const SUMMARY_LENGTHS = ["Short", "Medium", "Detailed"];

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

export const validateGenerateNews = [
  body("topic")
    .trim()
    .notEmpty()
    .withMessage("News topic is required")
    .isLength({ min: 3, max: 300 })
    .withMessage("News topic must be between 3 and 300 characters"),
  body("sourceContent")
    .optional()
    .isString()
    .isLength({ max: 25000 })
    .withMessage("Source content cannot exceed 25,000 characters"),
  body("sourceUrl")
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Source URL must begin with http:// or https://"),
  body("newspaperId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid newspaper ID"),
  body("categoryId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid category ID"),
  body("language")
    .optional()
    .trim()
    .isLength({ min: 2, max: 60 }),
  body("articleLength")
    .optional()
    .isIn(ARTICLE_LENGTHS)
    .withMessage(`Article length must be one of: ${ARTICLE_LENGTHS.join(", ")}`),
  body("writingTone")
    .optional()
    .isIn(WRITING_TONES)
    .withMessage(`Writing tone must be one of: ${WRITING_TONES.join(", ")}`),
  body("targetAudience").optional().trim().isLength({ max: 160 }),
  body("additionalInstructions").optional().trim().isLength({ max: 1000 }),
  handleValidationErrors,
];

export const validateGenerateHeadlines = [
  body("content")
    .trim()
    .notEmpty()
    .withMessage("Article content is required")
    .isLength({ min: 20, max: 25000 })
    .withMessage("Article content must be between 20 and 25,000 characters"),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  body("headlineStyle").optional().trim().isLength({ max: 100 }),
  body("targetAudience").optional().trim().isLength({ max: 160 }),
  handleValidationErrors,
];

export const validateSummarize = [
  body("content")
    .trim()
    .notEmpty()
    .withMessage("Article content is required")
    .isLength({ min: 20, max: 25000 }),
  body("targetLanguage").optional().trim().isLength({ min: 2, max: 60 }),
  body("summaryLength").optional().isIn(SUMMARY_LENGTHS),
  handleValidationErrors,
];

export const validateRewrite = [
  body("title").optional().trim().isLength({ max: 240 }),
  body("content")
    .trim()
    .notEmpty()
    .withMessage("Article content is required")
    .isLength({ min: 20, max: 25000 }),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  body("writingTone").optional().isIn(WRITING_TONES),
  body("instructions").optional().trim().isLength({ max: 800 }),
  handleValidationErrors,
];

export const validateGrammar = [
  body("text")
    .trim()
    .notEmpty()
    .withMessage("Text is required for grammar correction")
    .isLength({ min: 10, max: 25000 }),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  handleValidationErrors,
];

export const validateSeoOptimize = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Headline is required for SEO optimization")
    .isLength({ min: 3, max: 240 }),
  body("summary").optional().trim().isLength({ max: 1000 }),
  body("content")
    .trim()
    .notEmpty()
    .withMessage("Article content is required")
    .isLength({ min: 20, max: 25000 }),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  body("targetKeyword").optional().trim().isLength({ max: 100 }),
  handleValidationErrors,
];

export const validateCategorize = [
  body("newspaperId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid newspaper ID"),
  body("title").optional().trim().isLength({ max: 240 }),
  body("content")
    .trim()
    .notEmpty()
    .withMessage("Article content is required for categorization")
    .isLength({ min: 20, max: 25000 }),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  handleValidationErrors,
];

export const validateTranslate = [
  body("headline")
    .trim()
    .notEmpty()
    .withMessage("Headline is required for translation")
    .isLength({ min: 2, max: 240 }),
  body("summary").optional().trim().isLength({ max: 1000 }),
  body("content")
    .trim()
    .notEmpty()
    .withMessage("Article content is required for translation")
    .isLength({ min: 10, max: 25000 }),
  body("seoTitle").optional().trim().isLength({ max: 140 }),
  body("seoDescription").optional().trim().isLength({ max: 350 }),
  body("sourceLanguage").optional().trim().isLength({ min: 2, max: 60 }),
  body("targetLanguage")
    .trim()
    .notEmpty()
    .withMessage("Target language is required")
    .isLength({ min: 2, max: 60 }),
  handleValidationErrors,
];

export const validateDuplicateCheck = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Article title is required")
    .isLength({ min: 3, max: 240 }),
  body("content").optional().isString().isLength({ max: 25000 }),
  body("excludeArticleId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId(),
  body("useAiSemantic").optional().isBoolean(),
  handleValidationErrors,
];

export const validateSuggestImages = [
  body("headline")
    .trim()
    .notEmpty()
    .withMessage("Headline is required for image suggestions")
    .isLength({ min: 3, max: 240 }),
  body("summary").optional().trim().isLength({ max: 1000 }),
  body("category").optional().trim().isLength({ max: 80 }),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  handleValidationErrors,
];

export const validateHistoryIdParam = [
  param("id").isMongoId().withMessage("Invalid history record ID"),
  handleValidationErrors,
];

export const validateSaveAiArticle = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Article headline is required")
    .isLength({ min: 3, max: 200 }),
  body("summary").optional().trim().isLength({ max: 600 }),
  body("content").optional().isString().isLength({ max: 50000 }),
  body("section").optional().trim().isLength({ max: 60 }),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  optionalLanguageCodeRule,
  body("translations").optional().isArray({ max: 30 }),
  body("newspaperId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid newspaper ID"),
  body("categoryId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid category ID"),
  body("status")
    .optional()
    .isIn([ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED])
    .withMessage(
      "AI-generated articles can only be saved as Draft or Submitted for human editorial review."
    ),
  handleValidationErrors,
];

export const validateArticleIdParam = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  handleValidationErrors,
];

export const validateUpdateAiArticle = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("title").optional().trim().isLength({ min: 3, max: 200 }),
  body("summary").optional().trim().isLength({ max: 600 }),
  body("content").optional().isString().isLength({ max: 50000 }),
  body("section").optional().trim().isLength({ max: 60 }),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  optionalLanguageCodeRule,
  body("translations").optional().isArray({ max: 30 }),
  body("translation").optional().isObject(),
  body("newspaperId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("categoryId").optional({ nullable: true, checkFalsy: true }).isMongoId(),
  body("expectedVersion")
    .optional({ values: "undefined" })
    .isInt({ min: 0 })
    .withMessage("expectedVersion must be a non-negative integer"),
  body("status")
    .not()
    .exists()
    .withMessage(
      "Workflow status cannot be changed via AI article edit. Use canonical workflow actions."
    ),
  body("workflowVersion")
    .not()
    .exists()
    .withMessage("workflowVersion cannot be modified directly."),
  body("verificationSummary")
    .not()
    .exists()
    .withMessage("verificationSummary cannot be modified directly."),
  body("author")
    .not()
    .exists()
    .withMessage("Article ownership fields cannot be modified."),
  body("organization")
    .not()
    .exists()
    .withMessage("Article organization cannot be modified."),
  handleValidationErrors,
];
