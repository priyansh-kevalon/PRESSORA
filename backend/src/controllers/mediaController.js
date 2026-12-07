import fs from "node:fs";
import path from "node:path";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import MediaAsset from "../models/MediaAsset.js";
import { listMediaAssets } from "../services/mediaService.js";
import {
  MEDIA_UPLOAD_DIR,
  persistValidatedImage,
} from "../middlewares/uploadMiddleware.js";

const SAFE_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/i;

/**
 * POST /api/media/upload
 * Uploads image and stores its metadata in MongoDB.
 */
export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, "Please select an image to upload.");
  }

  const saved = await persistValidatedImage(req.file);

  try {
    const asset = await MediaAsset.create({
      organization: req.organization._id,
      filename: saved.filename,
      originalName: req.file.originalname,
      mimeType: saved.mimeType,
      size: saved.size,
      url: saved.url,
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
    // Remove the uploaded file if database saving fails.
    if (SAFE_FILENAME_REGEX.test(saved.filename || "")) {
      try {
        await fs.promises.unlink(
          path.join(MEDIA_UPLOAD_DIR, saved.filename)
        );
      } catch {
        // Preserve the original database error.
      }
    }

    throw error;
  }
});

/**
 * GET /api/media/files/:filename
 * Serves uploaded images safely.
 */
export const serveUploadedImage = asyncHandler(async (req, res) => {
  const { filename } = req.params;

  if (!SAFE_FILENAME_REGEX.test(filename || "")) {
    throw new ApiError(400, "Invalid media filename.");
  }

  const filePath = path.join(MEDIA_UPLOAD_DIR, filename);

  if (!fs.existsSync(filePath)) {
    throw new ApiError(404, "Media file not found.");
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=86400");

  res.sendFile(filePath);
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
