import { body, param } from "express-validator";
import { handleValidationErrors } from "./validationMiddleware.js";
import { ORGANIZATION_STATUSES } from "../models/Organization.js";
import { MEMBERSHIP_STATUSES } from "../models/OrganizationMembership.js";
import { ASSIGNABLE_ORG_ROLES } from "../config/roles.js";
import { ARTICLE_STATUSES } from "../models/Article.js";

const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

export const validateCreateOrganization = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Organization name is required")
    .isLength({ min: 2, max: 120 })
    .withMessage("Organization name must be between 2 and 120 characters"),
  body("slug")
    .optional({ checkFalsy: true })
    .trim()
    .toLowerCase()
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .withMessage("Slug may only contain lowercase letters, numbers, and hyphens"),
  body("logo")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage("Logo URL cannot exceed 500 characters"),
  handleValidationErrors,
];

export const validateUpdateOrganization = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage("Organization name must be between 2 and 120 characters"),
  body("logo")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Logo URL cannot exceed 500 characters"),
  body("status")
    .not()
    .exists()
    .withMessage("Organization status must be changed through the owner-only status action"),
  body("editorialPolicy.requireVerificationSignOffForApproval")
    .optional()
    .isBoolean()
    .withMessage("requireVerificationSignOffForApproval must be boolean"),
  handleValidationErrors,
];

export const validateUpdateOrganizationStatus = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  body("status")
    .isIn([ORGANIZATION_STATUSES.ACTIVE, ORGANIZATION_STATUSES.SUSPENDED])
    .withMessage("Status must be active or suspended"),
  handleValidationErrors,
];

export const validateTransferOrganizationOwnership = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  body("targetMembershipId")
    .isMongoId()
    .withMessage("Select a valid organization Admin"),
  body("currentPassword")
    .isString()
    .notEmpty()
    .isLength({ max: 128 })
    .withMessage("Current password is required"),
  body("confirmation")
    .equals("TRANSFER OWNERSHIP")
    .withMessage("Enter TRANSFER OWNERSHIP to confirm this action"),
  handleValidationErrors,
];

export const validateAddMember = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("User email is required")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),
  body("role")
    .optional()
    .isIn(ASSIGNABLE_ORG_ROLES)
    .withMessage(`Role must be one of: ${ASSIGNABLE_ORG_ROLES.join(", ")}`),
  body("status")
    .optional()
    .isIn([MEMBERSHIP_STATUSES.ACTIVE, MEMBERSHIP_STATUSES.SUSPENDED])
    .withMessage("Initial member status must be active or suspended"),
  handleValidationErrors,
];

export const validateMemberIdParam = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  param("membershipId").isMongoId().withMessage("Invalid membership ID"),
  handleValidationErrors,
];

export const validateUpdateMember = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  param("membershipId").isMongoId().withMessage("Invalid membership ID"),
  body("role")
    .optional()
    .isIn(ASSIGNABLE_ORG_ROLES)
    .withMessage(`Role must be one of: ${ASSIGNABLE_ORG_ROLES.join(", ")}`),
  body("status")
    .optional()
    .isIn([MEMBERSHIP_STATUSES.ACTIVE, MEMBERSHIP_STATUSES.SUSPENDED])
    .withMessage("Status must be active or suspended"),
  handleValidationErrors,
];

export const validateCreateInvitation = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  body("fullName")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Invitation email is required")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),
  body("role")
    .optional()
    .isIn(ASSIGNABLE_ORG_ROLES)
    .withMessage(`Role must be one of: ${ASSIGNABLE_ORG_ROLES.join(", ")}`),
  handleValidationErrors,
];

export const validateInvitationIdParam = [
  param("id").isMongoId().withMessage("Invalid organization ID"),
  param("invitationId").isMongoId().withMessage("Invalid invitation ID"),
  handleValidationErrors,
];

export const validateAcceptInvitation = [
  param("token")
    .trim()
    .isLength({ min: 32, max: 128 })
    .withMessage("Invalid invitation token format"),
  body("fullName")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("password")
    .optional({ checkFalsy: true })
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage(
      "Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
    ),
  body("confirmPassword")
    .optional({ checkFalsy: true })
    .custom((value, { req }) => !req.body.password || value === req.body.password)
    .withMessage("Passwords do not match"),
  body("acceptTerms")
    .optional()
    .custom((value) => value === true || value === "true")
    .withMessage("You must accept the Terms and Conditions"),
  handleValidationErrors,
];

export const validateProfileUpdate = [
  body("fullName")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("profileImage")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Profile image URL cannot exceed 500 characters"),
  body("jobTitle")
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage("Job title cannot exceed 100 characters"),
  body("bio")
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage("Bio cannot exceed 400 characters"),
  body("role")
    .not()
    .exists()
    .withMessage("Role cannot be modified via personal profile update"),
  body("email")
    .not()
    .exists()
    .withMessage("Email cannot be modified via personal profile update"),
  handleValidationErrors,
];

export const validateCreateArticle = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Article title is required")
    .isLength({ min: 3, max: 200 })
    .withMessage("Article title must be between 3 and 200 characters"),
  body("section")
    .optional()
    .trim()
    .isLength({ max: 60 })
    .withMessage("Section cannot exceed 60 characters"),
  body("newspaperId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid newspaper ID"),
  body("categoryId")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid category ID"),
  body("language")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage("Language must be between 2 and 60 characters"),
  body("summary")
    .optional()
    .trim()
    .isLength({ max: 600 })
    .withMessage("Summary cannot exceed 600 characters"),
  body("content").optional().isString(),
  body("featuredImage").optional().isObject()
    .withMessage("Featured image must be an object"),
  body("featuredImage.url")
    .optional()
    .isString()
    .isLength({ max: 500 })
    .withMessage("Featured image URL cannot exceed 500 characters"),
  body("featuredImage.caption")
    .optional()
    .isString()
    .isLength({ max: 300 })
    .withMessage("Image caption cannot exceed 300 characters"),
  body("featuredImage.altText")
    .optional()
    .isString()
    .isLength({ max: 240 })
    .withMessage("Image alt text cannot exceed 240 characters"),
  body("status")
    .optional()
    .isIn([ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED])
    .withMessage("New articles can only be created as Draft or Submitted"),
  handleValidationErrors,
];

export const validateArticleStatusUpdate = [
  param("articleId").isMongoId().withMessage("Invalid article ID"),
  body("status")
    .isIn(Object.values(ARTICLE_STATUSES))
    .withMessage(`Status must be one of: ${Object.values(ARTICLE_STATUSES).join(", ")}`),
  body("comment").optional().trim().isLength({ max: 2000 }),
  body("reason").optional().trim().isLength({ max: 2000 }),
  body("expectedVersion")
    .optional({ values: "undefined" })
    .isInt({ min: 0 })
    .withMessage("expectedVersion must be a non-negative integer"),
  handleValidationErrors,
];
