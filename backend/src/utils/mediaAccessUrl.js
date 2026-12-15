import crypto from "node:crypto";
import env from "../config/env.js";
import { SAFE_FILENAME_REGEX } from "../middlewares/uploadMiddleware.js";

export const MEDIA_FILES_PREFIX = "/api/media/files/";
export const MIN_MEDIA_TTL_SECONDS = 60;
export const MAX_MEDIA_TTL_SECONDS = 86400;
export const DEFAULT_MEDIA_TTL_SECONDS = 1800;

const MEDIA_HMAC_DOMAIN_CONTEXT = "pressora-media-file-access-v1";
const OBJECT_ID_REGEX = /^[0-9a-f]{24}$/i;
const HEX_SHA256_REGEX = /^[0-9a-f]{64}$/i;

const clampMediaTtlSeconds = (ttlSeconds) => {
  const configuredDefault =
    Number.parseInt(env.media?.signedUrlTtlSeconds, 10) ||
    DEFAULT_MEDIA_TTL_SECONDS;
  const candidate =
    ttlSeconds !== undefined && ttlSeconds !== null
      ? Number.parseInt(String(ttlSeconds), 10)
      : configuredDefault;
  if (!Number.isFinite(candidate)) {
    return configuredDefault;
  }
  return Math.min(
    Math.max(candidate, MIN_MEDIA_TTL_SECONDS),
    MAX_MEDIA_TTL_SECONDS
  );
};

const deriveMediaSigningKey = (secretOverride = "") => {
  const baseSecret = String(secretOverride || env.jwt?.secret || "");
  if (!baseSecret) {
    throw new Error("Media URL signing secret is not configured.");
  }
  return crypto
    .createHmac("sha256", baseSecret)
    .update(MEDIA_HMAC_DOMAIN_CONTEXT)
    .digest();
};

const buildCanonicalMediaPayload = ({ filename, organizationId, exp }) =>
  `${String(filename).toLowerCase()}:${String(organizationId).toLowerCase()}:${exp}`;

/**
 * Extracts a safe /api/media/files/:filename filename when present in a URL/path.
 */
export const extractManagedMediaFilename = (rawUrl = "") => {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return "";
    }
  } else {
    const queryIdx = trimmed.indexOf("?");
    const hashIdx = trimmed.indexOf("#");
    const cutIdx =
      queryIdx === -1
        ? hashIdx
        : hashIdx === -1
          ? queryIdx
          : Math.min(queryIdx, hashIdx);
    pathname = cutIdx === -1 ? trimmed : trimmed.slice(0, cutIdx);
  }

  if (!pathname.startsWith(MEDIA_FILES_PREFIX)) {
    return "";
  }

  const filename = pathname.slice(MEDIA_FILES_PREFIX.length);
  return SAFE_FILENAME_REGEX.test(filename) ? filename : "";
};

/**
 * Computes an HMAC-SHA256 signature for a managed media file request.
 */
export const createMediaSignature = ({
  filename,
  organizationId,
  exp,
  secret = "",
}) => {
  const normalizedFilename = String(filename || "").trim();
  const normalizedOrgId = String(organizationId || "").trim();
  const parsedExp = Number(exp);

  if (!SAFE_FILENAME_REGEX.test(normalizedFilename)) {
    throw new Error("Invalid media filename for URL signing.");
  }
  if (!OBJECT_ID_REGEX.test(normalizedOrgId)) {
    throw new Error("Invalid organization ID for media URL signing.");
  }
  if (!Number.isInteger(parsedExp) || parsedExp <= 0) {
    throw new Error("Invalid expiry timestamp for media URL signing.");
  }

  const key = deriveMediaSigningKey(secret);
  const payload = buildCanonicalMediaPayload({
    filename: normalizedFilename,
    organizationId: normalizedOrgId,
    exp: parsedExp,
  });

  return crypto.createHmac("sha256", key).update(payload).digest("hex");
};

/**
 * Builds a short-lived signed /api/media/files/:filename URL.
 */
export const signMediaFileUrl = ({
  filename,
  organizationId,
  ttlSeconds,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = "",
}) => {
  const normalizedFilename = String(filename || "").trim();
  const normalizedOrgId = String(organizationId || "").trim();
  const ttl = clampMediaTtlSeconds(ttlSeconds);
  const exp = Math.floor(nowSeconds) + ttl;
  const sig = createMediaSignature({
    filename: normalizedFilename,
    organizationId: normalizedOrgId,
    exp,
    secret,
  });

  const params = new URLSearchParams({
    org: normalizedOrgId,
    exp: String(exp),
    sig,
  });

  return `${MEDIA_FILES_PREFIX}${normalizedFilename}?${params.toString()}`;
};

