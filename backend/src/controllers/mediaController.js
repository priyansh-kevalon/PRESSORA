import fs from "node:fs";
import path from "node:path";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  MEDIA_UPLOAD_DIR,
  persistValidatedImage,
} from "../middlewares/uploadMiddleware.js";

const SAFE_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/i;

/**
 * POST /api/media/upload
 * Stores a verified PNG/JPEG/WEBP image and returns its safe API path.
 */
export const uploadImage = asyncHandler(async (req, res) => {
  const saved = await persistValidatedImage(req.file);

  res
    .status(201)
    .json(new ApiResponse(201, { file: saved }, "Image uploaded successfully."));
});

/**
 * GET /api/media/files/:filename
 * Streams validated uploaded media files safely with nosniff header.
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
