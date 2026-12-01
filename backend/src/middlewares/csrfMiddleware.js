import crypto from "node:crypto";
import ApiError from "../utils/ApiError.js";
import {
  CSRF_COOKIE_NAME,
  getCsrfCookieOptions,
} from "../services/tokenService.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const generateCsrfToken = () => crypto.randomBytes(32).toString("hex");

export const setCsrfCookie = (res, existingToken = null) => {
  const token = existingToken || generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, token, getCsrfCookieOptions());
  return token;
};

/**
 * Double-submit cookie CSRF verification for state-changing requests.
 */
export const verifyCsrf = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get("x-csrf-token");

  if (!cookieToken || !headerToken) {
    return next(new ApiError(403, "CSRF token missing. Please refresh and try again."));
  }

  const cookieBuf = Buffer.from(String(cookieToken), "utf8");
  const headerBuf = Buffer.from(String(headerToken), "utf8");

  if (
    cookieBuf.length !== headerBuf.length ||
    !crypto.timingSafeEqual(cookieBuf, headerBuf)
  ) {
    return next(new ApiError(403, "Invalid CSRF token."));
  }

  return next();
};
