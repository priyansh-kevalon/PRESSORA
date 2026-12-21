import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import Article, { ARTICLE_STATUSES } from "../models/Article.js";
import Edition, { EDITION_STATUSES } from "../models/Edition.js";
import EditorialActivity from "../models/EditorialActivity.js";
import EditorialReviewComment, {
  EDITORIAL_COMMENT_TYPES,
} from "../models/EditorialReviewComment.js";
import Newspaper from "../models/Newspaper.js";
import NewspaperCategory from "../models/NewspaperCategory.js";
import { NOTIFICATION_TYPES } from "../models/Notification.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import { USER_ROLES } from "../models/User.js";
import VerificationReport, {
  REPORT_REVIEW_STATUSES,
} from "../models/VerificationReport.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import { getLanguageByCode, normalizeLanguageCode } from "../utils/languageUtils.js";
import {
  createNotificationsForUsers,
  notifyOrganizationEditors,
} from "./notificationService.js";
import { computeArticleSnapshotHash } from "./verification/deterministicSupportService.js";
import { invalidateActiveReportSignOff } from "./verification/humanReviewService.js";
import {
  signMediaUrlIfManaged,
  stripMediaFileSignature,
} from "../utils/mediaAccessUrl.js";

const escapeRegex = (str) => String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const resolveArticleLanguageFields = ({
  language,
  languageCode,
  fallbackLanguage = "English",
}) => {
  const baseLanguage =
    String(language || fallbackLanguage || "English").trim() || "English";
  const explicitCode = String(languageCode || "").trim();
  const normalizedCode = explicitCode
    ? normalizeLanguageCode(explicitCode)
    : normalizeLanguageCode(baseLanguage);
  const lang = normalizedCode ? getLanguageByCode(normalizedCode) : null;
  if (explicitCode && !lang) {
    throw new ApiError(400, "Unsupported language code.");
  }
  return {
    language: lang?.name || baseLanguage,
    languageCode: lang?.code || "",
  };
};

/**
 * Canonical Phase 11 Editorial Status Transition Matrix.
 * Additional reporter-safe reversions (`Submitted -> Draft` withdraw and
 * `Rejected -> Draft` reopen) are handled explicitly via dedicated methods.
 */
export const ALLOWED_ARTICLE_TRANSITIONS = Object.freeze({
  [ARTICLE_STATUSES.DRAFT]: Object.freeze([ARTICLE_STATUSES.SUBMITTED]),
  [ARTICLE_STATUSES.SUBMITTED]: Object.freeze([
    ARTICLE_STATUSES.UNDER_REVIEW,
    ARTICLE_STATUSES.CHANGES_REQUESTED,
    ARTICLE_STATUSES.APPROVED,
    ARTICLE_STATUSES.REJECTED,
  ]),
  [ARTICLE_STATUSES.UNDER_REVIEW]: Object.freeze([
    ARTICLE_STATUSES.CHANGES_REQUESTED,
    ARTICLE_STATUSES.APPROVED,
    ARTICLE_STATUSES.REJECTED,
  ]),
  [ARTICLE_STATUSES.CHANGES_REQUESTED]: Object.freeze([
    ARTICLE_STATUSES.SUBMITTED,
  ]),
  [ARTICLE_STATUSES.APPROVED]: Object.freeze([ARTICLE_STATUSES.PUBLISHED]),
  [ARTICLE_STATUSES.REJECTED]: Object.freeze([]),
  [ARTICLE_STATUSES.PUBLISHED]: Object.freeze([]),
});

const JOURNALIST_EDITABLE_STATUSES = new Set([
  ARTICLE_STATUSES.DRAFT,
  ARTICLE_STATUSES.CHANGES_REQUESTED,
]);

const EDITORIAL_MODIFIABLE_STATUSES = new Set([
  ARTICLE_STATUSES.DRAFT,
  ARTICLE_STATUSES.SUBMITTED,
  ARTICLE_STATUSES.UNDER_REVIEW,
  ARTICLE_STATUSES.CHANGES_REQUESTED,
]);

// Roles eligible for editorial assignment/review actions (must also hold
// the corresponding permission at the route layer).
const REVIEWER_ELIGIBLE_ROLES = new Set([
  USER_ROLES.ADMIN,
  USER_ROLES.EDITOR,
  "ChiefEditor",
]);

const POPULATE_WORKFLOW_ARTICLE_FIELDS = [
  { path: "author", select: "fullName email role" },
  { path: "assignedReviewer", select: "fullName email role" },
  { path: "assignedBy", select: "fullName email" },
  { path: "submittedBy", select: "fullName email" },
  { path: "reviewedBy", select: "fullName email" },
  { path: "approvedBy", select: "fullName email" },
  { path: "rejectedBy", select: "fullName email" },
  { path: "publishedBy", select: "fullName email" },
  { path: "latestEditorialFeedback.actor", select: "fullName email" },
  { path: "newspaper", select: "name slug language languageCode region distribution" },
  { path: "category", select: "name slug" },
];

const formatUserRef = (u) => {
  if (!u) return null;
  if (typeof u === "object" && u._id) {
    return {
      id: u._id.toString(),
      fullName: u.fullName,
      ...(u.email ? { email: u.email } : {}),
      ...(u.role ? { role: u.role } : {}),
    };
  }
  return { id: u.toString() };
};

