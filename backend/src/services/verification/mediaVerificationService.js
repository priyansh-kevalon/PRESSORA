import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import env from "../../config/env.js";
import { MEDIA_UPLOAD_DIR } from "../../middlewares/uploadMiddleware.js";
import MediaAsset from "../../models/MediaAsset.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import { MEDIA_VERIFICATION_STATUSES } from "../../models/VerificationReport.js";
import ApiError from "../../utils/ApiError.js";
import { fetchSafeExternalBinary } from "../ai/urlFetcher.js";
import { isTrustedCloudinaryUrl } from "../mediaStorageService.js";
import { stripMediaFileSignature } from "../../utils/mediaAccessUrl.js";
import {
  assertVerificationArticleAccess,
  assertVerificationReportAccess,
} from "./verificationAccessHelper.js";

export const MAX_INSPECTED_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const SAFE_LOCAL_MEDIA_PATH_REGEX =
  /^\/api\/media\/files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp))$/i;
const ALLOWED_INSPECTED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
];

const isCloudinaryLikeUrl = (rawUrl = "") => {
  try {
    const host = new URL(String(rawUrl).trim()).hostname.toLowerCase();
    return host.includes("cloudinary");
  } catch {
    return /cloudinary/i.test(String(rawUrl));
  }
};

const fetchTrustedCloudinaryBinary = async (cloudinaryUrl) => {
  const expectedCloudName = String(env.media?.cloudinary?.cloudName || "").trim();
  if (!isTrustedCloudinaryUrl(cloudinaryUrl, { expectedCloudName })) {
    throw new ApiError(400, "Untrusted Cloudinary media URL.");
  }

  const binary = await fetchSafeExternalBinary(cloudinaryUrl, {
    timeoutMs: env.rss.fetchTimeoutMs,
    maxBytes: MAX_INSPECTED_IMAGE_BYTES,
    allowedContentTypes: ALLOWED_INSPECTED_IMAGE_MIME_TYPES,
  });

  if (!isTrustedCloudinaryUrl(binary.finalUrl, { expectedCloudName })) {
    throw new ApiError(400, "Cloudinary media redirected to an untrusted host.");
  }

  return {
    sourceKind: "cloudinary_url",
    resolvedUrl: binary.finalUrl,
    headerMime: normalizeMime(binary.contentType),
    httpStatus: binary.status,
    buffer: binary.buffer,
  };
};

const FORMAT_MIME_MAP = Object.freeze({
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
});

const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce,
  0xcf,
]);

const normalizeMime = (rawMime = "") => {
  const lower = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (lower === "image/jpg") return "image/jpeg";
  return lower;
};

const getExtensionFromLocation = (urlOrPath = "") => {
  try {
    const pathname = /^https?:\/\//i.test(urlOrPath)
      ? new URL(urlOrPath).pathname
      : urlOrPath;
    const ext = path.extname(pathname).toLowerCase().replace(/^\./, "");
    if (ext === "jpeg") return "jpg";
    return ext;
  } catch {
    return "";
  }
};

const parsePngMetadata = (buffer) => {
  if (buffer.length < 24) {
    return { format: "png", width: null, height: null, exifAvailable: false };
  }

  const signature = buffer.subarray(0, 8);
  const expected = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!signature.equals(expected)) {
    return null;
  }

  const width =
    buffer.subarray(12, 16).toString("ascii") === "IHDR"
      ? buffer.readUInt32BE(16)
      : null;
  const height =
    buffer.subarray(12, 16).toString("ascii") === "IHDR"
      ? buffer.readUInt32BE(20)
      : null;

  let exifAvailable = false;
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkType = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    if (chunkType === "eXIf" || chunkType === "tEXt" || chunkType === "iTXt") {
      exifAvailable = true;
      break;
    }
    const nextOffset = offset + 12 + chunkLength;
    if (nextOffset <= offset || nextOffset > buffer.length) break;
    offset = nextOffset;
  }

  return { format: "png", width, height, exifAvailable };
};

