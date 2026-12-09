import { body, param } from "express-validator";
import { handleValidationErrors } from "./validationMiddleware.js";
import {
  NEWSPAPER_STATUSES,
  PUBLICATION_DAYS,
  PUBLICATION_FREQUENCIES,
} from "../models/Newspaper.js";
import { CATEGORY_STATUSES } from "../models/NewspaperCategory.js";
import { EDITION_STATUSES } from "../models/Edition.js";
import { normalizeLanguageCode, getLanguageByCode } from "../utils/languageUtils.js";
import { validateStateDistrict, findIndiaState } from "../utils/indiaGeoUtils.js";

const COVERAGE_TYPES = ["", "national", "state", "district", "city", "local"];

const optionalLanguageCodeField = (path) =>
  body(path)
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

const validateDistributionFields = (prefix = "distribution") => [
  body(prefix).optional().isObject().withMessage(`${prefix} must be an object`),
  body(`${prefix}.country`).optional({ checkFalsy: true }).trim().isLength({ max: 80 }).withMessage("Country cannot exceed 80 characters"),
  body(`${prefix}.state`).optional({ checkFalsy: true }).trim().isLength({ max: 120 }).withMessage("State cannot exceed 120 characters"),
  body(`${prefix}.stateCode`).optional({ checkFalsy: true }).trim().isLength({ max: 20 }).withMessage("State code cannot exceed 20 characters"),
  body(`${prefix}.district`).optional({ checkFalsy: true }).trim().isLength({ max: 120 }).withMessage("District cannot exceed 120 characters"),
  body(`${prefix}.districtCode`).optional({ checkFalsy: true }).trim().isLength({ max: 40 }).withMessage("District code cannot exceed 40 characters"),
  body(`${prefix}.city`).optional({ checkFalsy: true }).trim().isLength({ max: 120 }).withMessage("City cannot exceed 120 characters"),
  body(`${prefix}.coverageType`).optional({ checkFalsy: true }).trim().isIn(COVERAGE_TYPES).withMessage(`coverageType must be one of: ${COVERAGE_TYPES.filter(Boolean).join(", ")}`),
  body(`${prefix}.areaLabel`).optional({ checkFalsy: true }).trim().isLength({ max: 160 }).withMessage("Area label cannot exceed 160 characters"),
  body(prefix).optional().custom((dist) => {
    if (!dist || typeof dist !== "object") return true;
    const state = (dist.state || dist.stateCode || "").trim();
    const district = (dist.district || "").trim();
    if (district && !state) {
      throw new Error("State is required when district is provided");
    }
    if (state) {
      const stateObj = findIndiaState({ code: dist.stateCode, name: dist.state, slug: dist.state });
      if (!stateObj) {
        throw new Error("Invalid state/UT");
      }
      if (district) {
        const result = validateStateDistrict({ stateCode: stateObj.code, districtName: district });
        if (!result.valid) {
          throw new Error("District does not belong to the selected state/UT");
        }
      }
    }
    return true;
  }),
];