export const formatWorkflowArticleSummary = (doc) => ({
  id: doc._id.toString(),
  organization: doc.organization?._id
    ? doc.organization._id.toString()
    : doc.organization?.toString(),
  title: doc.title,
  section: doc.section,
  language: doc.language || "English",
  languageCode: doc.languageCode || "",
  summary: doc.summary || "",
  status: doc.status,
  workflowVersion: doc.workflowVersion ?? 0,
  revisionNumber: doc.revisionNumber ?? 1,
  submissionCount: doc.submissionCount ?? 0,
  submittedAt: doc.submittedAt || null,
  reviewStartedAt: doc.reviewStartedAt || null,
  reviewedAt: doc.reviewedAt || null,
  approvedAt: doc.approvedAt || null,
  rejectedAt: doc.rejectedAt || null,
  publishedAt: doc.publishedAt || null,
  assignedAt: doc.assignedAt || null,
  newspaper: doc.newspaper?._id
    ? {
        id: doc.newspaper._id.toString(),
        name: doc.newspaper.name,
        slug: doc.newspaper.slug,
        ...(doc.newspaper.language ? { language: doc.newspaper.language } : {}),
        ...(doc.newspaper.languageCode ? { languageCode: doc.newspaper.languageCode } : {}),
        ...(doc.newspaper.region !== undefined ? { region: doc.newspaper.region || "" } : {}),
        ...(doc.newspaper.distribution
          ? {
              distribution: {
                country: doc.newspaper.distribution.country || "",
                state: doc.newspaper.distribution.state || "",
                stateCode: doc.newspaper.distribution.stateCode || "",
                district: doc.newspaper.distribution.district || "",
                districtCode: doc.newspaper.distribution.districtCode || "",
                city: doc.newspaper.distribution.city || "",
                coverageType: doc.newspaper.distribution.coverageType || "",
                areaLabel: doc.newspaper.distribution.areaLabel || "",
              },
            }
          : {}),
      }
    : doc.newspaper?.toString() || null,
  category: doc.category?._id
    ? {
        id: doc.category._id.toString(),
        name: doc.category.name,
        slug: doc.category.slug,
      }
    : doc.category?.toString() || null,
  author: formatUserRef(doc.author),
  assignedReviewer: formatUserRef(doc.assignedReviewer),
  reviewedBy: formatUserRef(doc.reviewedBy),
  approvedBy: formatUserRef(doc.approvedBy),
  rejectedBy: formatUserRef(doc.rejectedBy),
  publishedBy: formatUserRef(doc.publishedBy),
  latestEditorialFeedback: doc.latestEditorialFeedback?.decision
    ? {
        decision: doc.latestEditorialFeedback.decision,
        comment: doc.latestEditorialFeedback.comment || "",
        actor: formatUserRef(doc.latestEditorialFeedback.actor),
        createdAt: doc.latestEditorialFeedback.createdAt || null,
      }
    : null,
  aiMetadata: doc.aiMetadata || null,
  seoMetadata: doc.seoMetadata || null,
  verificationSummary: doc.verificationSummary || null,
  translationsCount: Array.isArray(doc.translations)
    ? doc.translations.length
    : 0,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

export const formatWorkflowArticleDetail = (doc, linkedEditions = []) => {
  const organizationId = doc.organization?._id
    ? doc.organization._id.toString()
    : doc.organization?.toString() || "";
  const rawFeaturedImage = doc.featuredImage || {};
  const plainFeaturedImage =
    typeof rawFeaturedImage.toObject === "function"
      ? rawFeaturedImage.toObject()
      : { ...rawFeaturedImage };

  return {
    ...formatWorkflowArticleSummary(doc),
    content: doc.content || "",
    sourceInfo: doc.sourceInfo || { url: "", attribution: "" },
    featuredImage: {
      url: signMediaUrlIfManaged(plainFeaturedImage.url || "", organizationId),
      caption: plainFeaturedImage.caption || "",
      altText: plainFeaturedImage.altText || "",
    },
    translations: Array.isArray(doc.translations) ? doc.translations : [],
    assignedBy: formatUserRef(doc.assignedBy),
    submittedBy: formatUserRef(doc.submittedBy),
    linkedEditions,
  };
};

const formatComment = (doc) => ({
  id: doc._id.toString(),
  organization: doc.organization.toString(),
  article: doc.article.toString(),
  revisionNumber: doc.revisionNumber,
  author: formatUserRef(doc.author),
  actorRole: doc.actorRole,
  type: doc.type,
  decision: doc.decision || "",
  fromStatus: doc.fromStatus || "",
  toStatus: doc.toStatus || "",
  comment: doc.comment,
  addressesRevisionNumber: doc.addressesRevisionNumber || null,
  resolvedByReporter: Boolean(doc.resolvedByReporter),
  resolvedAt: doc.resolvedAt || null,
  createdAt: doc.createdAt,
});

const assertValidArticleObjectId = (id, label = "Article") => {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new ApiError(400, `Invalid ${label} ID.`);
  }
};

const resolveNewspaperAndCategory = async ({
  organizationId,
  newspaperId,
  categoryId,
  fallbackNewspaperId = null,
  fallbackSection = "General",
}) => {
  let resolvedNewspaperId = fallbackNewspaperId || null;
  let resolvedCategoryId = null;
  let resolvedSection = String(fallbackSection || "General").trim() || "General";

  if (newspaperId !== undefined) {
    if (!newspaperId) {
      resolvedNewspaperId = null;
    } else {
      const newspaper = await Newspaper.findOne({
        _id: newspaperId,
        organization: organizationId,
      });
      if (!newspaper) {
        throw new ApiError(404, "Selected newspaper not found in this organization.");
      }
      resolvedNewspaperId = newspaper._id;
    }
  }

  if (categoryId !== undefined) {
    if (!categoryId) {
      resolvedCategoryId = null;
    } else {
      const category = await NewspaperCategory.findOne({
        _id: categoryId,
        organization: organizationId,
      });
      if (!category) {
        throw new ApiError(404, "Selected category not found in this organization.");
      }
      if (
        resolvedNewspaperId &&
        category.newspaper.toString() !== resolvedNewspaperId.toString()
      ) {
        throw new ApiError(
          400,
          "Selected category does not belong to the selected newspaper."
        );
      }
      resolvedNewspaperId = resolvedNewspaperId || category.newspaper;
      resolvedCategoryId = category._id;
      resolvedSection = category.name;
    }
  }

  return {
    resolvedNewspaperId,
    resolvedCategoryId,
    resolvedSection,
  };
};

const loadArticleInOrganization = async (articleId, organizationId) => {
  assertValidArticleObjectId(articleId, "article");
  const article = await Article.findOne({
    _id: articleId,
    organization: organizationId,
  });

  if (!article) {
    throw new ApiError(404, "Article not found in this organization.");
  }

  return article;
};

const assertNotArticleAuthorForEditorialAction = (article, user, actionLabel) => {
  if (article.author.equals(user._id)) {
    throw new ApiError(
      403,
      `Self-approval and self-review are prohibited. Authors cannot ${actionLabel} their own articles.`
    );
  }
};

const assertAssignedReviewerAccess = (article, user, membership) => {
  if (
    article.assignedReviewer &&
    !article.assignedReviewer.equals(user._id) &&
    membership.role !== USER_ROLES.ADMIN
  ) {
    throw new ApiError(
      403,
      "This article is currently assigned to another editorial reviewer."
    );
  }
};

const parseExpectedVersion = (expectedVersion, fallbackVersion) => {
  if (expectedVersion === undefined || expectedVersion === null || expectedVersion === "") {
    return fallbackVersion;
  }
  const parsed = Number(expectedVersion);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new ApiError(400, "expectedVersion must be a non-negative integer.");
  }
  return parsed;
};

const syncVerificationSignOffOnContentEdit = async ({
  beforeArticle,
  afterArticle,
  organizationId,
  actorId,
}) => {
  const prevHash = computeArticleSnapshotHash(beforeArticle);
  const nextHash = computeArticleSnapshotHash(afterArticle);
  if (prevHash === nextHash) {
    return;
  }

  const latestReportId = afterArticle.verificationSummary?.latestReport;
  if (!latestReportId) {
    return;
  }

  const report = await VerificationReport.findOne({
    _id: latestReportId,
    organization: organizationId,
    reviewStatus: REPORT_REVIEW_STATUSES.SIGNED_OFF,
  });

  if (report && nextHash !== report.articleSnapshotHash) {
    await invalidateActiveReportSignOff({
      report,
      organizationId,
      actorId,
      reason: "Article copy was modified after verification sign-off.",
    });
  }
};

const assertPhase10SignOffIfRequired = async ({ organization, article }) => {
  if (!organization?.editorialPolicy?.requireVerificationSignOffForApproval) {
    return;
  }

  const summary = article.verificationSummary || {};
  const latestReportId = summary.latestReport;
  if (!latestReportId || !summary.humanSignOffBy || !summary.humanSignOffAt) {
    throw new ApiError(
      409,
      "Organization policy requires a completed and signed-off Phase 10 verification report before editorial approval."
    );
  }

  const report = await VerificationReport.findOne({
    _id: latestReportId,
    organization: organization._id,
  });

  if (!report) {
    throw new ApiError(
      409,
      "Active verification report sign-off is required before this article can be approved."
    );
  }

  if (String(report.article) !== String(article._id)) {
    throw new ApiError(
      409,
      "Verification report does not belong to this article. Approval is blocked."
    );
  }

  if (report.reviewStatus !== REPORT_REVIEW_STATUSES.SIGNED_OFF) {
    throw new ApiError(
      409,
      "Active verification report sign-off is required before this article can be approved."
    );
  }

  if (!report.humanReviewedBy || !report.humanReviewedAt || !report.signOffSnapshotHash) {
    throw new ApiError(
      409,
      "Verification report sign-off metadata is incomplete. Re-sign verification before approval."
    );
  }

  if (String(summary.humanSignOffBy) !== String(report.humanReviewedBy)) {
    throw new ApiError(
      409,
      "Article verification summary does not match the signed-off report reviewer. Refresh and re-sign verification."
    );
  }

  const summarySignedAt = summary.humanSignOffAt ? new Date(summary.humanSignOffAt).getTime() : NaN;
  const reportSignedAt = report.humanReviewedAt ? new Date(report.humanReviewedAt).getTime() : NaN;
  if (!Number.isFinite(summarySignedAt) || !Number.isFinite(reportSignedAt) || summarySignedAt !== reportSignedAt) {
    throw new ApiError(
      409,
      "Article verification summary does not match the signed-off report timestamp. Refresh and re-sign verification."
    );
  }

  if (Number(summary.reportReviewVersion ?? -1) !== Number(report.reviewVersion ?? -2)) {
    throw new ApiError(
      409,
      "Article verification summary is stale for the active signed-off report. Refresh and re-sign verification."
    );
  }

  if (summary.latestReportCreatedAt) {
    const summaryReportCreatedAt = new Date(summary.latestReportCreatedAt).getTime();
    const reportCreatedAt = report.createdAt ? new Date(report.createdAt).getTime() : NaN;
    if (
      !Number.isFinite(summaryReportCreatedAt) ||
      !Number.isFinite(reportCreatedAt) ||
      summaryReportCreatedAt !== reportCreatedAt
    ) {
      throw new ApiError(
        409,
        "Article verification summary points to a mismatched verification report. Refresh and re-sign verification."
      );
    }
  }

  const summaryCounts = summary.claimCounts || {};
  const reportCounts = report.claimCounts || {};
  const countKeys = ["total", "verified", "contradicted", "unverified"];
  const countsMatch = countKeys.every(
    (key) => Number(summaryCounts[key] ?? 0) === Number(reportCounts[key] ?? 0)
  );
  if (!countsMatch || String(summary.overallStatus || "") !== String(report.overallStatus || "")) {
    throw new ApiError(
      409,
      "Article verification summary does not match the active signed-off report. Refresh and re-sign verification."
    );
  }

  const newerSignedOffReport = await VerificationReport.findOne({
    organization: organization._id,
    article: article._id,
    _id: { $ne: report._id },
    reviewStatus: REPORT_REVIEW_STATUSES.SIGNED_OFF,
    $or: [
      { createdAt: { $gt: report.createdAt } },
      {
        createdAt: report.createdAt,
        reviewVersion: { $gt: report.reviewVersion || 0 },
      },
    ],
  }).select("_id");

  if (newerSignedOffReport) {
    throw new ApiError(
      409,
      "A newer signed-off verification report exists for this article. Refresh and use the active report before approval."
    );
  }

  const currentHash = computeArticleSnapshotHash(article);
  if (currentHash !== report.articleSnapshotHash) {
    throw new ApiError(
      409,
      "Article content changed since verification sign-off. Re-run and re-sign verification before approval."
    );
  }
};

