import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import MediaAsset from "../models/MediaAsset.js";
import { listMediaAssets } from "../services/mediaService.js";
import { validateOrganizationAccess } from "../services/organizationService.js";
import {
  signMediaUrlIfManaged,
  verifyMediaFileSignature,
} from "../utils/mediaAccessUrl.js";
import {
  cleanupStoredMediaImage,
  isTrustedCloudinaryUrl,
  uploadMediaImage,
} from "../services/mediaStorageService.js";
import {
  MEDIA_UPLOAD_DIR,
  SAFE_FILENAME_REGEX,
} from "../middlewares/uploadMiddleware.js";

/**
 * POST /api/media/upload
 * Uploads image and stores its metadata in MongoDB.
 */
export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, "Please select an image to upload.");
  }

  const saved = await uploadMediaImage({
    file: req.file,
    organizationId: req.organization._id,
  });

  try {
    const asset = await MediaAsset.create({
      organization: req.organization._id,
      filename: saved.filename,
      originalName: req.file.originalname,
      mimeType: saved.mimeType,
      size: saved.size,
      url: saved.url,
      storageProvider: saved.storageProvider,
      storageKey: saved.storageKey,
      uploadedBy: req.user._id,
    });

    const signedUrl = signMediaUrlIfManaged(saved.url, req.organization._id);
    const serializedFile = {
      ...saved,
      url: signedUrl,
    };
    const serializedAsset = {
      ...asset.toJSON(),
      url: signedUrl,
    };

    return res
      .status(201)
      .json(
        new ApiResponse(
          201,
          { file: serializedFile, asset: serializedAsset },
          "Image uploaded successfully."
        )
      );
  } catch (error) {
    // Remove the uploaded file/cloud object if database saving fails.
    await cleanupStoredMediaImage(saved);
    throw error;
  }
});

/**
 * GET /api/media/files/:filename
 * Serves uploaded images safely (redirects Cloudinary assets, streams local legacy assets).
 */
export const serveUploadedImage = asyncHandler(async (req, res) => {
  const { filename } = req.params;

  if (!SAFE_FILENAME_REGEX.test(filename || "")) {
    throw new ApiError(400, "Invalid media filename.");
  }

  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Media metadata service is unavailable.");
  }

  const { org, exp, sig } = req.query;
  const hasSignatureParams = [org, exp, sig].some(
    (value) => value !== undefined && String(value).trim() !== ""
  );

  let verifiedSig = null;
  if (hasSignatureParams) {
    verifiedSig = verifyMediaFileSignature({
      filename,
      org,
      exp,
      sig,
    });
    if (!verifiedSig.valid) {
      throw new ApiError(403, "Invalid or expired media access signature.");
    }
  } else if (!req.user) {
    throw new ApiError(
      401,
      "Authentication or a valid signed media URL is required."
    );
  }

  const asset = await MediaAsset.findOne({ filename })
    .select("organization url storageProvider")
    .lean();

  if (!asset) {
    throw new ApiError(404, "Media file not found.");
  }

  let cacheMaxAgeSeconds = 300;

  if (verifiedSig) {
    if (String(asset.organization) !== verifiedSig.organizationId) {
      throw new ApiError(403, "Access denied for this organization media asset.");
    }
    cacheMaxAgeSeconds = Math.max(
      1,
      Math.min(verifiedSig.remainingSeconds, 300)
    );
  } else {
    await validateOrganizationAccess(req.user._id, asset.organization);
  }

  const cacheControlValue = `private, max-age=${cacheMaxAgeSeconds}`;

  if (asset.storageProvider === "cloudinary") {
    if (!isTrustedCloudinaryUrl(asset.url)) {
      throw new ApiError(404, "Media file not found.");
    }

    res.setHeader("Cache-Control", cacheControlValue);
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Vary", "Cookie, Authorization");
    return res.redirect(302, asset.url);
  }

  const filePath = path.resolve(MEDIA_UPLOAD_DIR, filename);

  if (
    !filePath.startsWith(`${MEDIA_UPLOAD_DIR}${path.sep}`) ||
    !fs.existsSync(filePath)
  ) {
    throw new ApiError(404, "Media file not found.");
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", cacheControlValue);
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Vary", "Cookie, Authorization");

  return res.sendFile(filePath);
});


/**
 * GET /api/media
 * Lists media assets belonging to the authenticated organization.
 */
export const getMediaAssets = asyncHandler(async (req, res) => {
  const result = await listMediaAssets(req.organization._id, req.query);

  res
    .status(200)
    .json(
      new ApiResponse(200, result, "Media assets fetched successfully.")
    );
});
