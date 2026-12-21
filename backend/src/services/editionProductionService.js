import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import Edition, { EDITION_STATUSES } from "../models/Edition.js";
import NewspaperPage from "../models/NewspaperPage.js";
import EditionProductionReport from "../models/EditionProductionReport.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import ScopedAssignment, {
  SCOPED_ASSIGNMENT_STATUSES,
} from "../models/ScopedAssignment.js";
import { ORG_ROLE_KEYS } from "../config/roles.js";
import { NOTIFICATION_TYPES } from "../models/Notification.js";
import { createNotificationsForUsers } from "./notificationService.js";
import EditorialActivity from "../models/EditorialActivity.js";

const PRODUCTION_EDITION_STATUSES = [
  EDITION_STATUSES.APPROVED,
  EDITION_STATUSES.SCHEDULED,
];

const getAssignedProductionEdition = async ({
  organizationId,
  editionId,
  requireApproved = true,
}) => {
  if (!mongoose.isValidObjectId(editionId)) {
    throw new ApiError(400, "Invalid edition ID.");
  }
  const edition = await Edition.findOne({
    _id: editionId,
    organization: organizationId,
  }).populate("newspaper", "name distribution");

  if (!edition) throw new ApiError(404, "Edition not found.");
  if (requireApproved && !PRODUCTION_EDITION_STATUSES.includes(edition.status)) {
    throw new ApiError(403, "Prepress access is limited to approved editions.");
  }
  return edition;
};

const validateEditionForPrint = async ({ organizationId, edition }) => {
  const pages = await NewspaperPage.find({
    organization: organizationId,
    edition: edition._id,
  })
    .populate("elements.article", "status organization title")
    .sort({ pageNumber: 1 })
    .lean();
  const issues = [];

  if (pages.length === 0) {
    issues.push("No pages have been created for this edition.");
  }
  if (pages.length !== edition.pageCount) {
    issues.push(`Expected ${edition.pageCount} pages but found ${pages.length}.`);
  }

  const presentPageNumbers = new Set(pages.map((page) => page.pageNumber));
  const missingPages = [];
  for (let pageNumber = 1; pageNumber <= edition.pageCount; pageNumber += 1) {
    if (!presentPageNumbers.has(pageNumber)) missingPages.push(pageNumber);
  }
  if (missingPages.length > 0) {
    issues.push(`Missing page numbers: ${missingPages.join(", ")}.`);
  }

  for (const page of pages) {
    const pageLabel = `Page ${page.pageNumber}`;
    if (!Array.isArray(page.elements) || page.elements.length === 0) {
      issues.push(`${pageLabel}: layout is empty.`);
      continue;
    }

    for (const [index, element] of page.elements.entries()) {
      const position = element.position || {};
      const { x, y, width, height } = position;
      if (
        ![x, y, width, height].every(Number.isFinite) ||
        x < 0 ||
        y < 0 ||
        width <= 0 ||
        height <= 0 ||
        x + width > 100 ||
        y + height > 100
      ) {
        issues.push(`${pageLabel}, element ${index + 1}: invalid or out-of-bounds dimensions.`);
      }

      if (element.type === "image" && !String(element.image?.url || "").trim()) {
        issues.push(`${pageLabel}, element ${index + 1}: image source is missing.`);
      }

      if (element.type === "article") {
        const article = element.article;
        if (!article || typeof article !== "object") {
          issues.push(`${pageLabel}, element ${index + 1}: linked article is missing.`);
        } else if (
          String(article.organization) !== String(organizationId) ||
          article.status !== "Approved"
        ) {
          issues.push(`${pageLabel}, element ${index + 1}: linked article is not approved in this organization.`);
        }
      }
    }
  }

  return {
    status: issues.length === 0 ? "ready" : "needs_attention",
    issues,
    pageCount: pages.length,
  };
};

const formatProductionReport = (report) => {
  if (!report) return null;
  return {
    id: String(report._id),
    latestCheck: report.latestCheck
      ? {
          status: report.latestCheck.status,
          issues: report.latestCheck.issues || [],
          checkedAt: report.latestCheck.checkedAt,
          pageCount: report.latestCheck.pageCount,
          checkedBy: report.latestCheck.checkedBy
            ? {
                id: String(report.latestCheck.checkedBy._id || report.latestCheck.checkedBy),
                fullName: report.latestCheck.checkedBy.fullName || "",
              }
            : null,
        }
      : null,
    issueReports: (report.issueReports || []).map((item) => ({
      id: String(item._id),
      description: item.description,
      reportedAt: item.reportedAt,
      reportedBy: item.reportedBy
        ? {
            id: String(item.reportedBy._id || item.reportedBy),
            fullName: item.reportedBy.fullName || "",
          }
        : null,
    })),
    updatedAt: report.updatedAt,
  };
};