const assertSubmissionReadiness = (article) => {
  if (!article.title || article.title.trim().length < 3) {
    throw new ApiError(400, "Article title must be at least 3 characters before submission.");
  }
  const hasContent = Boolean(article.content && article.content.trim().length >= 10);
  const hasSummary = Boolean(article.summary && article.summary.trim().length >= 10);
  if (!hasContent && !hasSummary) {
    throw new ApiError(
      400,
      "Article must include substantive content or summary (at least 10 characters) before submission."
    );
  }
};

const atomicWorkflowTransition = async ({
  organizationId,
  articleId,
  expectedStatus,
  expectedVersion,
  setFields,
  incFields = {},
  conflictMessage = "Article was updated concurrently by another user. Refresh and try again.",
}) => {
  const updated = await Article.findOneAndUpdate(
    {
      _id: articleId,
      organization: organizationId,
      status: expectedStatus,
      workflowVersion: expectedVersion,
    },
    {
      $set: setFields,
      $inc: {
        workflowVersion: 1,
        ...incFields,
      },
    },
    { new: true }
  ).populate(POPULATE_WORKFLOW_ARTICLE_FIELDS);

  if (!updated) {
    throw new ApiError(409, conflictMessage);
  }

  return updated;
};

export const listWorkflowArticles = async ({
  organization,
  membership,
  user,
  status = "",
  authorId = "",
  assignedReviewer = "",
  unassignedOnly = false,
  newspaperId = "",
  categoryId = "",
  search = "",
  mine = false,
  page = 1,
  limit = 20,
}) => {
  if (!organization) {
    return {
      articles: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    };
  }

  const query = { organization: organization._id };
  const isPrivileged = REVIEWER_ELIGIBLE_ROLES.has(membership.role);

  if (!isPrivileged || mine) {
    query.author = user._id;
  } else if (authorId && mongoose.Types.ObjectId.isValid(authorId)) {
    query.author = authorId;
  }

  if (status && Object.values(ARTICLE_STATUSES).includes(status)) {
    query.status = status;
  }

  if (unassignedOnly) {
    query.assignedReviewer = null;
  } else if (assignedReviewer === "me") {
    query.assignedReviewer = user._id;
  } else if (
    assignedReviewer &&
    mongoose.Types.ObjectId.isValid(assignedReviewer)
  ) {
    query.assignedReviewer = assignedReviewer;
  }

  if (newspaperId && mongoose.Types.ObjectId.isValid(newspaperId)) {
    query.newspaper = newspaperId;
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    query.category = categoryId;
  }

  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), "i");
    query.$or = [
      { title: pattern },
      { section: pattern },
      { summary: pattern },
    ];
  }

  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 50);

  const [articles, total] = await Promise.all([
    Article.find(query)
      .populate(POPULATE_WORKFLOW_ARTICLE_FIELDS)
      .sort({ updatedAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    Article.countDocuments(query),
  ]);

  return {
    articles: articles.map(formatWorkflowArticleSummary),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
};

export const getWorkflowArticleDetail = async ({
  organization,
  membership,
  user,
  articleId,
}) => {
  assertValidArticleObjectId(articleId, "article");
  const article = await Article.findOne({
    _id: articleId,
    organization: organization._id,
  }).populate(POPULATE_WORKFLOW_ARTICLE_FIELDS);

  if (!article) {
    throw new ApiError(404, "Article not found in this organization.");
  }

  const isPrivileged = REVIEWER_ELIGIBLE_ROLES.has(membership.role);
  if (!isPrivileged && !article.author._id.equals(user._id)) {
    throw new ApiError(
      403,
      "Access denied. Journalists can only view their own articles."
    );
  }

  const editions = await Edition.find({
    organization: organization._id,
    "selectedArticles.article": article._id,
  })
    .select("name editionCode publicationDate status newspaper")
    .sort({ publicationDate: -1 })
    .limit(10);

  const isAuthor = article.author._id.equals(user._id);
  const canAssign = roleHasPermission(membership.role, PERMISSIONS.ARTICLES_ASSIGN);
  const canReview =
    roleHasPermission(membership.role, PERMISSIONS.ARTICLES_REVIEW) && !isAuthor;
  const canApprove =
    roleHasPermission(membership.role, PERMISSIONS.ARTICLES_APPROVE) && !isAuthor;
  const canPublish =
    roleHasPermission(membership.role, PERMISSIONS.ARTICLES_PUBLISH) && !isAuthor;
  const canEdit = isPrivileged
    ? EDITORIAL_MODIFIABLE_STATUSES.has(article.status)
    : isAuthor && JOURNALIST_EDITABLE_STATUSES.has(article.status);

  return {
    article: formatWorkflowArticleDetail(
      article,
      editions.map((ed) => ({
        id: ed._id.toString(),
        name: ed.name,
        editionCode: ed.editionCode,
        publicationDate: ed.publicationDate,
        status: ed.status,
      }))
    ),
    availableActions: {
      canEdit,
      canSubmit:
        (isAuthor || isPrivileged) &&
        roleHasPermission(membership.role, PERMISSIONS.ARTICLES_SUBMIT) &&
        [ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.CHANGES_REQUESTED].includes(
          article.status
        ),
      canWithdraw:
        (isAuthor ||
          roleHasPermission(membership.role, PERMISSIONS.ARTICLES_REVIEW)) &&
        article.status === ARTICLE_STATUSES.SUBMITTED,
      canReopenDraft:
        (isAuthor || isPrivileged) &&
        article.status === ARTICLE_STATUSES.REJECTED,
      canAssignReviewer:
        canAssign &&
        [
          ARTICLE_STATUSES.SUBMITTED,
          ARTICLE_STATUSES.UNDER_REVIEW,
          ARTICLE_STATUSES.CHANGES_REQUESTED,
        ].includes(article.status),
      canStartReview:
        canReview && article.status === ARTICLE_STATUSES.SUBMITTED,
      canRequestChanges:
        canReview &&
        [ARTICLE_STATUSES.SUBMITTED, ARTICLE_STATUSES.UNDER_REVIEW].includes(
          article.status
        ),
      canApprove:
        canApprove &&
        [ARTICLE_STATUSES.SUBMITTED, ARTICLE_STATUSES.UNDER_REVIEW].includes(
          article.status
        ),
      canReject:
        canApprove &&
        [ARTICLE_STATUSES.SUBMITTED, ARTICLE_STATUSES.UNDER_REVIEW].includes(
          article.status
        ),
      canPublish: canPublish && article.status === ARTICLE_STATUSES.APPROVED,
      isSelfAuthored: isAuthor,
    },
  };
};

export const createWorkflowArticle = async ({
  organization,
  user,
  title,
  section = "General",
  summary = "",
  content = "",
  status = ARTICLE_STATUSES.DRAFT,
  newspaperId = null,
  categoryId = null,
  language = "English",
  languageCode = "",
  sourceInfo = {},
  featuredImage = {},
}) => {
  if (![ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED].includes(status)) {
    throw new ApiError(
      400,
      "New articles can only be saved as Draft or Submitted."
    );
  }

  if (status === ARTICLE_STATUSES.SUBMITTED) {
    assertSubmissionReadiness({ title, summary, content });
  }

  const { resolvedNewspaperId, resolvedCategoryId, resolvedSection } =
    await resolveNewspaperAndCategory({
      organizationId: organization._id,
      newspaperId: newspaperId || undefined,
      categoryId: categoryId || undefined,
      fallbackSection: section,
    });

  const resolvedLanguage = resolveArticleLanguageFields({
    language,
    languageCode,
  });

  const now = new Date();
  const isSubmitting = status === ARTICLE_STATUSES.SUBMITTED;

  const article = await Article.create({
    organization: organization._id,
    author: user._id,
    title: title.trim(),
    section: resolvedSection,
    newspaper: resolvedNewspaperId,
    category: resolvedCategoryId,
    language: resolvedLanguage.language,
    languageCode: resolvedLanguage.languageCode,
    summary: summary.trim(),
    content,
    status,
    workflowVersion: 0,
    revisionNumber: 1,
    submittedBy: isSubmitting ? user._id : null,
    submittedAt: isSubmitting ? now : null,
    submissionCount: isSubmitting ? 1 : 0,
    ...(sourceInfo && (sourceInfo.url || sourceInfo.attribution)
      ? {
          sourceInfo: {
            url: sourceInfo.url || "",
            attribution: sourceInfo.attribution || "",
          },
        }
      : {}),
    ...(featuredImage &&
    (featuredImage.url || featuredImage.caption || featuredImage.altText)
      ? {
          featuredImage: {
            url: stripMediaFileSignature(featuredImage.url || ""),
            caption: featuredImage.caption || "",
            altText: featuredImage.altText || "",
          },
        }
      : {}),
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: user._id,
    article: article._id,
    action: isSubmitting ? "article_submitted" : "article_created",
    fromStatus: "",
    toStatus: status,
    revisionNumber: 1,
    summary: isSubmitting
      ? `Submitted "${article.title}" for editorial review`
      : `Created draft "${article.title}"`,
  });

  if (isSubmitting) {
    await notifyOrganizationEditors({
      organizationId: organization._id,
      actorId: user._id,
      articleId: article._id,
      type: NOTIFICATION_TYPES.ARTICLE_SUBMITTED,
      title: "New Article Submitted",
      message: `${user.fullName} submitted "${article.title}" for editorial review.`,
      actionUrl: `/dashboard/articles/${article._id.toString()}`,
    });
  }

  const populated = await Article.findById(article._id).populate(
    POPULATE_WORKFLOW_ARTICLE_FIELDS
  );

  return formatWorkflowArticleDetail(populated);
};

export const updateWorkflowArticleContent = async ({
  organization,
  membership,
  user,
  articleId,
  updates,
}) => {
  const existing = await loadArticleInOrganization(articleId, organization._id);
  const isPrivileged = REVIEWER_ELIGIBLE_ROLES.has(membership.role);
  const isAuthor = existing.author.equals(user._id);

  if (!isPrivileged) {
    if (!isAuthor) {
      throw new ApiError(
        403,
        "Access denied. Journalists can only edit their own articles."
      );
    }
    if (!JOURNALIST_EDITABLE_STATUSES.has(existing.status)) {
      throw new ApiError(
        403,
        `Journalists cannot edit articles while status is "${existing.status}". Only Draft or Changes Requested articles may be edited.`
      );
    }
  } else if (!EDITORIAL_MODIFIABLE_STATUSES.has(existing.status)) {
    throw new ApiError(
      409,
      `Articles in "${existing.status}" status are locked from content edits.`
    );
  }

  const targetVersion = parseExpectedVersion(
    updates.expectedVersion,
    existing.workflowVersion
  );

  if (targetVersion !== existing.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article was modified concurrently. Refresh and try again."
    );
  }

  if (updates.status !== undefined && updates.status !== existing.status) {
    throw new ApiError(
      400,
      "Use dedicated editorial workflow endpoints to change article status."
    );
  }

  const { resolvedNewspaperId, resolvedCategoryId, resolvedSection } =
    await resolveNewspaperAndCategory({
      organizationId: organization._id,
      newspaperId: updates.newspaperId,
      categoryId: updates.categoryId,
      fallbackNewspaperId: existing.newspaper,
      fallbackSection:
        updates.section !== undefined ? updates.section : existing.section,
    });

  const setFields = {};
  if (updates.title !== undefined) setFields.title = updates.title.trim();
  if (updates.summary !== undefined) setFields.summary = updates.summary.trim();
  if (updates.content !== undefined) setFields.content = updates.content;
  const hasLanguageUpdate = updates.language !== undefined;
  const hasLanguageCodeUpdate = updates.languageCode !== undefined;

  if (hasLanguageCodeUpdate) {
    const explicitCode = String(updates.languageCode || "").trim();
    if (explicitCode) {
      const resolvedLanguage = resolveArticleLanguageFields({
        language: hasLanguageUpdate ? updates.language : existing.language,
        languageCode: explicitCode,
        fallbackLanguage: existing.language || "English",
      });
      setFields.language = resolvedLanguage.language;
      setFields.languageCode = resolvedLanguage.languageCode;
    } else if (hasLanguageUpdate) {
      const resolvedLanguage = resolveArticleLanguageFields({
        language: updates.language,
        fallbackLanguage: existing.language || "English",
      });
      setFields.language = resolvedLanguage.language;
      setFields.languageCode = resolvedLanguage.languageCode;
    }
  } else if (hasLanguageUpdate) {
    const nextLanguage = updates.language.trim() || existing.language;
    const languageChanged =
      nextLanguage.toLowerCase() !==
      String(existing.language || "").trim().toLowerCase();
    if (languageChanged) {
      const resolvedLanguage = resolveArticleLanguageFields({
        language: nextLanguage,
        fallbackLanguage: existing.language || "English",
      });
      setFields.language = resolvedLanguage.language;
      setFields.languageCode = resolvedLanguage.languageCode;
    } else {
      setFields.language = nextLanguage;
    }
  }
  if (updates.section !== undefined || updates.categoryId !== undefined) {
    setFields.section = resolvedSection;
  }
  if (updates.newspaperId !== undefined) {
    setFields.newspaper = resolvedNewspaperId;
  }
  if (updates.categoryId !== undefined) {
    setFields.category = resolvedCategoryId;
  }
  if (updates.sourceInfo !== undefined) {
    setFields.sourceInfo = {
      url: updates.sourceInfo?.url ?? existing.sourceInfo?.url ?? "",
      attribution:
        updates.sourceInfo?.attribution ?? existing.sourceInfo?.attribution ?? "",
    };
  }
  if (updates.seoMetadata !== undefined) {
    setFields.seoMetadata = {
      ...(existing.seoMetadata?.toObject?.() || existing.seoMetadata || {}),
      ...updates.seoMetadata,
    };
  }
  if (updates.featuredImage !== undefined) {
    const nextFeaturedImageUrl =
      updates.featuredImage?.url !== undefined
        ? stripMediaFileSignature(updates.featuredImage.url || "")
        : stripMediaFileSignature(existing.featuredImage?.url ?? "");
    setFields.featuredImage = {
      url: nextFeaturedImageUrl,
      caption:
        updates.featuredImage?.caption ?? existing.featuredImage?.caption ?? "",
      altText:
        updates.featuredImage?.altText ?? existing.featuredImage?.altText ?? "",
    };
  }

  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: existing._id,
    expectedStatus: existing.status,
    expectedVersion: targetVersion,
    setFields,
  });

  await syncVerificationSignOffOnContentEdit({
    beforeArticle: existing,
    afterArticle: updated,
    organizationId: organization._id,
    actorId: user._id,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: user._id,
    targetUser: isAuthor ? null : existing.author,
    article: updated._id,
    action: "article_updated",
    fromStatus: existing.status,
    toStatus: updated.status,
    revisionNumber: updated.revisionNumber,
    summary: `Updated "${updated.title}"`,
  });

  const reloaded = await Article.findById(updated._id).populate(
    POPULATE_WORKFLOW_ARTICLE_FIELDS
  );

  return formatWorkflowArticleDetail(reloaded);
};

