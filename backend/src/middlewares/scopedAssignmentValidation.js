import { body, param, query } from "express-validator";
import { handleValidationErrors } from "./validationMiddleware.js";
import { ASSIGNABLE_ORG_ROLES } from "../config/roles.js";
import { SCOPE_TYPE_VALUES } from "../config/scopeTypes.js";
import { SCOPED_ASSIGNMENT_STATUSES } from "../models/ScopedAssignment.js";

export const validateScopedAssignmentIdParam = [
  param("organizationId").isMongoId().withMessage("Invalid organization ID"),
  param("assignmentId").isMongoId().withMessage("Invalid scoped assignment ID"),
  handleValidationErrors,
];

export const validateCreateScopedAssignment = [
  param("organizationId").isMongoId().withMessage("Invalid organization ID"),
  body("membershipId").isMongoId().withMessage("Invalid membership ID"),
  body("role")
    .isIn(ASSIGNABLE_ORG_ROLES)
    .withMessage(`Role must be one of: ${ASSIGNABLE_ORG_ROLES.join(", ")}`),
  body("scopeType")
    .isIn(SCOPE_TYPE_VALUES)
    .withMessage(`Scope type must be one of: ${SCOPE_TYPE_VALUES.join(", ")}`),
  body("scopeRef")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid scope reference"),
  body("scopeKey")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 120 })
    .withMessage("Scope key cannot exceed 120 characters"),
  body("notes")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage("Notes cannot exceed 500 characters"),
  handleValidationErrors,
];

export const validateUpdateScopedAssignment = [
  param("organizationId").isMongoId().withMessage("Invalid organization ID"),
  param("assignmentId").isMongoId().withMessage("Invalid scoped assignment ID"),
  body("role")
    .optional()
    .isIn(ASSIGNABLE_ORG_ROLES)
    .withMessage(`Role must be one of: ${ASSIGNABLE_ORG_ROLES.join(", ")}`),
  body("scopeType")
    .optional()
    .isIn(SCOPE_TYPE_VALUES)
    .withMessage(`Scope type must be one of: ${SCOPE_TYPE_VALUES.join(", ")}`),
  body("scopeRef")
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid scope reference"),
  body("scopeKey")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 120 })
    .withMessage("Scope key cannot exceed 120 characters"),
  body("notes")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage("Notes cannot exceed 500 characters"),
  handleValidationErrors,
];

export const validateListScopedAssignments = [
  param("organizationId").isMongoId().withMessage("Invalid organization ID"),
  query("membershipId")
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid membership ID"),
  query("userId")
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage("Invalid user ID"),
  query("scopeType")
    .optional({ checkFalsy: true })
    .isIn(SCOPE_TYPE_VALUES)
    .withMessage("Invalid scope type"),
  query("status")
    .optional({ checkFalsy: true })
    .isIn(Object.values(SCOPED_ASSIGNMENT_STATUSES))
    .withMessage("Invalid assignment status"),
  handleValidationErrors,
];
