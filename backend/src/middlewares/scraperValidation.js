import { body } from "express-validator";
import { stripUnsafeHtmlAndCode } from "../services/ai/aiProvider.js";
import { getLanguageByCode, normalizeLanguageCode } from "../utils/languageUtils.js";
import { handleValidationErrors } from "./validationMiddleware.js";

const WRITING_TONES = ["Professional", "Neutral", "Informative", "Formal"];
const ARTICLE_LENGTHS = ["Short", "Medium", "Long"];

export const validateExtractUrl = [
  body("url")
    .trim()
    .notEmpty()
    .withMessage("Article URL is required")
    .isLength({ max: 2000 })
    .withMessage("Article URL cannot exceed 2000 characters")
    .bail()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Article URL must begin with http:// or https://"),
  body("newspaperId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid newspaper ID"),
  body("categoryId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid category ID"),
  body("sourceId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid news source ID"),
  body("language")
    .optional({ nullable: true, checkFalsy: true })
    .customSanitizer((value) =>
      typeof value === "string" ? stripUnsafeHtmlAndCode(value) : value
    )
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage("Language must be between 2 and 60 characters"),
  body("languageCode")
    .optional({ nullable: true, checkFalsy: true })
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
    }),
  body("articleLength")
    .optional()
    .isIn(ARTICLE_LENGTHS)
    .withMessage(`Article length must be one of: ${ARTICLE_LENGTHS.join(", ")}`),
  body("writingTone")
    .optional()
    .isIn(WRITING_TONES)
    .withMessage(`Writing tone must be one of: ${WRITING_TONES.join(", ")}`),
  body("targetAudience")
    .optional()
    .trim()
    .isLength({ max: 160 })
    .withMessage("Target audience cannot exceed 160 characters"),
  body("additionalInstructions")
    .optional()
    .trim()
    .isLength({ max: 800 })
    .withMessage("Additional instructions cannot exceed 800 characters"),
  handleValidationErrors,
];
