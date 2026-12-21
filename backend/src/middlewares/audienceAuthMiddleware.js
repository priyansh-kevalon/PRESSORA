import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import AudienceAccount from "../models/AudienceAccount.js";
import { audienceRoleHasPermission } from "../config/permissions.js";
import {
  AUDIENCE_COOKIE_NAME,
  verifyAudienceToken,
} from "../services/audienceTokenService.js";

export const protectAudience = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[AUDIENCE_COOKIE_NAME] || "";
  if (!token) throw new ApiError(401, "Audience account authentication is required.");
  let decoded;
  try {
    decoded = verifyAudienceToken(token);
  } catch {
    throw new ApiError(401, "Audience account session is invalid or expired.");
  }
  const account = await AudienceAccount.findById(decoded.sub);
  if (
    !account ||
    !account.isActive ||
    (decoded.tv ?? 0) !== account.tokenVersion ||
    decoded.accountType !== account.accountType
  ) {
    throw new ApiError(401, "Audience account session has been revoked.");
  }
  req.audienceAccount = account;
  req.audienceRole = account.accountType;
  return next();
});

export const authorizeAudiencePermission = (permission) => (req, _res, next) => {
  if (!req.audienceRole || !audienceRoleHasPermission(req.audienceRole, permission)) {
    return next(new ApiError(403, "Audience permission denied."));
  }
  return next();
};
