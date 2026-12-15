import mongoose from "mongoose";
import MediaAsset from "../models/MediaAsset.js";
import Organization, {
  ORGANIZATION_STATUSES,
} from "../models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import ApiError from "../utils/ApiError.js";
import { buildSafeRegexFilter } from "../utils/regexHelper.js";
import {
  MEDIA_FILES_PREFIX,
  extractManagedMediaFilename,
  signMediaUrlIfManaged,
  stripMediaFileSignature,
} from "../utils/mediaAccessUrl.js";

export const isManagedMediaPathFormat = (rawUrl = "") => {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return false;
  if (trimmed.startsWith(MEDIA_FILES_PREFIX)) return true;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).pathname.startsWith(MEDIA_FILES_PREFIX);
    } catch {
      return false;
    }
  }
  return false;
};

/**
 * Resolves the owning active Organization ID for each (userId, profileImage) pair
 * when profileImage references a managed /api/media/files/:filename MediaAsset.
 * External/Cloudinary/empty URLs are preserved unchanged; unauthorized or orphaned
 * managed media references fail closed to "".
 */
export const resolveSignedProfileImagesForEntries = async (entries = []) => {
  if (!Array.isArray(entries) || entries.length === 0) {
    return [];
  }

  const parsedEntries = entries.map((entry) => {
    const rawUrl =
      entry?.profileImage === null || entry?.profileImage === undefined
        ? ""
        : String(entry.profileImage).trim();
    const userId = entry?.userId ? String(entry.userId) : "";
    const managed = isManagedMediaPathFormat(rawUrl);
    const filename = managed ? extractManagedMediaFilename(rawUrl) : "";
    return { userId, rawUrl, managed, filename };
  });

  const validFilenames = Array.from(
    new Set(parsedEntries.map((item) => item.filename).filter(Boolean))
  );
  const validUserIds = Array.from(
    new Set(
      parsedEntries
        .filter((item) => item.filename && mongoose.isValidObjectId(item.userId))
        .map((item) => item.userId)
    )
  );

  const assetsByFilename = new Map();
  const activeOrgIdsSet = new Set();
  const activeMembershipKeys = new Set();

  if (validFilenames.length > 0 && validUserIds.length > 0) {
    const matchingAssets = await MediaAsset.find({
      filename: { $in: validFilenames },
    })
      .select("filename organization")
      .lean();

    const assetOrgIds = Array.from(
      new Set(
        matchingAssets
          .map((asset) => asset.organization?.toString())
          .filter(Boolean)
      )
    );

    for (const asset of matchingAssets) {
      const orgId = asset.organization?.toString();
      if (!orgId) continue;
      if (!assetsByFilename.has(asset.filename)) {
        assetsByFilename.set(asset.filename, []);
      }
      assetsByFilename.get(asset.filename).push(orgId);
    }

    if (assetOrgIds.length > 0) {
      const activeOrgs = await Organization.find({
        _id: { $in: assetOrgIds },
        status: ORGANIZATION_STATUSES.ACTIVE,
      })
        .select("_id")
        .lean();

      for (const org of activeOrgs) {
        activeOrgIdsSet.add(org._id.toString());
      }

      if (activeOrgIdsSet.size > 0) {
        const memberships = await OrganizationMembership.find({
          user: { $in: validUserIds },
          organization: { $in: Array.from(activeOrgIdsSet) },
          status: MEMBERSHIP_STATUSES.ACTIVE,
        })
          .select("user organization")
          .lean();

        for (const membership of memberships) {
          activeMembershipKeys.add(
            `${membership.user.toString()}:${membership.organization.toString()}`
          );
        }
      }
    }
  }

  return parsedEntries.map((item) => {
    if (!item.managed) {
      return item.rawUrl;
    }
    if (!item.filename || !item.userId) {
      return "";
    }

    const candidateOrgIds = assetsByFilename.get(item.filename) || [];
    const authorizedOrgId = candidateOrgIds.find(
      (orgId) =>
        activeOrgIdsSet.has(orgId) &&
        activeMembershipKeys.has(`${item.userId}:${orgId}`)
    );

    if (!authorizedOrgId) {
      return "";
    }

    return signMediaUrlIfManaged(item.rawUrl, authorizedOrgId);
  });
};

/**
 * Verifies user authorization for a profileImage write and returns canonical DB URL.
 */
export const assertAuthorizedProfileMediaUrl = async (userId, rawUrl = "") => {
  const trimmed = rawUrl === null || rawUrl === undefined ? "" : String(rawUrl).trim();
  if (!isManagedMediaPathFormat(trimmed)) {
    return stripMediaFileSignature(trimmed);
  }

  const filename = extractManagedMediaFilename(trimmed);
  if (!filename) {
    throw new ApiError(
      403,
      "Access denied. Profile media reference is not an authorized media asset."
    );
  }

  const [resolvedSignedUrl] = await resolveSignedProfileImagesForEntries([
    { userId: String(userId || ""), profileImage: trimmed },
  ]);

  if (!resolvedSignedUrl) {
    throw new ApiError(
      403,
      "Access denied. Profile media asset must belong to an organization where you hold an active membership."
    );
  }

  return stripMediaFileSignature(trimmed);
};

/**
 * Serializes a User via synchronous toSafeObject() and resolves a signed profileImage
 * URL against its actual owning MediaAsset organization without mutating the document.
 */
export const serializeSafeUserWithMedia = async (userDoc) => {
  if (!userDoc) return null;
  const safe =
    typeof userDoc.toSafeObject === "function"
      ? userDoc.toSafeObject()
      : { ...userDoc };
  const [signedProfileImage] = await resolveSignedProfileImagesForEntries([
    { userId: safe.id, profileImage: safe.profileImage || "" },
  ]);
  return {
    ...safe,
    profileImage: signedProfileImage ?? "",
  };
};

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
