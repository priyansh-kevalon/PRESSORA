import rateLimit from "express-rate-limit";
import env from "../config/env.js";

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

/**
 * Per-user rate limiter for AI generation endpoints.
 */
export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => env.ai.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || "anonymous-ai",
  handler: createLimiterHandler(
    "AI newsroom rate limit reached. Please wait a few minutes before running another AI request."
  ),
});

/**
 * Per-user rate limiter for manual RSS/URL fetch & import operations.
 */
export const newsIngestionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => env.rss.importRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || "anonymous-ingestion",
  handler: createLimiterHandler(
    "News source fetch/import rate limit reached. Please wait a few minutes before trying again."
  ),
});

/**
 * Per-user rate limiter for fact-checking and evidence fetch actions.
 */
export const verificationRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => env.verification.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || "anonymous-verification",
  handler: createLimiterHandler(
    "Verification rate limit reached. Please wait a few minutes before running another verification check."
  ),
});

/**
 * Public contact form rate limiter (IP-based).
 */
export const contactRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number.parseInt(process.env.CONTACT_RATE_LIMIT_MAX || "10", 10),
  standardHeaders: true,
  legacyHeaders: false,
  handler: createLimiterHandler(
    "Too many contact requests from this IP. Please try again later."
  ),
});
