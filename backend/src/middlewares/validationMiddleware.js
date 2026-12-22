import { body, param, validationResult } from "express-validator";
import ApiError from "../utils/ApiError.js";
import { ASSIGNABLE_ORG_ROLES } from "../config/roles.js";
import { hasRequiredPasswordComplexity } from "../services/passwordService.js";

export const handleValidationErrors = (req, _res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const errors = result.array().map((err) => ({
    field: err.path,
    message: err.msg,
  }));

  return next(new ApiError(400, errors[0]?.message || "Validation failed", errors));
};

export const validateRegister = [
  body("fullName")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email address is required")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),
  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .custom((value) => hasRequiredPasswordComplexity(value, { minLength: 8 }))
    .withMessage(
      "Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
    ),
  body("confirmPassword")
    .notEmpty()
    .withMessage("Password confirmation is required")
    .custom((value, { req }) => value === req.body.password)
    .withMessage("Passwords do not match"),
  body("acceptTerms")
    .custom((value) => value === true || value === "true")
    .withMessage("You must accept the Terms and Conditions"),
  body("role")
    .not()
    .exists()
    .withMessage("Role assignment is not allowed during public registration"),
  handleValidationErrors,
];

export const validateLogin = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email address is required")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),
  body("password").notEmpty().withMessage("Password is required"),
  body("rememberMe").optional().isBoolean().toBoolean(),
  handleValidationErrors,
];

export const validateEmailOnly = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email address is required")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),
  handleValidationErrors,
];

export const validateResetPassword = [
  param("token")
    .trim()
    .isLength({ min: 32, max: 128 })
    .withMessage("Invalid reset token format"),
  body("password")
    .notEmpty()
    .withMessage("New password is required")
    .custom((value) => hasRequiredPasswordComplexity(value, { minLength: 8 }))
    .withMessage(
      "Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
    ),
  body("confirmPassword")
    .notEmpty()
    .withMessage("Password confirmation is required")
    .custom((value, { req }) => value === req.body.password)
    .withMessage("Passwords do not match"),
  handleValidationErrors,
];

export const validateChangePassword = [
  body("currentPassword")
    .isString()
    .withMessage("Current password is required")
    .notEmpty()
    .withMessage("Current password is required"),
  body("newPassword")
    .isString()
    .withMessage("New password is required")
    .notEmpty()
    .withMessage("New password is required")
    .custom((value) => hasRequiredPasswordComplexity(value, { minLength: 8 }))
    .withMessage(
      "Password must be at least 8 characters and include uppercase, lowercase, number, and special character"
    )
    .custom((value, { req }) => value !== req.body.currentPassword)
    .withMessage("New password must be different from your current password."),
  body("confirmPassword")
    .isString()
    .withMessage("Password confirmation is required")
    .notEmpty()
    .withMessage("Password confirmation is required")
    .custom((value, { req }) => value === req.body.newPassword)
    .withMessage("Password confirmation does not match."),
  handleValidationErrors,
];

export const validateTokenParam = [
  param("token")
    .trim()
    .isLength({ min: 32, max: 128 })
    .withMessage("Invalid verification token format"),
  handleValidationErrors,
];

export const validateRoleUpdate = [
  param("userId").isMongoId().withMessage("Invalid user ID"),
  body("role")
    .isIn(ASSIGNABLE_ORG_ROLES)
    .withMessage(`Role must be one of: ${ASSIGNABLE_ORG_ROLES.join(", ")}`),
  handleValidationErrors,
];

export const validateContactEnquiry = [
  body("enquiryType")
    .isIn(["general", "business"])
    .withMessage("Enquiry type must be general or business"),
  body("fullName")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email address is required")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),
  body("organization")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 160 })
    .withMessage("Organization name cannot exceed 160 characters"),
  body("subject")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 160 })
    .withMessage("Subject cannot exceed 160 characters"),
  body("teamSize")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 60 })
    .withMessage("Team size cannot exceed 60 characters"),
  body("languagesCount")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 60 })
    .withMessage("Languages count cannot exceed 60 characters"),
  body("message")
    .trim()
    .notEmpty()
    .withMessage("Message is required")
    .isLength({ min: 15, max: 5000 })
    .withMessage("Message must be between 15 and 5000 characters"),
  body().custom((_, { req }) => {
    if (req.body.enquiryType === "business" && !String(req.body.organization || "").trim()) {
      throw new Error("Organization name is required for business enquiries");
    }
    if (req.body.enquiryType === "general" && !String(req.body.subject || "").trim()) {
      throw new Error("Subject is required for general enquiries");
    }
    return true;
  }),
  handleValidationErrors,
];
