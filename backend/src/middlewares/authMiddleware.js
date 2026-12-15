import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import User from "../models/User.js";
import { AUTH_COOKIE_NAME, verifyAuthJwt } from "../services/tokenService.js";

const extractAuthToken = (req) => {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME] || "";
  if (cookieToken) return cookieToken;

  const authHeader = req.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return "";
};

const resolveAuthenticatedUser = async (token) => {
  const decoded = verifyAuthJwt(token);
  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw new ApiError(401, "Account is inactive or no longer exists.");
  }

  if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw new ApiError(
      401,
      "Session has been invalidated. Please sign in again."
    );
  }

  return user;
};

/**
 * Authenticates requests via HttpOnly JWT cookie (or Bearer header fallback)
 * and verifies user existence, active state, and tokenVersion.
 */
export const protect = asyncHandler(async (req, _res, next) => {
  const token = extractAuthToken(req);

  if (!token) {
    throw new ApiError(401, "Authentication required. Please sign in.");
  }

  try {
    req.user = await resolveAuthenticatedUser(token);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === "TokenExpiredError") {
      throw new ApiError(401, "Session expired. Please sign in again.");
    }
    throw new ApiError(401, "Invalid authentication session.");
  }

  next();
});

/**
 * Non-failing optional authentication middleware for endpoints supporting
 * either authenticated sessions or signed URL access tokens.
 */
export const attachOptionalUser = asyncHandler(async (req, _res, next) => {
  const token = extractAuthToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    req.user = await resolveAuthenticatedUser(token);
  } catch {
    req.user = null;
  }

  return next();
});
