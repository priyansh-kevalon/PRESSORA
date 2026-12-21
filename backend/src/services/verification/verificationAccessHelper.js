import mongoose from "mongoose";
import { PERMISSIONS, roleHasPermission } from "../../config/permissions.js";
import { ORG_ROLE_KEYS } from "../../config/roles.js";
import Article, { ARTICLE_STATUSES } from "../../models/Article.js";
import { isValidHostname } from "../../models/SourceCredibility.js";
import { USER_ROLES } from "../../models/User.js";
import VerificationReport from "../../models/VerificationReport.js";
import ApiError from "../../utils/ApiError.js";

const EDITABLE_JOURNALIST_STATUSES = new Set([
  ARTICLE_STATUSES.DRAFT,
  ARTICLE_STATUSES.SUBMITTED,
  ARTICLE_STATUSES.CHANGES_REQUESTED,
]);

/**
 * Validates that an identifier is a valid MongoDB ObjectId.
 */
export const assertValidObjectId = (id, label = "Resource") => {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new ApiError(400, `${label} ID is invalid.`);
  }
};

/**
 * Normalizes a URL or hostname into a validated canonical domain string.
 */
export const extractNormalizedDomain = (rawUrlOrDomain = "") => {
  const trimmed = String(rawUrlOrDomain || "").trim();
  if (!trimmed) return "";

  let candidate = trimmed.toLowerCase();
  if (/^https?:\/\//i.test(candidate)) {
    try {
      const parsed = new URL(candidate);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return "";
      }
      candidate = parsed.hostname.toLowerCase();
    } catch {
      return "";
    }
  }

  if (candidate.startsWith("www.") && candidate.split(".").length > 2) {
    candidate = candidate.slice(4);
  }

  return isValidHostname(candidate) ? candidate : "";
};

/**
 * Enforces organization isolation, RBAC, and mandatory Journalist ownership
 * and status restrictions for verification operations.
 */
export const assertVerificationArticleAccess = async ({
  organizationId,
  articleId,
  userId,
  membershipRole,
  action = "view",
  reportId = null,
}) => {
  assertValidObjectId(organizationId, "Organization");
  assertValidObjectId(articleId, "Article");
  assertValidObjectId(userId, "User");

  const requiredPermission =
    action === "run"
      ? PERMISSIONS.VERIFICATION_RUN
      : PERMISSIONS.VERIFICATION_VIEW;

  if (!roleHasPermission(membershipRole, requiredPermission)) {
    throw new ApiError(
      403,
      "You do not have permission to access verification features."
    );
  }

  const article = await Article.findOne({
    _id: articleId,
    organization: organizationId,
  });

  if (!article) {
    throw new ApiError(404, "Article not found in this organization.");
  }

  const isPrivileged = [
    USER_ROLES.ADMIN,
    USER_ROLES.EDITOR,
    ORG_ROLE_KEYS.CHIEF_EDITOR,
    ORG_ROLE_KEYS.VERIFICATION_SUPERVISOR,
  ].includes(
    membershipRole
  );

  if (membershipRole === ORG_ROLE_KEYS.VERIFICATION_OFFICER) {
    if (reportId) assertValidObjectId(reportId, "Verification report");
    const assigned = await VerificationReport.exists({
      ...(reportId ? { _id: reportId } : {}),
      organization: organizationId,
      article: article._id,
      assignedOfficer: userId,
    });
    if (!assigned) {
      throw new ApiError(403, "Verification report is not assigned to this officer.");
    }
  } else if (!isPrivileged) {
    if (!article.author.equals(userId)) {
      throw new ApiError(
        403,
        "Access denied. Journalists can only access verification records for their own articles."
      );
    }

    if (action === "run" && !EDITABLE_JOURNALIST_STATUSES.has(article.status)) {
      throw new ApiError(
        403,
        "Access denied. Journalists can only run verification checks on Draft, Submitted, or Changes Requested articles."
      );
    }
  }

  return article;
};

/**
 * Enforces organization and article matching for a VerificationReport.
 */
export const assertVerificationReportAccess = async ({
  organizationId,
  reportId,
  articleId = null,
}) => {
  assertValidObjectId(organizationId, "Organization");
  assertValidObjectId(reportId, "Verification report");

  const report = await VerificationReport.findOne({
    _id: reportId,
    organization: organizationId,
  });

  if (!report) {
    throw new ApiError(
      404,
      "Verification report not found in this organization."
    );
  }

  if (articleId && report.article.toString() !== articleId.toString()) {
    throw new ApiError(
      400,
      "Verification report does not belong to the specified article."
    );
  }

  return report;
};