const isValidMediaPathOrUrl = (value) => {
  if (!value) return true;
  if (value.startsWith("/api/media/files/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const validateNewspaperIdParam = [
  param("newspaperId").isMongoId().withMessage("Invalid newspaper ID"),
  handleValidationErrors,
];

export const validateCategoryParams = [
  param("newspaperId").isMongoId().withMessage("Invalid newspaper ID"),
  param("categoryId").isMongoId().withMessage("Invalid category ID"),
  handleValidationErrors,
];

export const validateEditionIdParam = [
  param("editionId").isMongoId().withMessage("Invalid edition ID"),
  handleValidationErrors,
];

export const validateEditionArticleParams = [
  param("editionId").isMongoId().withMessage("Invalid edition ID"),
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  handleValidationErrors,
];

export const validateCreateNewspaper = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Newspaper name is required")
    .isLength({ min: 2, max: 120 })
    .withMessage("Newspaper name must be between 2 and 120 characters"),
  body("slug")
    .optional({ checkFalsy: true })
    .trim()
    .toLowerCase()
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage("Slug may only contain lowercase letters, numbers, and hyphens"),
  body("description")
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Description cannot exceed 1000 characters"),
  body("logo")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 500 })
    .custom(isValidMediaPathOrUrl)
    .withMessage("Logo must be an uploaded media path or valid http/https URL"),
  body("coverImage")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 500 })
    .custom(isValidMediaPathOrUrl)
    .withMessage("Cover image must be an uploaded media path or valid http/https URL"),
  body("language")
    .trim()
    .notEmpty()
    .withMessage("Language is required")
    .isLength({ min: 2, max: 60 })
    .withMessage("Language must be between 2 and 60 characters"),
  body("timezone")
    .trim()
    .notEmpty()
    .withMessage("Timezone is required")
    .isLength({ min: 2, max: 80 })
    .withMessage("Timezone must be between 2 and 80 characters"),
  body("publicationFrequency")
    .optional()
    .isIn(PUBLICATION_FREQUENCIES)
    .withMessage(
      `Publication frequency must be one of: ${PUBLICATION_FREQUENCIES.join(", ")}`
    ),
  body("publicationDays")
    .optional()
    .isArray()
    .withMessage("Publication days must be an array")
    .custom((days) => days.every((d) => PUBLICATION_DAYS.includes(d)))
    .withMessage("Publication days contain invalid day names"),
  body("publisherName")
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage("Publisher name cannot exceed 120 characters"),
  body("editorName")
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage("Editor name cannot exceed 120 characters"),
  body("contactEmail")
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage("Contact email must be a valid email address"),
  body("website")
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Website must be a valid URL starting with http:// or https://"),
  body("address")
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage("Address cannot exceed 300 characters"),
  body("primaryColor")
    .optional({ checkFalsy: true })
    .trim()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage("Primary color must be a valid 6-digit hex code"),
  body("secondaryColor")
    .optional({ checkFalsy: true })
    .trim()
    .matches(/^#[0-9A-Fa-f]{6}$/)
    .withMessage("Secondary color must be a valid 6-digit hex code"),
  body("status")
    .optional()
    .isIn(Object.values(NEWSPAPER_STATUSES))
    .withMessage(`Status must be one of: ${Object.values(NEWSPAPER_STATUSES).join(", ")}`),
  optionalLanguageCodeField("languageCode"),
  body("supportedLanguages").optional().isArray().withMessage("supportedLanguages must be an array"),
  body("supportedLanguages.*.code").optional({ checkFalsy: true }).trim().isLength({ max: 20 }).withMessage("supportedLanguages code cannot exceed 20 characters"),
  body("supportedLanguages.*.name").optional({ checkFalsy: true }).trim().isLength({ max: 60 }).withMessage("supportedLanguages name cannot exceed 60 characters"),
  body("supportedLanguages.*.script").optional({ checkFalsy: true }).trim().isLength({ max: 60 }).withMessage("supportedLanguages script cannot exceed 60 characters"),
  ...validateDistributionFields("distribution"),
  handleValidationErrors,
];

