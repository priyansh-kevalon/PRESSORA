import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import MediaAsset from "../models/MediaAsset.js";
import { listMediaAssets } from "../services/mediaService.js";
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

    return res
      .status(201)
      .json(
        new ApiResponse(
          201,
          { file: saved, asset },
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

  if (mongoose.connection.readyState === 1) {
    const asset = await MediaAsset.findOne({ filename })
      .select("url storageProvider")
      .lean();

    if (asset?.storageProvider === "cloudinary") {
      if (!isTrustedCloudinaryUrl(asset.url)) {
        throw new ApiError(404, "Media file not found.");
      }

      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      return res.redirect(302, asset.url);
    }
  }

  const filePath = path.resolve(MEDIA_UPLOAD_DIR, filename);

  if (
    !filePath.startsWith(`${MEDIA_UPLOAD_DIR}${path.sep}`) ||
    !fs.existsSync(filePath)
  ) {
    throw new ApiError(404, "Media file not found.");
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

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