export const submitWorkflowArticle = async ({
  organization,
  membership,
  user,
  articleId,
  expectedVersion,
  note = "",
}) => {
  const article = await loadArticleInOrganization(articleId, organization._id);
  const isAuthor = article.author.equals(user._id);
  const isPrivileged = roleHasPermission(
    membership.role,
    PERMISSIONS.ARTICLES_REVIEW
  );

  if (!isAuthor && !isPrivileged) {
    throw new ApiError(
      403,
      "You can only submit your own articles for editorial review."
    );
  }

  if (article.status === ARTICLE_STATUSES.SUBMITTED) {
    throw new ApiError(
      409,
      "Article has already been submitted for editorial review."
    );
  }

  if (
    ![ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.CHANGES_REQUESTED].includes(
      article.status
    )
  ) {
    throw new ApiError(
      400,
      `Invalid status transition: cannot submit an article in "${article.status}" status.`
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  assertSubmissionReadiness(article);

  const now = new Date();
  const fromChangesRequested =
    article.status === ARTICLE_STATUSES.CHANGES_REQUESTED;
  const nextRevisionNumber = fromChangesRequested
    ? (article.revisionNumber || 1) + 1
    : article.revisionNumber || 1;

  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: article.status,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.SUBMITTED,
      submittedBy: user._id,
      submittedAt: now,
    },
    incFields: {
      submissionCount: 1,
      ...(fromChangesRequested ? { revisionNumber: 1 } : {}),
    },
    conflictMessage:
      "Article submission failed due to concurrent modification or duplicate submit.",
  });

  const cleanNote = String(note || "").trim();
  const activityAndCommentPromises = [
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: article.assignedReviewer || null,
      article: updated._id,
      action: fromChangesRequested
        ? "article_resubmitted"
        : "article_submitted",
      fromStatus: article.status,
      toStatus: ARTICLE_STATUSES.SUBMITTED,
      revisionNumber: nextRevisionNumber,
      summary: fromChangesRequested
        ? `Resubmitted revised "${updated.title}" (Rev ${nextRevisionNumber})`
        : `Submitted "${updated.title}" for editorial review`,
    }),
  ];

  if (cleanNote.length >= 2) {
    activityAndCommentPromises.push(
      EditorialReviewComment.create({
        organization: organization._id,
        article: updated._id,
        revisionNumber: nextRevisionNumber,
        author: user._id,
        actorRole: membership.role,
        type: EDITORIAL_COMMENT_TYPES.RESUBMISSION_NOTE,
        decision: "submitted",
        fromStatus: article.status,
        toStatus: ARTICLE_STATUSES.SUBMITTED,
        comment: cleanNote.slice(0, 2000),
        addressesRevisionNumber: fromChangesRequested
          ? Math.max(nextRevisionNumber - 1, 1)
          : null,
        resolvedByReporter: fromChangesRequested,
        resolvedAt: fromChangesRequested ? now : null,
      })
    );
  }

  if (article.assignedReviewer) {
    activityAndCommentPromises.push(
      createNotificationsForUsers({
        organizationId: organization._id,
        recipientIds: [article.assignedReviewer],
        actorId: user._id,
        articleId: updated._id,
        type: NOTIFICATION_TYPES.ARTICLE_SUBMITTED,
        title: fromChangesRequested
          ? "Revised Article Resubmitted"
          : "Article Submitted for Review",
        message: `${user.fullName} submitted "${updated.title}" for your review.`,
        actionUrl: `/dashboard/articles/${updated._id.toString()}`,
      })
    );
  } else {
    activityAndCommentPromises.push(
      notifyOrganizationEditors({
        organizationId: organization._id,
        actorId: user._id,
        articleId: updated._id,
        type: NOTIFICATION_TYPES.ARTICLE_SUBMITTED,
        title: fromChangesRequested
          ? "Revised Article Resubmitted"
          : "New Article Submitted",
        message: `${user.fullName} submitted "${updated.title}" for editorial review.`,
        actionUrl: `/dashboard/articles/${updated._id.toString()}`,
      })
    );
  }

  await Promise.all(activityAndCommentPromises);

  return formatWorkflowArticleDetail(updated);
};

