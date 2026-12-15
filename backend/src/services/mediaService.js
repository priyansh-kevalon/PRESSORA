import mongoose from "mongoose";
import MediaAsset from "../models/MediaAsset.js";
import ApiError from "../utils/ApiError.js";
import { buildSafeRegexFilter } from "../utils/regexHelper.js";
import { signMediaUrlIfManaged } from "../utils/mediaAccessUrl.js";

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const listMediaAssets = async (organizationId, query = {}) => {
  const {
    page = 1,
    limit = 24,
    search = "",
    mimeType = "",
    sortOrder = "desc",
  } = query;

  const filter = { organization: organizationId };

  if (mimeType) {
    if (mimeType === "image") {
      filter.mimeType = { $in: [...ALLOWED_MIME_TYPES] };
    } else {
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        throw new ApiError(400, "Invalid media type filter.");
      }
      filter.mimeType = mimeType;
    }
  }

  const safeSearchRegex = buildSafeRegexFilter(search, 120);

  if (safeSearchRegex) {
    filter.$or = [
      { originalName: safeSearchRegex },
      { title: safeSearchRegex },
      { altText: safeSearchRegex },
      { caption: safeSearchRegex },
    ];
  }

  const parsedPage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const parsedLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 24, 1),
    100
  );
  const sortDir = sortOrder === "asc" ? 1 : -1;

  const [assets, total] = await Promise.all([
    MediaAsset.find(filter)
      .populate("uploadedBy", "fullName email")
      .sort({ createdAt: sortDir, _id: sortDir })
      .skip((parsedPage - 1) * parsedLimit)
      .limit(parsedLimit),
    MediaAsset.countDocuments(filter),
  ]);

  const signedAssets = assets.map((asset) => {
    const plain = asset.toJSON ? asset.toJSON() : { ...asset };
    return {
      ...plain,
      url: signMediaUrlIfManaged(plain.url, organizationId),
    };
  });

  return {
    assets: signedAssets,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      pages: Math.max(1, Math.ceil(total / parsedLimit)),
    },
  };
};

export const deleteMediaAsset = async (organizationId, assetId) => {
  if (!mongoose.isValidObjectId(assetId)) {
    throw new ApiError(400, "Invalid media asset ID.");
  }

  const asset = await MediaAsset.findOneAndDelete({
    _id: assetId,
    organization: organizationId,
  });

  if (!asset) {
    throw new ApiError(404, "Media asset not found in this organization.");
  }

  return asset;
};