export const validateUpdateNewspaper = [
  param("newspaperId").isMongoId().withMessage("Invalid newspaper ID"),
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage("Newspaper name must be between 2 and 120 characters"),
  body("slug")
    .optional({ checkFalsy: true })
    .trim()
    .toLowerCase()
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage("Slug may only contain lowercase letters, numbers, and hyphens"),
  body("description").optional().trim().isLength({ max: 1000 }),
  body("logo")
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 })
    .custom(isValidMediaPathOrUrl)
    .withMessage("Logo must be an uploaded media path or valid http/https URL"),
  body("coverImage")
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 })
    .custom(isValidMediaPathOrUrl)
    .withMessage("Cover image must be an uploaded media path or valid http/https URL"),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  body("timezone").optional().trim().isLength({ min: 2, max: 80 }),
  body("publicationFrequency").optional().isIn(PUBLICATION_FREQUENCIES),
  body("publicationDays")
    .optional()
    .isArray()
    .custom((days) => days.every((d) => PUBLICATION_DAYS.includes(d))),
  body("publisherName").optional().trim().isLength({ max: 120 }),
  body("editorName").optional().trim().isLength({ max: 120 }),
  body("contactEmail")
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage("Contact email must be valid"),
  body("website")
    .optional({ checkFalsy: true })
    .trim()
    .isURL({ protocols: ["http", "https"], require_protocol: true })
    .withMessage("Website must start with http:// or https://"),
  body("address").optional().trim().isLength({ max: 300 }),
  body("primaryColor").optional().trim().matches(/^#[0-9A-Fa-f]{6}$/),
  body("secondaryColor").optional().trim().matches(/^#[0-9A-Fa-f]{6}$/),
  body("status").optional().isIn(Object.values(NEWSPAPER_STATUSES)),
  optionalLanguageCodeField("languageCode"),
  body("supportedLanguages").optional().isArray().withMessage("supportedLanguages must be an array"),
  body("supportedLanguages.*.code").optional({ checkFalsy: true }).trim().isLength({ max: 20 }).withMessage("supportedLanguages code cannot exceed 20 characters"),
  body("supportedLanguages.*.name").optional({ checkFalsy: true }).trim().isLength({ max: 60 }).withMessage("supportedLanguages name cannot exceed 60 characters"),
  body("supportedLanguages.*.script").optional({ checkFalsy: true }).trim().isLength({ max: 60 }).withMessage("supportedLanguages script cannot exceed 60 characters"),
  ...validateDistributionFields("distribution"),
  handleValidationErrors,
];

export const validateCreateCategory = [
  param("newspaperId").isMongoId().withMessage("Invalid newspaper ID"),
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Category name is required")
    .isLength({ min: 2, max: 80 })
    .withMessage("Category name must be between 2 and 80 characters"),
  body("slug")
    .optional({ checkFalsy: true })
    .trim()
    .toLowerCase()
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage("Slug may only contain lowercase letters, numbers, and hyphens"),
  body("description").optional().trim().isLength({ max: 400 }),
  body("displayOrder")
    .optional()
    .isInt({ min: 0 })
    .withMessage("Display order must be a non-negative integer"),
  body("status").optional().isIn(Object.values(CATEGORY_STATUSES)),
  handleValidationErrors,
];

export const validateUpdateCategory = [
  param("newspaperId").isMongoId().withMessage("Invalid newspaper ID"),
  param("categoryId").isMongoId().withMessage("Invalid category ID"),
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 80 })
    .withMessage("Category name must be between 2 and 80 characters"),
  body("slug")
    .optional({ checkFalsy: true })
    .trim()
    .toLowerCase()
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  body("description").optional().trim().isLength({ max: 400 }),
  body("displayOrder").optional().isInt({ min: 0 }),
  body("status").optional().isIn(Object.values(CATEGORY_STATUSES)),
  handleValidationErrors,
];

export const validateReorderCategories = [
  param("newspaperId").isMongoId().withMessage("Invalid newspaper ID"),
  body("orderedCategoryIds")
    .isArray({ min: 1 })
    .withMessage("orderedCategoryIds must be a non-empty array of category IDs"),
  body("orderedCategoryIds.*").isMongoId().withMessage("Invalid category ID in list"),
  handleValidationErrors,
];

export const validateCreateEdition = [
  body("newspaperId")
    .notEmpty()
    .withMessage("Newspaper selection is required")
    .isMongoId()
    .withMessage("Invalid newspaper ID"),
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Edition name is required")
    .isLength({ min: 2, max: 150 })
    .withMessage("Edition name must be between 2 and 150 characters"),
  body("editionCode")
    .trim()
    .notEmpty()
    .withMessage("Edition code is required")
    .toUpperCase()
    .isLength({ min: 2, max: 40 })
    .matches(/^[A-Z0-9][A-Z0-9_-]*$/)
    .withMessage(
      "Edition code may only contain uppercase letters, numbers, hyphens, and underscores"
    ),
  body("publicationDate")
    .notEmpty()
    .withMessage("Publication date is required")
    .isISO8601()
    .withMessage("Publication date must be a valid date"),
  body("language")
    .trim()
    .notEmpty()
    .withMessage("Language is required")
    .isLength({ min: 2, max: 60 }),
  body("region").optional().trim().isLength({ max: 100 }),
  body("timezone")
    .trim()
    .notEmpty()
    .withMessage("Timezone is required")
    .isLength({ min: 2, max: 80 }),
  body("categories").optional().isArray(),
  body("categories.*").optional().isMongoId().withMessage("Invalid category ID"),
  body("selectedArticleIds").optional().isArray(),
  body("selectedArticleIds.*")
    .optional()
    .isMongoId()
    .withMessage("Invalid article ID"),
  body("pageCount")
    .optional()
    .isInt({ min: 1, max: 500 })
    .withMessage("Page count must be between 1 and 500"),
  optionalLanguageCodeField("languageCode"),
  body("distribution").optional().isObject().withMessage("distribution must be an object"),
  body("distribution.state").optional({ checkFalsy: true }).trim().isLength({ max: 120 }),
  body("distribution.district").optional({ checkFalsy: true }).trim().isLength({ max: 120 }),
  body("distribution.city").optional({ checkFalsy: true }).trim().isLength({ max: 120 }),
  body("distribution.areaLabel").optional({ checkFalsy: true }).trim().isLength({ max: 160 }),
  body("distribution").optional().custom((dist) => {
    if (!dist || typeof dist !== "object") return true;
    const state = (dist.state || "").trim();
    const district = (dist.district || "").trim();
    if (district && !state) throw new Error("State is required when district is provided");
    if (state) {
      const stateObj = findIndiaState({ name: state, code: state, slug: state });
      if (!stateObj) throw new Error("Invalid state/UT");
      if (district) {
        const result = validateStateDistrict({ stateCode: stateObj.code, districtName: district });
        if (!result.valid) throw new Error("District does not belong to the selected state/UT");
      }
    }
    return true;
  }),
  handleValidationErrors,
];