export const withdrawWorkflowArticle = async ({
  organization,
  membership,
  user,
  articleId,
  expectedVersion,
}) => {
  const article = await loadArticleInOrganization(articleId, organization._id);
  const isAuthor = article.author.equals(user._id);
  const isPrivileged = roleHasPermission(
    membership.role,
    PERMISSIONS.ARTICLES_REVIEW
  );

  if (!isAuthor && !isPrivileged) {
    throw new ApiError(403, "You can only withdraw your own submitted articles.");
  }

  if (article.status !== ARTICLE_STATUSES.SUBMITTED) {
    throw new ApiError(
      400,
      `Cannot withdraw an article from "${article.status}" status; only Submitted articles awaiting review may be withdrawn.`
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: ARTICLE_STATUSES.SUBMITTED,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.DRAFT,
    },
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: user._id,
    article: updated._id,
    action: "article_withdrawn",
    fromStatus: ARTICLE_STATUSES.SUBMITTED,
    toStatus: ARTICLE_STATUSES.DRAFT,
    revisionNumber: updated.revisionNumber,
    summary: `Withdrew "${updated.title}" back to Draft`,
  });

  return formatWorkflowArticleDetail(updated);
};

export const reopenWorkflowArticleAsDraft = async ({
  organization,
  membership,
  user,
  articleId,
  expectedVersion,
  note = "",
}) => {
  const article = await loadArticleInOrganization(articleId, organization._id);
  const isAuthor = article.author.equals(user._id);
  const isPrivileged = roleHasPermission(
    membership.role,
    PERMISSIONS.ARTICLES_REVIEW
  );

  if (!isAuthor && !isPrivileged) {
    throw new ApiError(403, "You can only reopen your own rejected articles.");
  }

  if (article.status !== ARTICLE_STATUSES.REJECTED) {
    throw new ApiError(
      400,
      `Only Rejected articles can be reopened as Draft (current status: "${article.status}").`
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const now = new Date();
  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: ARTICLE_STATUSES.REJECTED,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.DRAFT,
      latestEditorialFeedback: {
        decision: "reopened",
        comment: String(note || "").trim().slice(0, 2000),
        actor: user._id,
        createdAt: now,
      },
    },
    incFields: {
      revisionNumber: 1,
    },
  });

  const cleanNote = String(note || "").trim();
  const tasks = [
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: article.author.equals(user._id) ? null : article.author,
      article: updated._id,
      action: "article_reopened_draft",
      fromStatus: ARTICLE_STATUSES.REJECTED,
      toStatus: ARTICLE_STATUSES.DRAFT,
      revisionNumber: updated.revisionNumber,
      summary: `Reopened rejected "${updated.title}" as Draft (Rev ${updated.revisionNumber})`,
    }),
  ];

  if (cleanNote.length >= 2) {
    tasks.push(
      EditorialReviewComment.create({
        organization: organization._id,
        article: updated._id,
        revisionNumber: updated.revisionNumber,
        author: user._id,
        actorRole: membership.role,
        type: EDITORIAL_COMMENT_TYPES.REOPEN_NOTE,
        decision: "reopened",
        fromStatus: ARTICLE_STATUSES.REJECTED,
        toStatus: ARTICLE_STATUSES.DRAFT,
        comment: cleanNote.slice(0, 2000),
      })
    );
  }

  await Promise.all(tasks);

  return formatWorkflowArticleDetail(updated);
};

