import env from "../config/env.js";
import ApiError from "../utils/ApiError.js";

/**
 * Normalizes known framework/database errors into ApiError instances.
 */
const normalizeError = (err) => {
  if (err instanceof ApiError) {
    return err;
  }

  if (err.name === "CastError") {
    return new ApiError(400, `Invalid ${err.path}: ${err.value}`);
  }

  if (err.name === "ValidationError") {
    const details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return new ApiError(400, "Validation failed", details);
  }

  if (err.code === 11000) {
    const duplicateFields = Object.keys(err.keyValue || {});
    return new ApiError(
      409,
      `Duplicate value for field(s): ${duplicateFields.join(", ")}`
    );
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return new ApiError(400, "Malformed JSON payload");
  }

  if (err.name === "MulterError") {
    if (err.code === "LIMIT_FILE_SIZE") {
      return new ApiError(400, "Uploaded file exceeds maximum allowed size (2MB).");
    }
    return new ApiError(400, err.message || "Invalid file upload request.");
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode === 500 && env.isProduction
      ? "Internal server error"
      : err.message || "Internal server error";

  return new ApiError(statusCode, message, [], false);
};

/**
 * Centralized Express error-handling middleware.
 */
const errorHandler = (err, _req, res, _next) => {
  const normalized = normalizeError(err);

  if (normalized.statusCode >= 500) {
    console.error("[ERROR]", err);
  }

  const payload = {
    success: false,
    statusCode: normalized.statusCode,
    message: normalized.message,
    ...(normalized.errors.length > 0 && { errors: normalized.errors }),
    ...(env.isDevelopment && { stack: err.stack }),
  };

  res.status(normalized.statusCode).json(payload);
};

export default errorHandler;
