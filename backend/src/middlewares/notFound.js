import ApiError from "../utils/ApiError.js";

/**
 * Catch-all middleware for unmatched API routes.
 */
const notFound = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export default notFound;
