import { body, param, validationResult } from "express-validator";
import ApiError from "../utils/ApiError.js";
import { USER_ROLES } from "../models/User.js";

const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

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
    .matches(STRONG_PASSWORD_REGEX)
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
    .matches(STRONG_PASSWORD_REGEX)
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

export const validateTokenParam = [
  param("token")
    .trim()
    .isLength({ min: 32, max: 128 })
    .withMessage("Invalid verification token format"),
  handleValidationErrors,
];

export const validateRoleUpdate = [
  param("id").isMongoId().withMessage("Invalid user ID"),
  body("role")
    .isIn(Object.values(USER_ROLES))
    .withMessage(`Role must be one of: ${Object.values(USER_ROLES).join(", ")}`),
  handleValidationErrors,
];
