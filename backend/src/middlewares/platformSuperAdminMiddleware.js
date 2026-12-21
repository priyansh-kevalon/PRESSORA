import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import PlatformSuperAdmin from "../models/PlatformSuperAdmin.js";

export const requirePlatformSuperAdmin = asyncHandler(
  async (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required.");
    }

    const platformAdmin = await PlatformSuperAdmin.findOne({
      user: req.user._id,
      isActive: true,
    });

    if (!platformAdmin) {
      throw new ApiError(403, "Platform Super Admin access is required.");
    }

    req.platformAdmin = platformAdmin;
    return next();
  }
);
