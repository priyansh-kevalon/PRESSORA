import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import ApiError from "../utils/ApiError.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MEDIA_UPLOAD_DIR = path.resolve(__dirname, "../../uploads");
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const SAFE_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/i;

const ALLOWED_MIME_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          "Unsupported image format. Only PNG, JPG/JPEG, and WEBP files are allowed."
        )
      );
    }
    return cb(null, true);
  },
});

const hasValidImageSignature = (buffer, mimeType) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;

  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
};

export const uploadSingleImageMiddleware = upload.single("image");

export const validateImageFile = (file) => {
  if (!file) {
    throw new ApiError(400, "No image file provided. Please upload a PNG, JPEG, or WEBP image.");
  }

  const ext = ALLOWED_MIME_TYPES.get(file.mimetype);
  if (!ext) {
    throw new ApiError(
      400,
      "Unsupported image format. Only PNG, JPG/JPEG, and WEBP files are allowed."
    );
  }

  if (
    !Buffer.isBuffer(file.buffer) ||
    file.buffer.length === 0 ||
    file.buffer.length > MAX_UPLOAD_BYTES ||
    file.size > MAX_UPLOAD_BYTES
  ) {
    throw new ApiError(400, "Uploaded file exceeds maximum allowed size (2MB).");
  }

  if (!hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new ApiError(
      400,
      "Invalid image file contents. File signature does not match PNG, JPEG, or WEBP."
    );
  }

  return {
    ext,
    mimeType: file.mimetype,
    size: file.size || file.buffer.length,
    buffer: file.buffer,
  };
};

export const persistValidatedImage = async (file) => {
  const validated = validateImageFile(file);

  await fs.mkdir(MEDIA_UPLOAD_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}.${validated.ext}`;
  const destination = path.join(MEDIA_UPLOAD_DIR, filename);
  await fs.writeFile(destination, validated.buffer);

  return {
    filename,
    mimeType: validated.mimeType,
    size: validated.size,
    url: `/api/media/files/${filename}`,
    storageProvider: "local",
    storageKey: "",
  };
};
