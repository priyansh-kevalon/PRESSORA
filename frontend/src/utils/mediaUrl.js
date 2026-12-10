import env from "../config/env.js";

const BACKEND_MEDIA_PATH_PREFIX = "/api/media/";
const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/[a-z0-9.+-]+(?:;[a-z0-9=+-]+)*(?:;base64)?,/i;
const SAFE_BLOB_REGEX = /^blob:/i;
const SAFE_HTTP_REGEX = /^https?:\/\//i;
const UNSAFE_SCHEME_REGEX =
  /^(javascript|vbscript|file|ftp|data|mailto|tel):/i;

const trimTrailingSlashes = (value = "") =>
  String(value || "").trim().replace(/\/+$/, "");

const normalizeMediaPath = (value = "") => {
  const collapsed = String(value || "")
    .trim()
    .replace(/\/{2,}/g, "/");
  return collapsed.startsWith("/") ? collapsed : `/${collapsed}`;
};

const PROTOCOL_RELATIVE_REGEX = /^\/\/[^/]/;

/**
 * Checks whether a value is a backend-served /api/media/ path.
 */
export const isBackendMediaPath = (rawUrl = "") => {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || PROTOCOL_RELATIVE_REGEX.test(trimmed) || SAFE_HTTP_REGEX.test(trimmed)) {
    return false;
  }
  return normalizeMediaPath(trimmed).startsWith(BACKEND_MEDIA_PATH_PREFIX);
};

/**
 * Resolves relative /api/media/... paths against configured backendOrigin
 * while keeping absolute HTTP(S), image data:, and blob: URLs unchanged.
 * Empty, null, invalid, or arbitrary non-media paths safely resolve to "".
 */
export const resolveMediaUrl = (rawUrl = "", options = {}) => {
  if (typeof rawUrl !== "string") return "";

  const trimmed = rawUrl.trim();
  if (!trimmed || PROTOCOL_RELATIVE_REGEX.test(trimmed)) return "";

  if (SAFE_DATA_IMAGE_REGEX.test(trimmed) || SAFE_BLOB_REGEX.test(trimmed)) {
    return trimmed;
  }

  if (UNSAFE_SCHEME_REGEX.test(trimmed)) {
    return "";
  }

  if (SAFE_HTTP_REGEX.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return "";
      }
      return trimmed;
    } catch {
      return "";
    }
  }

  if (!isBackendMediaPath(trimmed)) {
    return "";
  }

  const normalizedPath = normalizeMediaPath(trimmed);
  const rawOrigin =
    options && "backendOrigin" in options
      ? options.backendOrigin
      : env.backendOrigin;
  const origin = trimTrailingSlashes(rawOrigin);

  return origin ? `${origin}${normalizedPath}` : normalizedPath;
};

export default resolveMediaUrl;
