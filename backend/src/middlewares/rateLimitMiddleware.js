import rateLimit from "express-rate-limit";

const createLimiterHandler = (message) => (_req, res) => {
  res.status(429).json({
    success: false,
    statusCode: 429,
    message,
  });
};

/**
 * Strict login rate limiter: counts failed login attempts per IP window.
 */
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number.parseInt(process.env.LOGIN_RATE_LIMIT_MAX || "5", 10),
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: createLimiterHandler(
    "Too many failed login attempts. Please wait 15 minutes before trying again."
  ),
});

/**
 * General rate limiter for sensitive auth endpoints (register, forgot-password, verification).
 */
export const authActionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number.parseInt(process.env.AUTH_ACTION_RATE_LIMIT_MAX || "20", 10),
  standardHeaders: true,
  legacyHeaders: false,
  handler: createLimiterHandler(
    "Too many authentication requests from this IP. Please try again later."
  ),
});
