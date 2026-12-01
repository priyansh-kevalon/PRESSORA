import ApiError from "../utils/ApiError.js";

/**
 * Enforces role-based access control on authenticated routes.
 */
export const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, "Authentication required."));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(
        403,
        `Access denied. Required role: ${allowedRoles.join(" or ")}.`
      )
    );
  }

  return next();
};