export const assignArticleReviewer = async ({
  organization,
  membership,
  user,
  articleId,
  reviewerId,
  expectedVersion,
  note = "",
}) => {
  if (!roleHasPermission(membership.role, PERMISSIONS.ARTICLES_ASSIGN)) {
    throw new ApiError(
      403,
      "Only Editors or Admins can assign editorial reviewers."
    );
  }

  assertValidArticleObjectId(reviewerId, "reviewer");
  const article = await loadArticleInOrganization(articleId, organization._id);

  if (
    ![
      ARTICLE_STATUSES.SUBMITTED,
      ARTICLE_STATUSES.UNDER_REVIEW,
      ARTICLE_STATUSES.CHANGES_REQUESTED,
    ].includes(article.status)
  ) {
    throw new ApiError(
      400,
      `Reviewer assignment is only permitted for Submitted, Under Review, or Changes Requested articles (current status: "${article.status}").`
    );
  }

  if (article.author.toString() === String(reviewerId)) {
    throw new ApiError(
      400,
      "Article author cannot be assigned as their own editorial reviewer."
    );
  }

  const targetMembership = await OrganizationMembership.findOne({
    organization: organization._id,
    user: reviewerId,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  }).populate("user", "fullName email isActive");

  if (
    !targetMembership ||
    !targetMembership.user ||
    !targetMembership.user.isActive ||
    !REVIEWER_ELIGIBLE_ROLES.has(targetMembership.role)
  ) {
    throw new ApiError(
      400,
      "Assigned reviewer must be an active Editor or Admin member of this organization."
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const now = new Date();
  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: article.status,
    expectedVersion: targetVersion,
    setFields: {
      assignedReviewer: targetMembership.user._id,
      assignedBy: user._id,
      assignedAt: now,
    },
  });

  const cleanNote = String(note || "").trim();
  const tasks = [
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: targetMembership.user._id,
      article: updated._id,
      action: "article_reviewer_assigned",
      fromStatus: updated.status,
      toStatus: updated.status,
      revisionNumber: updated.revisionNumber,
      summary: `Assigned "${updated.title}" to reviewer ${targetMembership.user.fullName}`,
      metadata: {
        assignedReviewerId: targetMembership.user._id.toString(),
      },
    }),
    createNotificationsForUsers({
      organizationId: organization._id,
      recipientIds: [targetMembership.user._id],
      actorId: user._id,
      articleId: updated._id,
      type: NOTIFICATION_TYPES.ARTICLE_ASSIGNED,
      title: "Editorial Review Assigned",
      message: `${user.fullName} assigned "${updated.title}" to you for editorial review.`,
      actionUrl: `/dashboard/articles/${updated._id.toString()}`,
    }),
  ];

  if (cleanNote.length >= 2) {
    tasks.push(
      EditorialReviewComment.create({
        organization: organization._id,
        article: updated._id,
        revisionNumber: updated.revisionNumber,
        author: user._id,
        actorRole: membership.role,
        type: EDITORIAL_COMMENT_TYPES.ASSIGNMENT_NOTE,
        decision: "assigned",
        fromStatus: updated.status,
        toStatus: updated.status,
        comment: cleanNote.slice(0, 2000),
      })
    );
  }

  await Promise.all(tasks);

  return formatWorkflowArticleDetail(updated);
};

export const startArticleReview = async ({
  organization,
  membership,
  user,
  articleId,
  expectedVersion,
}) => {
  if (!roleHasPermission(membership.role, PERMISSIONS.ARTICLES_REVIEW)) {
    throw new ApiError(403, "Only Editors or Admins can start editorial review.");
  }

  const article = await loadArticleInOrganization(articleId, organization._id);
  assertNotArticleAuthorForEditorialAction(article, user, "review");
  assertAssignedReviewerAccess(article, user, membership);

  if (article.status === ARTICLE_STATUSES.UNDER_REVIEW) {
    throw new ApiError(409, "Article is already Under Review.");
  }

  if (article.status !== ARTICLE_STATUSES.SUBMITTED) {
    throw new ApiError(
      400,
      `Invalid status transition: cannot move from "${article.status}" to "Under Review". Only Submitted articles can enter Under Review.`
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const now = new Date();
  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: ARTICLE_STATUSES.SUBMITTED,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.UNDER_REVIEW,
      reviewedBy: user._id,
      reviewedAt: now,
      reviewStartedAt: article.reviewStartedAt || now,
      assignedReviewer: article.assignedReviewer || user._id,
      assignedBy: article.assignedBy || user._id,
      assignedAt: article.assignedAt || now,
      latestEditorialFeedback: {
        decision: "under_review",
        comment: "Editorial review started.",
        actor: user._id,
        createdAt: now,
      },
    },
  });

  await Promise.all([
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: article.author,
      article: updated._id,
      action: "article_under_review",
      fromStatus: ARTICLE_STATUSES.SUBMITTED,
      toStatus: ARTICLE_STATUSES.UNDER_REVIEW,
      revisionNumber: updated.revisionNumber,
      summary: `Started editorial review on "${updated.title}"`,
    }),
    createNotificationsForUsers({
      organizationId: organization._id,
      recipientIds: [article.author],
      actorId: user._id,
      articleId: updated._id,
      type: NOTIFICATION_TYPES.ARTICLE_UNDER_REVIEW,
      title: "Article Under Editorial Review",
      message: `${user.fullName} started reviewing your article "${updated.title}".`,
      actionUrl: `/dashboard/articles/${updated._id.toString()}`,
    }),
  ]);

  return formatWorkflowArticleDetail(updated);
};

export const requestArticleChanges = async ({
  organization,
  membership,
  user,
  articleId,
  comment,
  expectedVersion,
}) => {
  if (!roleHasPermission(membership.role, PERMISSIONS.ARTICLES_REVIEW)) {
    throw new ApiError(
      403,
      "Only Editors or Admins can request changes on articles."
    );
  }

  const cleanComment = String(comment || "").trim();
  if (cleanComment.length < 3) {
    throw new ApiError(
      400,
      "Detailed editorial feedback (at least 3 characters) is required when requesting changes."
    );
  }

  const article = await loadArticleInOrganization(articleId, organization._id);
  assertNotArticleAuthorForEditorialAction(article, user, "request changes on");
  assertAssignedReviewerAccess(article, user, membership);

  if (
    !ALLOWED_ARTICLE_TRANSITIONS[article.status]?.includes(
      ARTICLE_STATUSES.CHANGES_REQUESTED
    )
  ) {
    throw new ApiError(
      400,
      `Invalid status transition: cannot request changes from "${article.status}".`
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const now = new Date();
  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: article.status,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.CHANGES_REQUESTED,
      reviewedBy: user._id,
      reviewedAt: now,
      assignedReviewer: article.assignedReviewer || user._id,
      assignedBy: article.assignedBy || user._id,
      assignedAt: article.assignedAt || now,
      latestEditorialFeedback: {
        decision: "changes_requested",
        comment: cleanComment.slice(0, 2000),
        actor: user._id,
        createdAt: now,
      },
    },
  });

  await Promise.all([
    EditorialReviewComment.create({
      organization: organization._id,
      article: updated._id,
      revisionNumber: updated.revisionNumber,
      author: user._id,
      actorRole: membership.role,
      type: EDITORIAL_COMMENT_TYPES.CHANGE_REQUEST,
      decision: "changes_requested",
      fromStatus: article.status,
      toStatus: ARTICLE_STATUSES.CHANGES_REQUESTED,
      comment: cleanComment.slice(0, 2000),
    }),
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: article.author,
      article: updated._id,
      action: "article_changes_requested",
      fromStatus: article.status,
      toStatus: ARTICLE_STATUSES.CHANGES_REQUESTED,
      revisionNumber: updated.revisionNumber,
      summary: `Requested changes on "${updated.title}"`,
    }),
    createNotificationsForUsers({
      organizationId: organization._id,
      recipientIds: [article.author],
      actorId: user._id,
      articleId: updated._id,
      type: NOTIFICATION_TYPES.ARTICLE_CHANGES_REQUESTED,
      title: "Changes Requested by Editorial Desk",
      message: `${user.fullName} requested revisions on "${updated.title}": ${cleanComment.slice(0, 140)}`,
      actionUrl: `/dashboard/articles/${updated._id.toString()}`,
    }),
  ]);

  return formatWorkflowArticleDetail(updated);
};

export const approveWorkflowArticle = async ({
  organization,
  membership,
  user,
  articleId,
  comment = "",
  expectedVersion,
}) => {
  if (!roleHasPermission(membership.role, PERMISSIONS.ARTICLES_APPROVE)) {
    throw new ApiError(403, "Only Editors or Admins can approve articles.");
  }

  const article = await loadArticleInOrganization(articleId, organization._id);
  assertNotArticleAuthorForEditorialAction(article, user, "approve");
  assertAssignedReviewerAccess(article, user, membership);

  const requestedVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );

  if (requestedVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  if (
    !ALLOWED_ARTICLE_TRANSITIONS[article.status]?.includes(
      ARTICLE_STATUSES.APPROVED
    )
  ) {
    throw new ApiError(
      400,
      `Invalid status transition: cannot approve an article from "${article.status}". Article must be Submitted or Under Review.`
    );
  }

  await assertPhase10SignOffIfRequired({ organization, article });

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const now = new Date();
  const cleanComment = String(comment || "").trim();

  // Strictly preserve Phase 10 verification separation: NEVER auto-set aiMetadata.humanVerifiedAt/By.
  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: article.status,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.APPROVED,
      reviewedBy: user._id,
      reviewedAt: now,
      approvedBy: user._id,
      approvedAt: now,
      rejectedBy: null,
      rejectedAt: null,
      assignedReviewer: article.assignedReviewer || user._id,
      assignedBy: article.assignedBy || user._id,
      assignedAt: article.assignedAt || now,
      latestEditorialFeedback: {
        decision: "approved",
        comment: cleanComment.slice(0, 2000),
        actor: user._id,
        createdAt: now,
      },
    },
  });

  const tasks = [
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: article.author,
      article: updated._id,
      action: "article_approved",
      fromStatus: article.status,
      toStatus: ARTICLE_STATUSES.APPROVED,
      revisionNumber: updated.revisionNumber,
      summary: `Approved "${updated.title}" for edition planning`,
    }),
    createNotificationsForUsers({
      organizationId: organization._id,
      recipientIds: [article.author],
      actorId: user._id,
      articleId: updated._id,
      type: NOTIFICATION_TYPES.ARTICLE_APPROVED,
      title: "Article Approved",
      message: `${user.fullName} approved "${updated.title}". It is now eligible for newspaper edition planning.`,
      actionUrl: `/dashboard/articles/${updated._id.toString()}`,
    }),
  ];

  if (cleanComment.length >= 2) {
    tasks.push(
      EditorialReviewComment.create({
        organization: organization._id,
        article: updated._id,
        revisionNumber: updated.revisionNumber,
        author: user._id,
        actorRole: membership.role,
        type: EDITORIAL_COMMENT_TYPES.APPROVAL,
        decision: "approved",
        fromStatus: article.status,
        toStatus: ARTICLE_STATUSES.APPROVED,
        comment: cleanComment.slice(0, 2000),
      })
    );
  }

  await Promise.all(tasks);

  return formatWorkflowArticleDetail(updated);
};