/**
 * Signs /api/media/files/:filename URLs while leaving external/Cloudinary URLs untouched.
 */
export const signMediaUrlIfManaged = (rawUrl = "", organizationId, options = {}) => {
  const filename = extractManagedMediaFilename(rawUrl);
  if (!filename || !organizationId) {
    return rawUrl;
  }

  return signMediaFileUrl({
    filename,
    organizationId: String(organizationId),
    ttlSeconds: options.ttlSeconds,
    nowSeconds: options.nowSeconds,
    secret: options.secret,
  });
};

/**
 * Returns a non-mutating copy of layout elements with managed image URLs signed.
 */
export const signElementsImageUrls = (
  elements = [],
  organizationId,
  options = {}
) => {
  if (!Array.isArray(elements) || !organizationId) {
    return elements;
  }

  return elements.map((element) => {
    if (
      !element ||
      typeof element !== "object" ||
      !element.image ||
      typeof element.image !== "object" ||
      !element.image.url
    ) {
      return element;
    }

    return {
      ...element,
      image: {
        ...element.image,
        url: signMediaUrlIfManaged(element.image.url, organizationId, options),
      },
    };
  });
};

/**
 * Verifies signed media URL parameters using constant-time comparison.
 */
export const verifyMediaFileSignature = ({
  filename,
  org,
  exp,
  sig,
  nowSeconds = Math.floor(Date.now() / 1000),
  secret = "",
}) => {
  const normalizedFilename = String(filename || "").trim();
  const normalizedOrgId = String(org || "").trim();
  const rawExp = String(exp ?? "").trim();
  const normalizedSig = String(sig || "").trim().toLowerCase();

  if (!SAFE_FILENAME_REGEX.test(normalizedFilename)) {
    return { valid: false, reason: "invalid_filename" };
  }
  if (!OBJECT_ID_REGEX.test(normalizedOrgId)) {
    return { valid: false, reason: "invalid_organization" };
  }
  if (!/^\d+$/.test(rawExp)) {
    return { valid: false, reason: "invalid_expiry" };
  }

  const parsedExp = Number.parseInt(rawExp, 10);
  if (!Number.isSafeInteger(parsedExp) || parsedExp <= 0) {
    return { valid: false, reason: "invalid_expiry" };
  }

  const currentSeconds = Math.floor(nowSeconds);
  if (parsedExp <= currentSeconds) {
    return { valid: false, reason: "expired" };
  }

  if (!HEX_SHA256_REGEX.test(normalizedSig)) {
    return { valid: false, reason: "invalid_signature" };
  }

  const expectedHex = createMediaSignature({
    filename: normalizedFilename,
    organizationId: normalizedOrgId,
    exp: parsedExp,
    secret,
  });

  const expectedBuffer = Buffer.from(expectedHex, "hex");
  const providedBuffer = Buffer.from(normalizedSig, "hex");

  if (
    expectedBuffer.length !== providedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    return { valid: false, reason: "invalid_signature" };
  }

  return {
    valid: true,
    filename: normalizedFilename,
    organizationId: normalizedOrgId.toLowerCase(),
    exp: parsedExp,
    remainingSeconds: parsedExp - currentSeconds,
  };
};

/**
 * Strips org/exp/sig signature query params so database records keep canonical /api/media/files/:filename URLs.
 */
export const stripMediaFileSignature = (rawUrl = "") => {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  const filename = extractManagedMediaFilename(trimmed);
  if (!filename) {
    return trimmed;
  }

  const isAbsolute = /^https?:\/\//i.test(trimmed);
  try {
    const parsed = isAbsolute
      ? new URL(trimmed)
      : new URL(trimmed, "http://pressora.local");
    parsed.searchParams.delete("org");
    parsed.searchParams.delete("exp");
    parsed.searchParams.delete("sig");

    const remainingQuery = parsed.searchParams.toString();
    const canonicalPath = `${MEDIA_FILES_PREFIX}${filename}`;
    return remainingQuery ? `${canonicalPath}?${remainingQuery}` : canonicalPath;
  } catch {
    return `${MEDIA_FILES_PREFIX}${filename}`;
  }
};
