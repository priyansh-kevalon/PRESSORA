import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { roleHasPermission } from "../config/permissions.js";
import {
  resolveDefaultOrganizationForUser,
  validateOrganizationAccess,
} from "../services/organizationService.js";

const extractRequestedOrgId = (req) =>
  req.params.organizationId ||
  req.params.id ||
  req.get("x-organization-id") ||
  req.query.organizationId ||
  req.body?.organizationId ||
  "";

/**
 * Strictly validates that the authenticated user belongs to the target organization.
 * Never trusts an organizationId from the frontend without verifying OrganizationMembership.
 */
export const requireOrganization = (options = { allowEmptyFallback: false }) =>
  asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required.");
    }

    const requestedOrgId = String(extractRequestedOrgId(req)).trim();

    if (requestedOrgId) {
      const { organization, membership } = await validateOrganizationAccess(
        req.user._id,
        requestedOrgId
      );
      req.organization = organization;
      req.membership = membership;
      return next();
    }

    const fallback = await resolveDefaultOrganizationForUser(req.user._id);
    if (fallback) {
      req.organization = fallback.organization;
      req.membership = fallback.membership;
      return next();
    }

    if (options.allowEmptyFallback) {
      req.organization = null;
      req.membership = null;
      return next();
    }

    throw new ApiError(
      400,
      "No active organization found. Please create or join an organization first."
    );
  });

/**
 * Enforces organization-scoped role-based permissions.
 */
export const authorizeOrganizationRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.membership) {
    return next(
      new ApiError(403, "Active organization membership is required.")
    );
  }

  if (!allowedRoles.includes(req.membership.role)) {
    return next(
      new ApiError(
        403,
        `Organization permission denied. Required role: ${allowedRoles.join(" or ")}.`
      )
    );
  }

  return next();
};

/**
 * Enforces centralized fine-grained organization permissions on the backend.
 */
export const authorizeOrganizationPermissions =
  (...requiredPermissions) =>
  (req, _res, next) => {
    if (!req.membership) {
      return next(
        new ApiError(403, "Active organization membership is required.")
      );
    }

    const missing = requiredPermissions.filter(
      (perm) => !roleHasPermission(req.membership.role, perm)
    );

    if (missing.length > 0) {
      return next(
        new ApiError(
          403,
          `Permission denied. Missing required capability: ${missing.join(", ")}.`
        )
      );
    }

    return next();
  };