const parseJpegMetadata = (buffer) => {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return null;
  }

  let width = null;
  let height = null;
  let exifAvailable = false;
  let offset = 2;

  while (offset + 3 < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }

    const segmentLength = buffer.readUInt16BE(offset + 2);
    if (segmentLength < 2 || offset + 2 + segmentLength > buffer.length) {
      break;
    }

    if (
      marker === 0xe1 &&
      segmentLength >= 8 &&
      buffer.subarray(offset + 4, offset + 10).toString("ascii") === "Exif\0\0"
    ) {
      exifAvailable = true;
    }

    if (JPEG_SOF_MARKERS.has(marker) && offset + 9 <= buffer.length) {
      height = buffer.readUInt16BE(offset + 5);
      width = buffer.readUInt16BE(offset + 7);
    }

    offset += 2 + segmentLength;
  }

  return { format: "jpg", width, height, exifAvailable };
};

const parseWebpMetadata = (buffer) => {
  if (
    buffer.length < 16 ||
    buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
    buffer.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    return null;
  }

  let width = null;
  let height = null;
  let exifAvailable = false;
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const fourCC = buffer.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;

    if (fourCC === "EXIF") {
      exifAvailable = true;
    } else if (fourCC === "VP8X" && dataOffset + 10 <= buffer.length) {
      width =
        1 +
        (buffer[dataOffset + 4] |
          (buffer[dataOffset + 5] << 8) |
          (buffer[dataOffset + 6] << 16));
      height =
        1 +
        (buffer[dataOffset + 7] |
          (buffer[dataOffset + 8] << 8) |
          (buffer[dataOffset + 9] << 16));
    } else if (fourCC === "VP8 " && dataOffset + 10 <= buffer.length) {
      if (
        buffer[dataOffset + 3] === 0x9d &&
        buffer[dataOffset + 4] === 0x01 &&
        buffer[dataOffset + 5] === 0x2a
      ) {
        width = buffer.readUInt16LE(dataOffset + 6) & 0x3fff;
        height = buffer.readUInt16LE(dataOffset + 8) & 0x3fff;
      }
    } else if (fourCC === "VP8L" && dataOffset + 5 <= buffer.length) {
      const bits = buffer.readUInt32LE(dataOffset + 1);
      width = 1 + (bits & 0x3fff);
      height = 1 + ((bits >> 14) & 0x3fff);
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    const nextOffset = dataOffset + paddedSize;
    if (nextOffset <= offset || nextOffset > buffer.length) break;
    offset = nextOffset;
  }

  return { format: "webp", width, height, exifAvailable };
};

/**
 * Parses binary image headers safely for PNG, JPEG, and WEBP without external deps.
 */
export const inspectImageBufferMetadata = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }
  return (
    parsePngMetadata(buffer) ||
    parseJpegMetadata(buffer) ||
    parseWebpMetadata(buffer)
  );
};

const loadLocalUploadedMedia = async (localUrl, organizationId = null) => {
  const canonicalLocalUrl = stripMediaFileSignature(String(localUrl || "").trim());
  const match = canonicalLocalUrl.match(SAFE_LOCAL_MEDIA_PATH_REGEX);
  if (!match) {
    throw new ApiError(400, "Invalid local uploaded media path.");
  }

  const filename = match[1];
  const filePath = path.resolve(MEDIA_UPLOAD_DIR, filename);
  if (!filePath.startsWith(`${MEDIA_UPLOAD_DIR}${path.sep}`)) {
    throw new ApiError(400, "Invalid media file location.");
  }

  try {
    const buffer = await fs.readFile(filePath);
    const ext = path.extname(filename).toLowerCase().replace(/^\./, "");
    return {
      sourceKind: "local_upload",
      resolvedUrl: canonicalLocalUrl,
      headerMime: FORMAT_MIME_MAP[ext] || "",
      httpStatus: null,
      buffer,
    };
  } catch (err) {
    if (err.code === "ENOENT") {
      if (mongoose.connection.readyState === 1) {
        const asset = await MediaAsset.findOne({
          filename,
          ...(organizationId ? { organization: organizationId } : {}),
        })
          .select("url storageProvider")
          .lean();

        if (asset?.storageProvider === "cloudinary") {
          return fetchTrustedCloudinaryBinary(asset.url);
        }
      }
      throw new ApiError(404, "Uploaded featured image file was not found.");
    }
    throw err;
  }
};

/**
 * Inspects article featuredImage / supplied media URL for technical metadata,
 * extension consistency, attribution cues, and mandatory human-review limits.
 * Metadata checks are strictly technical signals and never prove authenticity.
 */
