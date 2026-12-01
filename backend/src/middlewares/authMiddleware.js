import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import User from "../models/User.js";
import { AUTH_COOKIE_NAME, verifyAuthJwt } from "../services/tokenService.js";

/**
 * Authenticates requests via HttpOnly JWT cookie (or Bearer header fallback)
 * and verifies user existence, active state, and tokenVersion.
 */
export const protect = asyncHandler(async (req, _res, next) => {
  let token = req.cookies?.[AUTH_COOKIE_NAME] || "";

  if (!token) {
    const authHeader = req.get("authorization") || "";
    if (authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) {
    throw new ApiError(401, "Authentication required. Please sign in.");
  }

  let decoded;
  try {
    decoded = verifyAuthJwt(token);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw new ApiError(401, "Session expired. Please sign in again.");
    }
    throw new ApiError(401, "Invalid authentication session.");
  }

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

  req.user = user;
  next();
});