export const getEditionProductionStatus = async ({ organizationId, editionId }) => {
  await getAssignedProductionEdition({
    organizationId,
    editionId,
    requireApproved: false,
  });
  const report = await EditionProductionReport.findOne({
    organization: organizationId,
    edition: editionId,
  })
    .populate("latestCheck.checkedBy", "fullName")
    .populate("issueReports.reportedBy", "fullName")
    .lean();
  return { report: formatProductionReport(report) };
};

export const runEditionProductionCheck = async ({
  organizationId,
  editionId,
  userId,
}) => {
  const edition = await getAssignedProductionEdition({ organizationId, editionId });
  const result = await validateEditionForPrint({ organizationId, edition });
  const report = await EditionProductionReport.findOneAndUpdate(
    { organization: organizationId, edition: edition._id },
    {
      $set: {
        latestCheck: {
          ...result,
          checkedBy: userId,
          checkedAt: new Date(),
        },
      },
      $setOnInsert: { organization: organizationId, edition: edition._id },
    },
    { new: true, upsert: true, runValidators: true }
  )
    .populate("latestCheck.checkedBy", "fullName")
    .populate("issueReports.reportedBy", "fullName")
    .lean();

  return { report: formatProductionReport(report) };
};

const getProductionIssueRecipients = async ({ organizationId, edition }) => {
  const editorialMemberships = await OrganizationMembership.find({
    organization: organizationId,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    role: { $in: [ORG_ROLE_KEYS.ADMIN, ORG_ROLE_KEYS.EDITOR, ORG_ROLE_KEYS.CHIEF_EDITOR] },
  }).select("user");

  const stateKeys = [
    edition.newspaper?.distribution?.stateCode,
    edition.newspaper?.distribution?.state,
  ]
    .map((value) => String(value || "").trim().toUpperCase())
    .filter(Boolean);
  const designerAssignments = await ScopedAssignment.find({
    organization: organizationId,
    role: ORG_ROLE_KEYS.DESIGNER,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
    $or: [
      { scopeType: "edition", scopeRef: edition._id },
      { scopeType: "publication", scopeRef: edition.newspaper?._id },
      ...(stateKeys.length > 0
        ? [{ scopeType: "state", scopeKey: { $in: stateKeys } }]
        : []),
    ],
  }).distinct("user");
  const activeDesigners = designerAssignments.length
    ? await OrganizationMembership.find({
        organization: organizationId,
        user: { $in: designerAssignments },
        role: ORG_ROLE_KEYS.DESIGNER,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      }).distinct("user")
    : [];

  return [...new Set([...editorialMemberships.map((member) => String(member.user)), ...activeDesigners.map(String)])];
};

export const reportEditionProductionIssue = async ({
  organizationId,
  editionId,
  user,
  description,
}) => {
  const message = typeof description === "string" ? description.trim() : "";
  if (!message || message.length > 1000) {
    throw new ApiError(400, "Issue description must be between 1 and 1000 characters.");
  }

  const edition = await getAssignedProductionEdition({ organizationId, editionId });
  let report = await EditionProductionReport.findOneAndUpdate(
    { organization: organizationId, edition: edition._id },
    {
      $setOnInsert: { organization: organizationId, edition: edition._id },
      $push: {
        issueReports: {
          description: message,
          reportedBy: user._id,
          reportedAt: new Date(),
        },
      },
    },
    { new: true, upsert: true, runValidators: true }
  )
    .populate("latestCheck.checkedBy", "fullName")
    .populate("issueReports.reportedBy", "fullName")
    .lean();

  const recipientIds = await getProductionIssueRecipients({ organizationId, edition });
  await createNotificationsForUsers({
    organizationId,
    recipientIds,
    actorId: user._id,
    type: NOTIFICATION_TYPES.PRODUCTION_ISSUE_REPORTED,
    title: "Production issue reported",
    message: `${edition.name}: ${message}`,
    actionUrl: `/dashboard/editions/${edition._id}/print`,
    metadata: { editionId: String(edition._id), productionReportId: String(report._id) },
  });

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    action: "production_issue_reported",
    summary: `Production issue reported for ${edition.name}: ${message}`.slice(0, 300),
    metadata: { editionId: String(edition._id), productionReportId: String(report._id) },
  });

  report = await EditionProductionReport.findById(report._id)
    .populate("latestCheck.checkedBy", "fullName")
    .populate("issueReports.reportedBy", "fullName")
    .lean();
  return { report: formatProductionReport(report) };
};

export const isProductionEditionStatus = (status) =>
  PRODUCTION_EDITION_STATUSES.includes(status);