export const inspectArticleMedia = async ({
  organizationId,
  articleId,
  userId,
  membershipRole,
  mediaUrlOverride = "",
  reportId = null,
}) => {
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: reportId ? "run" : "view",
    reportId,
  });

  if (reportId) {
    await assertVerificationReportAccess({
      organizationId,
      reportId,
      articleId,
    });
  }

  const targetUrl = stripMediaFileSignature(
    String(mediaUrlOverride || article.featuredImage?.url || "").trim()
  );
  const captionPresent = Boolean(article.featuredImage?.caption?.trim());
  const altTextPresent = Boolean(article.featuredImage?.altText?.trim());
  const attributionPresent = Boolean(
    article.sourceInfo?.attribution?.trim() || captionPresent
  );

  const editorialGuidance = [
    "Confirm photographer, wire agency, or licensing rights before publication.",
    "Verify date, location, and context independently; file metadata alone never proves visual authenticity.",
    "Reverse image search is not automatically executed and should be checked manually when provenance is unclear.",
  ];

  if (!targetUrl) {
    const emptyResult = {
      status: MEDIA_VERIFICATION_STATUSES.WARNINGS,
      hasFeaturedImage: false,
      imageUrl: "",
      urlReachable: null,
      mimeType: "",
      detectedFormat: "",
      extensionConsistent: null,
      fileSizeBytes: null,
      dimensions: null,
      exifAvailable: null,
      captionPresent,
      altTextPresent,
      attributionPresent,
      metadataCannotProveAuthenticity: true,
      reverseImageSearchPerformed: false,
      requiresHumanVerification: true,
      warnings: ["No featured image URL attached to inspect."],
      editorialGuidance,
      checkedAt: new Date(),
    };

    if (reportId) {
      await persistReportMediaSummary({
        organizationId,
        reportId,
        articleId,
        userId,
        summary: emptyResult,
      });
    }
    return emptyResult;
  }

  let loaded = null;
  let fetchErrorMessage = "";
  let urlReachable = true;

  try {
    if (targetUrl.startsWith("/api/media/files/")) {
      loaded = await loadLocalUploadedMedia(targetUrl, organizationId);
    } else if (isCloudinaryLikeUrl(targetUrl)) {
      loaded = await fetchTrustedCloudinaryBinary(targetUrl);
    } else {
      let parsedExternal = null;
      try {
        parsedExternal = new URL(targetUrl);
      } catch {
        throw new ApiError(400, "Invalid featured image URL format.");
      }

      if (parsedExternal.protocol !== "https:") {
        throw new ApiError(
          400,
          "Only trusted HTTPS media URLs are supported for verification."
        );
      }

      const binary = await fetchSafeExternalBinary(targetUrl, {
        timeoutMs: env.rss.fetchTimeoutMs,
        maxBytes: MAX_INSPECTED_IMAGE_BYTES,
        allowedContentTypes: ALLOWED_INSPECTED_IMAGE_MIME_TYPES,
      });
      loaded = {
        sourceKind: "external_url",
        resolvedUrl: binary.finalUrl,
        headerMime: normalizeMime(binary.contentType),
        httpStatus: binary.status,
        buffer: binary.buffer,
      };
    }
  } catch (err) {
    urlReachable = false;
    fetchErrorMessage = err.message || "Media asset could not be inspected.";
  }

  const warnings = [];
  if (!attributionPresent) {
    warnings.push(
      "Missing image caption or source attribution; confirm licensing and origin manually."
    );
  }
  if (!altTextPresent) {
    warnings.push("Featured image alt text is missing.");
  }

  if (!loaded) {
    warnings.unshift(fetchErrorMessage);
    const failedResult = {
      status: MEDIA_VERIFICATION_STATUSES.FAILED,
      hasFeaturedImage: true,
      imageUrl: targetUrl.slice(0, 600),
      urlReachable: false,
      mimeType: "",
      detectedFormat: "",
      extensionConsistent: null,
      fileSizeBytes: null,
      dimensions: null,
      exifAvailable: null,
      captionPresent,
      altTextPresent,
      attributionPresent,
      metadataCannotProveAuthenticity: true,
      reverseImageSearchPerformed: false,
      requiresHumanVerification: true,
      warnings,
      editorialGuidance,
      checkedAt: new Date(),
    };

    if (reportId) {
      await persistReportMediaSummary({
        organizationId,
        reportId,
        articleId,
        userId,
        summary: failedResult,
      });
    }
    return failedResult;
  }

  const fileSizeBytes = loaded.buffer.length;
  const parsedBinary = inspectImageBufferMetadata(loaded.buffer);
  const detectedMime = parsedBinary ? FORMAT_MIME_MAP[parsedBinary.format] : "";
  const urlExt = getExtensionFromLocation(loaded.resolvedUrl);
  const extensionConsistent =
    parsedBinary && urlExt ? urlExt === parsedBinary.format : null;

  if (!parsedBinary) {
    warnings.push(
      "Downloaded bytes do not match a valid PNG, JPEG, or WEBP image signature."
    );
  }
  if (
    loaded.headerMime &&
    detectedMime &&
    loaded.headerMime !== detectedMime
  ) {
    warnings.push(
      `HTTP Content-Type (${loaded.headerMime}) does not match binary file signature (${detectedMime}).`
    );
  }
  if (extensionConsistent === false) {
    warnings.push(
      `File extension (.${urlExt}) does not match detected image format (${parsedBinary.format}).`
    );
  }
  if (fileSizeBytes > MAX_INSPECTED_IMAGE_BYTES) {
    warnings.push("Image exceeds recommended 2 MB editorial threshold.");
  } else if (fileSizeBytes < 1024) {
    warnings.push(
      "Image size is under 1 KB; verify it is not a tracking pixel or broken thumbnail."
    );
  }
  if (
    parsedBinary?.width &&
    parsedBinary?.height &&
    (parsedBinary.width < 64 || parsedBinary.height < 64)
  ) {
    warnings.push(
      `Very small image dimensions (${parsedBinary.width}x${parsedBinary.height}); confirm suitability for editorial print/web.`
    );
  }
  if (parsedBinary && !parsedBinary.exifAvailable) {
    warnings.push(
      "No EXIF metadata detected (common when images are stripped by social platforms or CDNs); human source verification is required."
    );
  }

  const status = !parsedBinary
    ? MEDIA_VERIFICATION_STATUSES.FAILED
    : warnings.length > 0
      ? MEDIA_VERIFICATION_STATUSES.WARNINGS
      : MEDIA_VERIFICATION_STATUSES.CHECKED;

  const result = {
    status,
    hasFeaturedImage: true,
    imageUrl: loaded.resolvedUrl.slice(0, 600),
    urlReachable,
    mimeType: detectedMime || loaded.headerMime || "",
    detectedFormat: parsedBinary?.format || "",
    extensionConsistent,
    fileSizeBytes,
    dimensions:
      parsedBinary?.width && parsedBinary?.height
        ? { width: parsedBinary.width, height: parsedBinary.height }
        : null,
    exifAvailable: parsedBinary ? parsedBinary.exifAvailable : null,
    captionPresent,
    altTextPresent,
    attributionPresent,
    metadataCannotProveAuthenticity: true,
    reverseImageSearchPerformed: false,
    requiresHumanVerification: true,
    warnings,
    editorialGuidance,
    checkedAt: new Date(),
  };

  if (reportId) {
    await persistReportMediaSummary({
      organizationId,
      reportId,
      articleId,
      userId,
      summary: result,
    });
  }

  return result;
};

const persistReportMediaSummary = async ({
  organizationId,
  reportId,
  articleId,
  userId,
  summary,
}) => {
  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
    articleId,
  });

  report.mediaVerificationSummary = {
    status: summary.status,
    hasFeaturedImage: summary.hasFeaturedImage,
    imageUrl: stripMediaFileSignature(summary.imageUrl || "").slice(0, 600),
    urlReachable: summary.urlReachable,
    contentType: summary.mimeType,
    attributionPresent: summary.attributionPresent,
    warnings: summary.warnings,
    checkedAt: summary.checkedAt,
  };
  await report.save();

  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: articleId,
    actor: userId,
    action: "media.checked",
    summary: `Checked media technical metadata (${summary.status})`,
    details: {
      status: summary.status,
      mimeType: summary.mimeType,
      exifAvailable: summary.exifAvailable,
      warningCount: summary.warnings.length,
    },
  });
};