export const validateUpdateEdition = [
  param("editionId").isMongoId().withMessage("Invalid edition ID"),
  body("name").optional().trim().isLength({ min: 2, max: 150 }),
  body("editionCode")
    .optional()
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 40 })
    .matches(/^[A-Z0-9][A-Z0-9_-]*$/),
  body("publicationDate").optional().isISO8601(),
  body("language").optional().trim().isLength({ min: 2, max: 60 }),
  body("region").optional().trim().isLength({ max: 100 }),
  body("timezone").optional().trim().isLength({ min: 2, max: 80 }),
  body("categories").optional().isArray(),
  body("categories.*").optional().isMongoId(),
  body("pageCount").optional().isInt({ min: 1, max: 500 }),
  body("scheduledAt").optional({ nullable: true }).isISO8601(),
  body("status")
    .optional()
    .isIn(Object.values(EDITION_STATUSES))
    .withMessage(`Status must be one of: ${Object.values(EDITION_STATUSES).join(", ")}`),
  optionalLanguageCodeField("languageCode"),
  body("distribution").optional().isObject().withMessage("distribution must be an object"),
  body("distribution.state").optional({ checkFalsy: true }).trim().isLength({ max: 120 }),
  body("distribution.district").optional({ checkFalsy: true }).trim().isLength({ max: 120 }),
  body("distribution.city").optional({ checkFalsy: true }).trim().isLength({ max: 120 }),
  body("distribution.areaLabel").optional({ checkFalsy: true }).trim().isLength({ max: 160 }),
  body("distribution").optional().custom((dist) => {
    if (!dist || typeof dist !== "object") return true;
    const state = (dist.state || "").trim();
    const district = (dist.district || "").trim();
    if (district && !state) throw new Error("State is required when district is provided");
    if (state) {
      const stateObj = findIndiaState({ name: state, code: state, slug: state });
      if (!stateObj) throw new Error("Invalid state/UT");
      if (district) {
        const result = validateStateDistrict({ stateCode: stateObj.code, districtName: district });
        if (!result.valid) throw new Error("District does not belong to the selected state/UT");
      }
    }
    return true;
  }),
  handleValidationErrors,
];

export const validateDuplicateEdition = [
  param("editionId").isMongoId().withMessage("Invalid edition ID"),
  body("name").optional({ checkFalsy: true }).trim().isLength({ min: 2, max: 150 }),
  body("editionCode")
    .optional({ checkFalsy: true })
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 40 })
    .matches(/^[A-Z0-9][A-Z0-9_-]*$/),
  body("publicationDate").optional({ checkFalsy: true }).isISO8601(),
  handleValidationErrors,
];

export const validateAddEditionArticle = [
  param("editionId").isMongoId().withMessage("Invalid edition ID"),
  body("articleId")
    .notEmpty()
    .withMessage("articleId is required")
    .isMongoId()
    .withMessage("Invalid article ID"),
  handleValidationErrors,
];

export const validateReorderEditionArticles = [
  param("editionId").isMongoId().withMessage("Invalid edition ID"),
  body("orderedArticleIds")
    .isArray()
    .withMessage("orderedArticleIds must be an array"),
  body("orderedArticleIds.*")
    .isMongoId()
    .withMessage("Invalid article ID in list"),
  handleValidationErrors,
];
