import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  getLatestArticleVerification,
  getVerificationReportDetails,
  listVerificationReports,
  requestArticleVerification,
  retryVerificationReport,
} from "../services/verification/verificationWorkflowService.js";

/**
 * POST /api/verification/articles/:articleId/run
 */
export const runArticleVerificationController = asyncHandler(async (req, res) => {
  const result = await requestArticleVerification({
    organizationId: req.organization._id,
    articleId: req.params.articleId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    triggerMode: req.body?.triggerMode || "sync",
    editorUrls: req.body?.editorUrls || [],
    officialNotes: req.body?.officialNotes || [],
  });

  const statusCode = result.queued ? 202 : 200;
  res
    .status(statusCode)
    .json(
      new ApiResponse(
        statusCode,
        result,
        result.reusedActiveReport
          ? "Active verification report reused."
          : result.queued
            ? "Verification job queued cleanly."
            : "Verification check completed."
      )
    );
});

/**
 * GET /api/verification/articles/:articleId
 */
export const getArticleVerificationController = asyncHandler(async (req, res) => {
  const data = await getLatestArticleVerification({
    organizationId: req.organization._id,
    articleId: req.params.articleId,
    userId: req.user._id,
    membershipRole: req.membership.role,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Article verification state loaded."));
});

/**
 * GET /api/verification/reports
 */
export const listVerificationReportsController = asyncHandler(async (req, res) => {
  const data = await listVerificationReports({
    organizationId: req.organization._id,
    userId: req.user._id,
    membershipRole: req.membership.role,
    status: req.query.status || "",
    riskLevel: req.query.riskLevel || "",
    articleId: req.query.articleId || "",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Verification reports loaded."));
});

/**
 * GET /api/verification/reports/:reportId
 */
export const getVerificationReportController = asyncHandler(async (req, res) => {
  const data = await getVerificationReportDetails({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    userId: req.user._id,
    membershipRole: req.membership.role,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Verification report loaded."));
});

/**
 * POST /api/verification/reports/:reportId/retry
 */
export const retryVerificationReportController = asyncHandler(async (req, res) => {
  const result = await retryVerificationReport({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    triggerMode: req.body?.triggerMode || "sync",
  });

  const statusCode = result.queued ? 202 : 200;
  res
    .status(statusCode)
    .json(
      new ApiResponse(
        statusCode,
        result,
        result.queued
          ? "Verification report queued for retry."
          : "Verification report retried."
      )
    );
});