export const rejectWorkflowArticle = async ({
  organization,
  membership,
  user,
  articleId,
  reason,
  expectedVersion,
}) => {
  if (!roleHasPermission(membership.role, PERMISSIONS.ARTICLES_APPROVE)) {
    throw new ApiError(403, "Only Editors or Admins can reject articles.");
  }

  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 3) {
    throw new ApiError(
      400,
      "Rejection reason (at least 3 characters) is required when rejecting an article."
    );
  }

  const article = await loadArticleInOrganization(articleId, organization._id);
  assertNotArticleAuthorForEditorialAction(article, user, "reject");
  assertAssignedReviewerAccess(article, user, membership);

  const requestedVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );

  if (requestedVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  if (
    !ALLOWED_ARTICLE_TRANSITIONS[article.status]?.includes(
      ARTICLE_STATUSES.REJECTED
    )
  ) {
    throw new ApiError(
      400,
      `Invalid status transition: cannot reject an article from "${article.status}".`
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const now = new Date();
  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: article.status,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.REJECTED,
      reviewedBy: user._id,
      reviewedAt: now,
      rejectedBy: user._id,
      rejectedAt: now,
      approvedBy: null,
      approvedAt: null,
      assignedReviewer: article.assignedReviewer || user._id,
      assignedBy: article.assignedBy || user._id,
      assignedAt: article.assignedAt || now,
      latestEditorialFeedback: {
        decision: "rejected",
        comment: cleanReason.slice(0, 2000),
        actor: user._id,
        createdAt: now,
      },
    },
  });

  await Promise.all([
    EditorialReviewComment.create({
      organization: organization._id,
      article: updated._id,
      revisionNumber: updated.revisionNumber,
      author: user._id,
      actorRole: membership.role,
      type: EDITORIAL_COMMENT_TYPES.REJECTION,
      decision: "rejected",
      fromStatus: article.status,
      toStatus: ARTICLE_STATUSES.REJECTED,
      comment: cleanReason.slice(0, 2000),
    }),
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: article.author,
      article: updated._id,
      action: "article_rejected",
      fromStatus: article.status,
      toStatus: ARTICLE_STATUSES.REJECTED,
      revisionNumber: updated.revisionNumber,
      summary: `Rejected "${updated.title}"`,
    }),
    createNotificationsForUsers({
      organizationId: organization._id,
      recipientIds: [article.author],
      actorId: user._id,
      articleId: updated._id,
      type: NOTIFICATION_TYPES.ARTICLE_REJECTED,
      title: "Article Rejected",
      message: `${user.fullName} rejected "${updated.title}": ${cleanReason.slice(0, 140)}`,
      actionUrl: `/dashboard/articles/${updated._id.toString()}`,
    }),
  ]);

  return formatWorkflowArticleDetail(updated);
};

export const publishWorkflowArticle = async ({
  organization,
  membership,
  user,
  articleId,
  note = "",
  expectedVersion,
}) => {
  if (!roleHasPermission(membership.role, PERMISSIONS.ARTICLES_PUBLISH)) {
    throw new ApiError(403, "Only Editors or Admins can publish articles.");
  }

  const article = await loadArticleInOrganization(articleId, organization._id);
  assertNotArticleAuthorForEditorialAction(article, user, "publish");

  if (article.status !== ARTICLE_STATUSES.APPROVED) {
    throw new ApiError(
      400,
      `Invalid status transition: only Approved articles can be published (current status: "${article.status}").`
    );
  }

  const targetVersion = parseExpectedVersion(
    expectedVersion,
    article.workflowVersion
  );
  if (targetVersion !== article.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article state changed concurrently. Refresh and try again."
    );
  }

  const now = new Date();
  const cleanNote = String(note || "").trim();
  const updated = await atomicWorkflowTransition({
    organizationId: organization._id,
    articleId: article._id,
    expectedStatus: ARTICLE_STATUSES.APPROVED,
    expectedVersion: targetVersion,
    setFields: {
      status: ARTICLE_STATUSES.PUBLISHED,
      publishedBy: user._id,
      publishedAt: article.publishedAt || now,
      ...(cleanNote
        ? {
            latestEditorialFeedback: {
              decision: "published",
              comment: cleanNote.slice(0, 2000),
              actor: user._id,
              createdAt: now,
            },
          }
        : {}),
    },
  });

  const tasks = [
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: article.author,
      article: updated._id,
      action: "article_published",
      fromStatus: ARTICLE_STATUSES.APPROVED,
      toStatus: ARTICLE_STATUSES.PUBLISHED,
      revisionNumber: updated.revisionNumber,
      summary: `Published "${updated.title}"`,
    }),
    createNotificationsForUsers({
      organizationId: organization._id,
      recipientIds: [article.author],
      actorId: user._id,
      articleId: updated._id,
      type: NOTIFICATION_TYPES.ARTICLE_PUBLISHED,
      title: "Article Published",
      message: `${user.fullName} published your article "${updated.title}".`,
      actionUrl: `/dashboard/articles/${updated._id.toString()}`,
    }),
  ];

  if (cleanNote.length >= 2) {
    tasks.push(
      EditorialReviewComment.create({
        organization: organization._id,
        article: updated._id,
        revisionNumber: updated.revisionNumber,
        author: user._id,
        actorRole: membership.role,
        type: EDITORIAL_COMMENT_TYPES.PUBLISH_NOTE,
        decision: "published",
        fromStatus: ARTICLE_STATUSES.APPROVED,
        toStatus: ARTICLE_STATUSES.PUBLISHED,
        comment: cleanNote.slice(0, 2000),
      })
    );
  }

  await Promise.all(tasks);

  return formatWorkflowArticleDetail(updated);
};

export const listArticleComments = async ({
  organization,
  membership,
  user,
  articleId,
}) => {
  const article = await loadArticleInOrganization(articleId, organization._id);
  const isPrivileged = REVIEWER_ELIGIBLE_ROLES.has(membership.role);
  if (!isPrivileged && !article.author.equals(user._id)) {
    throw new ApiError(
      403,
      "Access denied. Journalists can only view comments on their own articles."
    );
  }

  const comments = await EditorialReviewComment.find({
    organization: organization._id,
    article: article._id,
  })
    .populate("author", "fullName email role")
    .sort({ createdAt: 1 });

  return comments.map(formatComment);
};

