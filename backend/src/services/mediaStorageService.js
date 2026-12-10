import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import env from "../config/env.js";
import ApiError from "../utils/ApiError.js";
import {
  MEDIA_UPLOAD_DIR,
  SAFE_FILENAME_REGEX,
  validateImageFile,
} from "../middlewares/uploadMiddleware.js";

const TRUSTED_CLOUDINARY_HOST_REGEX = /^res(?:-[0-9]+)?\.cloudinary\.com$/i;
const CLOUDINARY_IMAGE_PATH_REGEX = /^\/([a-zA-Z0-9_-]+)\/image\/upload\//;

let testCloudinaryClient = null;

/**
 * Injects a mock Cloudinary client in non-production automated tests.
 */
export const setCloudinaryClientForTesting = (client = null) => {
  if (env.isProduction) {
    throw new Error("Cloudinary test mocks cannot be used in production mode.");
  }
  testCloudinaryClient = client;
};

/**
 * Validates that a URL is an HTTPS Cloudinary image delivery URL.
 */
export const isTrustedCloudinaryUrl = (
  rawUrl = "",
  { expectedCloudName = "" } = {}
) => {
  if (!rawUrl || typeof rawUrl !== "string") {
    return false;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password || parsed.port) return false;

    const host = parsed.hostname.toLowerCase();
    if (!TRUSTED_CLOUDINARY_HOST_REGEX.test(host)) return false;

    const pathMatch = parsed.pathname.match(CLOUDINARY_IMAGE_PATH_REGEX);
    if (!pathMatch) return false;

    if (expectedCloudName && pathMatch[1] !== expectedCloudName) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
};

/**
 * Resolves and strictly validates active media storage configuration.
 * Never silently falls back to local disk in production.
 */
export const resolveMediaStorageConfig = (runtimeEnv = env) => {
  const isProduction = Boolean(runtimeEnv?.isProduction);
  const media = runtimeEnv?.media || {};
  const rawProvider = String(media.provider || "").trim().toLowerCase();
  const provider = rawProvider || (isProduction ? "cloudinary" : "local");

  if (!["local", "cloudinary"].includes(provider)) {
    throw new ApiError(500, "Unsupported media storage provider configuration.");
  }

  if (isProduction && provider !== "cloudinary") {
    throw new ApiError(
      503,
      "Local filesystem media storage is disabled in production. Configure Cloudinary storage."
    );
  }

  if (provider === "cloudinary") {
    const cloudCfg = media.cloudinary || {};
    const cloudName = String(cloudCfg.cloudName || "").trim();
    const apiKey = String(cloudCfg.apiKey || "").trim();
    const apiSecret = String(cloudCfg.apiSecret || "").trim();

    if (!cloudName || !apiKey || !apiSecret) {
      throw new ApiError(
        503,
        "Cloud media storage is not configured. Missing required Cloudinary configuration."
      );
    }

    const folder =
      String(cloudCfg.folder || "pressora")
        .trim()
        .replace(/^\/+|\/+$/g, "")
        .replace(/[^a-zA-Z0-9/_-]/g, "") || "pressora";

    const minTimeoutMs = isProduction ? 2000 : 50;
    const timeoutMs = Math.min(
      Math.max(
        Number.parseInt(media.uploadTimeoutMs || "15000", 10) || 15000,
        minTimeoutMs
      ),
      60000
    );

    return {
      provider: "cloudinary",
      cloudName,
      apiKey,
      apiSecret,
      folder,
      timeoutMs,
    };
  }

  return {
    provider: "local",
    uploadDir: MEDIA_UPLOAD_DIR,
  };
};

const getCloudinaryClient = (config) => {
  if (testCloudinaryClient) {
    return testCloudinaryClient;
  }

  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });
  return cloudinary;
};

const uploadBufferToCloudinary = (client, buffer, options, timeoutMs) =>
  new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new ApiError(504, "Cloud media upload timed out. Please try again."));
    }, timeoutMs);

    const finish = (err, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) {
        if (err instanceof ApiError) {
          reject(err);
          return;
        }
        reject(new ApiError(502, "Failed to upload image to cloud media storage."));
        return;
      }
      resolve(result);
    };

    try {
      const uploadStream = client.uploader.upload_stream(options, finish);
      if (!uploadStream || typeof uploadStream.end !== "function") {
        finish(new Error("Invalid Cloudinary upload stream"));
        return;
      }
      uploadStream.on("error", finish);
      uploadStream.end(buffer);
    } catch (err) {
      finish(err);
    }
  });

const buildOrganizationFolder = (baseFolder, organizationId) => {
  const safeOrgId = String(organizationId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "");

  return safeOrgId
    ? `${baseFolder}/organizations/${safeOrgId}/media`
    : `${baseFolder}/media`;
};

/**
 * Validates and uploads a media image using the configured storage adapter.
 */
export const uploadMediaImage = async ({
  file,
  organizationId = null,
  runtimeEnv = env,
}) => {
  const validated = validateImageFile(file);
  const config = resolveMediaStorageConfig(runtimeEnv);

  const uuid = crypto.randomUUID();
  const filename = `${uuid}.${validated.ext}`;

  if (config.provider === "local") {
    await fs.mkdir(config.uploadDir, { recursive: true });
    await fs.writeFile(path.join(config.uploadDir, filename), validated.buffer);

    return {
      filename,
      mimeType: validated.mimeType,
      size: validated.size,
      url: `/api/media/files/${filename}`,
      storageProvider: "local",
      storageKey: "",
    };
  }

  const folder = buildOrganizationFolder(config.folder, organizationId);
  const client = getCloudinaryClient(config);

  const result = await uploadBufferToCloudinary(
    client,
    validated.buffer,
    {
      resource_type: "image",
      folder,
      public_id: uuid,
      format: validated.ext,
      overwrite: false,
      unique_filename: false,
      timeout: config.timeoutMs,
    },
    config.timeoutMs
  );

  const secureUrl = String(result?.secure_url || "").trim();
  const publicId = String(result?.public_id || `${folder}/${uuid}`).trim();

  if (!isTrustedCloudinaryUrl(secureUrl, { expectedCloudName: config.cloudName })) {
    if (publicId) {
      try {
        await client.uploader.destroy(publicId, {
          resource_type: "image",
          invalidate: false,
        });
      } catch {
        // Ignore cleanup failure when returning sanitized error.
      }
    }
    throw new ApiError(502, "Cloud media storage returned an untrusted delivery URL.");
  }

  return {
    filename,
    mimeType: validated.mimeType,
    size:
      Number.isFinite(result?.bytes) && result.bytes > 0
        ? result.bytes
        : validated.size,
    url: secureUrl,
    storageProvider: "cloudinary",
    storageKey: publicId,
  };
};

/**
 * Best-effort rollback cleanup if database persistence fails after storage upload.
 */
export const cleanupStoredMediaImage = async (saved, runtimeEnv = env) => {
  if (!saved) return;

  if (saved.storageProvider === "cloudinary" && saved.storageKey) {
    try {
      const config = resolveMediaStorageConfig(runtimeEnv);
      const client = getCloudinaryClient(config);
      await client.uploader.destroy(saved.storageKey, {
        resource_type: "image",
        invalidate: false,
      });
    } catch {
      // Preserve the primary error during rollback.
    }
    return;
  }

  if (SAFE_FILENAME_REGEX.test(saved.filename || "")) {
    try {
      await fs.unlink(path.join(MEDIA_UPLOAD_DIR, saved.filename));
    } catch {
      // Preserve the primary error during rollback.
    }
  }
};
