import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  createArticleInOrganization,
  fetchDashboardActivity,
  fetchDashboardOverview,
  fetchDashboardWorkflow,
  fetchRecentArticles,
  transitionArticleStatus,
} from "../services/dashboardService.js";

/**
 * GET /api/dashboard/overview
 */
export const getDashboardOverview = asyncHandler(async (req, res) => {
  const data = await fetchDashboardOverview({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    scopeFilter: req.scopedPanelFilter || null,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Dashboard overview retrieved."));
});

/**
 * GET /api/dashboard/recent-articles
 */
export const getRecentArticles = asyncHandler(async (req, res) => {
  const data = await fetchRecentArticles({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    search: req.query.search || "",
    status: req.query.status || "",
    limit: req.query.limit || 10,
    scopeFilter: req.scopedPanelFilter || null,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Recent articles retrieved."));
});

/**
 * GET /api/dashboard/activity
 */
export const getDashboardActivity = asyncHandler(async (req, res) => {
  const data = await fetchDashboardActivity({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    limit: req.query.limit || 12,
    scopeFilter: req.scopedPanelFilter || null,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Editorial activity retrieved."));
});

/**
 * GET /api/dashboard/workflow
 */
export const getDashboardWorkflow = asyncHandler(async (req, res) => {
  const data = await fetchDashboardWorkflow({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    scopeFilter: req.scopedPanelFilter || null,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Editorial workflow metrics retrieved."));
});

/**
 * POST /api/dashboard/articles
 */
export const createDashboardArticle = asyncHandler(async (req, res) => {
  const article = await createArticleInOrganization({
    organization: req.organization,
    user: req.user,
    title: req.body.title,
    section: req.body.section,
    summary: req.body.summary,
    content: req.body.content,
    status: req.body.status,
    newspaperId: req.body.newspaperId || null,
    categoryId: req.body.categoryId || null,
    language: req.body.language || "English",
    featuredImage: req.body.featuredImage || {},
  });

  res
    .status(201)
    .json(new ApiResponse(201, { article }, "Article created successfully."));
});

/**
 * PATCH /api/dashboard/articles/:articleId/status
 */
export const updateDashboardArticleStatus = asyncHandler(async (req, res) => {
  const article = await transitionArticleStatus({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    nextStatus: req.body.status,
    comment: req.body.comment || "",
    reason: req.body.reason || "",
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article status updated."));
});