export const addArticleComment = async ({
  organization,
  membership,
  user,
  articleId,
  comment,
  type = EDITORIAL_COMMENT_TYPES.FEEDBACK,
}) => {
  const article = await loadArticleInOrganization(articleId, organization._id);
  const isPrivileged = REVIEWER_ELIGIBLE_ROLES.has(membership.role);
  const isAuthor = article.author.equals(user._id);

  if (!isPrivileged && !isAuthor) {
    throw new ApiError(
      403,
      "Access denied. Journalists can only comment on their own articles."
    );
  }

  const cleanComment = String(comment || "").trim();
  if (cleanComment.length < 2) {
    throw new ApiError(400, "Comment must be at least 2 characters.");
  }

  const safeType =
    !isPrivileged && type !== EDITORIAL_COMMENT_TYPES.RESUBMISSION_NOTE
      ? EDITORIAL_COMMENT_TYPES.FEEDBACK
      : type;

  const created = await EditorialReviewComment.create({
    organization: organization._id,
    article: article._id,
    revisionNumber: article.revisionNumber || 1,
    author: user._id,
    actorRole: membership.role,
    type: safeType,
    decision: "",
    fromStatus: article.status,
    toStatus: article.status,
    comment: cleanComment.slice(0, 2000),
  });

  const recipients = isAuthor
    ? article.assignedReviewer
      ? [article.assignedReviewer]
      : []
    : [article.author];

  await Promise.all([
    EditorialActivity.create({
      organization: organization._id,
      actor: user._id,
      targetUser: isAuthor ? article.assignedReviewer || null : article.author,
      article: article._id,
      action: "article_comment_added",
      fromStatus: article.status,
      toStatus: article.status,
      revisionNumber: article.revisionNumber || 1,
      summary: `${user.fullName} commented on "${article.title}"`,
    }),
    recipients.length > 0
      ? createNotificationsForUsers({
          organizationId: organization._id,
          recipientIds: recipients,
          actorId: user._id,
          articleId: article._id,
          type: NOTIFICATION_TYPES.ARTICLE_COMMENT_ADDED,
          title: "New Editorial Comment",
          message: `${user.fullName} commented on "${article.title}": ${cleanComment.slice(0, 140)}`,
          actionUrl: `/dashboard/articles/${article._id.toString()}`,
        })
      : isAuthor
        ? notifyOrganizationEditors({
            organizationId: organization._id,
            actorId: user._id,
            articleId: article._id,
            type: NOTIFICATION_TYPES.ARTICLE_COMMENT_ADDED,
            title: "Reporter Added Note",
            message: `${user.fullName} added a note on "${article.title}": ${cleanComment.slice(0, 140)}`,
            actionUrl: `/dashboard/articles/${article._id.toString()}`,
          })
        : Promise.resolve(),
  ]);

  const populated = await EditorialReviewComment.findById(created._id).populate(
    "author",
    "fullName email role"
  );

  return formatComment(populated);
};

export const listArticleWorkflowHistory = async ({
  organization,
  membership,
  user,
  articleId,
  limit = 50,
}) => {
  const article = await loadArticleInOrganization(articleId, organization._id);
  const isPrivileged = REVIEWER_ELIGIBLE_ROLES.has(membership.role);
  if (!isPrivileged && !article.author.equals(user._id)) {
    throw new ApiError(
      403,
      "Access denied. Journalists can only inspect history for their own articles."
    );
  }

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 100);
  const entries = await EditorialActivity.find({
    organization: organization._id,
    article: article._id,
  })
    .populate("actor", "fullName email role")
    .populate("targetUser", "fullName email role")
    .sort({ createdAt: -1 })
    .limit(safeLimit);

  return entries.map((act) => ({
    id: act._id.toString(),
    action: act.action,
    summary: act.summary,
    fromStatus: act.fromStatus || "",
    toStatus: act.toStatus || "",
    revisionNumber: act.revisionNumber || null,
    actor: formatUserRef(act.actor),
    targetUser: formatUserRef(act.targetUser),
    metadata: act.metadata || {},
    createdAt: act.createdAt,
  }));
};

/**
 * Canonical status transition dispatcher used by both Phase 11 endpoints
 * and legacy `PATCH /api/dashboard/articles/:articleId/status` without bypassing rules.
 */
export const dispatchCanonicalStatusTransition = async ({
  organization,
  membership,
  user,
  articleId,
  nextStatus,
  comment = "",
  reason = "",
  expectedVersion,
}) => {
  switch (nextStatus) {
    case ARTICLE_STATUSES.SUBMITTED:
      return submitWorkflowArticle({
        organization,
        membership,
        user,
        articleId,
        expectedVersion,
        note: comment,
      });
    case ARTICLE_STATUSES.DRAFT: {
      const current = await loadArticleInOrganization(articleId, organization._id);
      if (current.status === ARTICLE_STATUSES.REJECTED) {
        return reopenWorkflowArticleAsDraft({
          organization,
          membership,
          user,
          articleId,
          expectedVersion,
          note: comment || reason,
        });
      }
      return withdrawWorkflowArticle({
        organization,
        membership,
        user,
        articleId,
        expectedVersion,
      });
    }
    case ARTICLE_STATUSES.UNDER_REVIEW:
      return startArticleReview({
        organization,
        membership,
        user,
        articleId,
        expectedVersion,
      });
    case ARTICLE_STATUSES.CHANGES_REQUESTED:
      return requestArticleChanges({
        organization,
        membership,
        user,
        articleId,
        comment: comment || reason,
        expectedVersion,
      });
    case ARTICLE_STATUSES.APPROVED:
      return approveWorkflowArticle({
        organization,
        membership,
        user,
        articleId,
        comment: comment || reason,
        expectedVersion,
      });
    case ARTICLE_STATUSES.REJECTED:
      return rejectWorkflowArticle({
        organization,
        membership,
        user,
        articleId,
        reason: reason || comment,
        expectedVersion,
      });
    case ARTICLE_STATUSES.PUBLISHED:
      return publishWorkflowArticle({
        organization,
        membership,
        user,
        articleId,
        note: comment || reason,
        expectedVersion,
      });
    default:
      throw new ApiError(400, `Unsupported article workflow status: "${nextStatus}".`);
  }
};

/**
 * Shared guard for AI article editor updates (`PATCH /api/ai/articles/:articleId`).
 * Enforces ownership, editable states, CAS workflowVersion, and Phase 10 sign-off freshness.
 */
export const syncAiArticleEditWorkflowCheck = async ({
  organizationId,
  membershipRole,
  user,
  articleId,
  updates,
}) => {
  const existing = await loadArticleInOrganization(articleId, organizationId);
  const isPrivilegedEditor = REVIEWER_ELIGIBLE_ROLES.has(membershipRole);
  const isAuthor = existing.author.equals(user._id);

  if (!isPrivilegedEditor && !isAuthor) {
    throw new ApiError(
      403,
      "You can only edit your own AI-assisted draft articles."
    );
  }

  if (!isPrivilegedEditor && !JOURNALIST_EDITABLE_STATUSES.has(existing.status)) {
    throw new ApiError(
      403,
      "Articles already submitted, under review, approved, or published can only be edited when Draft or Changes Requested."
    );
  }

  if (isPrivilegedEditor && !EDITORIAL_MODIFIABLE_STATUSES.has(existing.status)) {
    throw new ApiError(
      409,
      `Articles in "${existing.status}" status are locked from direct edits.`
    );
  }

  const targetVersion = parseExpectedVersion(
    updates.expectedVersion,
    existing.workflowVersion
  );
  if (targetVersion !== existing.workflowVersion) {
    throw new ApiError(
      409,
      "Stale workflowVersion: article was modified concurrently. Refresh and try again."
    );
  }

  if (updates.status !== undefined) {
    throw new ApiError(
      400,
      "Workflow status cannot be changed via AI article edit. Use canonical workflow actions."
    );
  }

  const protectedFields = [
    "workflowVersion",
    "verificationSummary",
    "author",
    "organization",
    "submittedBy",
    "submittedAt",
    "reviewedBy",
    "reviewStartedAt",
    "reviewedAt",
    "approvedBy",
    "approvedAt",
    "rejectedBy",
    "rejectedAt",
    "publishedBy",
    "publishedAt",
    "assignedReviewer",
    "assignedBy",
    "assignedAt",
    "submissionCount",
    "revisionNumber",
    "latestEditorialFeedback",
  ];
  const attemptedProtected = protectedFields.filter((field) =>
    Object.prototype.hasOwnProperty.call(updates, field)
  );
  if (attemptedProtected.length > 0) {
    throw new ApiError(
      400,
      `Protected workflow fields cannot be modified via AI article edit: ${attemptedProtected.join(", ")}`
    );
  }

  return { existing, targetVersion, isPrivilegedEditor, isAuthor };
};

export const postAiArticleUpdateSync = async ({
  beforeArticle,
  afterArticle,
  organizationId,
  actorId,
}) => {
  await syncVerificationSignOffOnContentEdit({
    beforeArticle,
    afterArticle,
    organizationId,
    actorId,
  });
};

export { EDITION_STATUSES };

