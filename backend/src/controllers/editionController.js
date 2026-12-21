import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  addArticleToEdition,
  archiveOrDeleteEdition,
  createEditionInOrganization,
  duplicateEditionInOrganization,
  getEditionArticlesWorkspace,
  getEditionDetails,
  listEditionsInOrganization,
  removeArticleFromEdition,
  reorderEditionArticles,
  updateEditionInOrganization,
} from "../services/editionService.js";
import {
  getEditionProductionStatus,
  reportEditionProductionIssue,
  runEditionProductionCheck,
} from "../services/editionProductionService.js";

const scopedIdsFor = (req, key) =>
  req.scopedPanelFilter && !req.scopedPanelFilter.bypass
    ? req.scopedPanelFilter[key] || []
    : null;

/**
 * GET /api/editions
 */
export const getEditions = asyncHandler(async (req, res) => {
  const result = await listEditionsInOrganization({
    organizationId: req.organization._id,
    scopeNewspaperIds: scopedIdsFor(req, "newspaperIds"),
    scopeEditionIds: scopedIdsFor(req, "editionIds"),
    productionOnly: req.membership.role === "PrepressOperator",
    newspaperId: req.query.newspaperId || "",
    status: req.query.status || "",
    language: req.query.language || "",
    languageCode: req.query.languageCode || "",
    state: req.query.state || "",
    district: req.query.district || "",
    search: req.query.search || "",
    dateFrom: req.query.dateFrom || "",
    dateTo: req.query.dateTo || "",
    sortBy: req.query.sortBy || "publicationDate",
    sortOrder: req.query.sortOrder || "desc",
    page: req.query.page || 1,
    limit: req.query.limit || 10,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Editions retrieved successfully."));
});

export const getEditionProductionStatusController = asyncHandler(async (req, res) => {
  const data = await getEditionProductionStatus({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
  });
  res.status(200).json(new ApiResponse(200, data, "Production status retrieved."));
});

export const runEditionProductionCheckController = asyncHandler(async (req, res) => {
  const data = await runEditionProductionCheck({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    userId: req.user._id,
  });
  res.status(200).json(new ApiResponse(200, data, "Production readiness check completed."));
});

export const reportEditionProductionIssueController = asyncHandler(async (req, res) => {
  const data = await reportEditionProductionIssue({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    user: req.user,
    description: req.body.description,
  });
  res.status(201).json(new ApiResponse(201, data, "Production issue reported."));
});

/**
 * POST /api/editions
 */
export const createEdition = asyncHandler(async (req, res) => {
  const edition = await createEditionInOrganization({
    organization: req.organization,
    user: req.user,
    payload: req.body,
  });

  res
    .status(201)
    .json(new ApiResponse(201, { edition }, "Edition created successfully."));
});

/**
 * GET /api/editions/:editionId
 */
export const getEditionById = asyncHandler(async (req, res) => {
  const edition = await getEditionDetails({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { edition }, "Edition details retrieved."));
});

/**
 * PATCH /api/editions/:editionId
 */
export const updateEdition = asyncHandler(async (req, res) => {
  const edition = await updateEditionInOrganization({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    membershipRole: req.membership.role,
    user: req.user,
    updates: req.body,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { edition }, "Edition updated successfully."));
});

/**
 * POST /api/editions/:editionId/duplicate
 */
export const duplicateEdition = asyncHandler(async (req, res) => {
  const edition = await duplicateEditionInOrganization({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    user: req.user,
    overrides: req.body || {},
  });

  res
    .status(201)
    .json(new ApiResponse(201, { edition }, "Edition duplicated successfully."));
});

/**
 * DELETE /api/editions/:editionId
 */
export const deleteEdition = asyncHandler(async (req, res) => {
  const permanent = req.query.permanent === "true";
  const result = await archiveOrDeleteEdition({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    membershipRole: req.membership.role,
    user: req.user,
    permanent,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      result,
      result.deleted
        ? "Edition deleted permanently."
        : "Edition archived successfully."
    )
  );
});

/**
 * GET /api/editions/:editionId/articles
 */
export const getEditionArticles = asyncHandler(async (req, res) => {
  const workspace = await getEditionArticlesWorkspace({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    search: req.query.search || "",
    categoryId: req.query.categoryId || "",
    language: req.query.language || "",
    dateFrom: req.query.dateFrom || "",
    dateTo: req.query.dateTo || "",
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, workspace, "Edition article workspace retrieved.")
    );
});

/**
 * POST /api/editions/:editionId/articles
 */
export const addEditionArticle = asyncHandler(async (req, res) => {
  const edition = await addArticleToEdition({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    articleId: req.body.articleId,
    user: req.user,
  });

  res
    .status(201)
    .json(
      new ApiResponse(201, { edition }, "Article added to edition.")
    );
});

/**
 * PATCH /api/editions/:editionId/articles/reorder
 */
export const reorderArticlesInEdition = asyncHandler(async (req, res) => {
  const edition = await reorderEditionArticles({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    orderedArticleIds: req.body.orderedArticleIds,
    user: req.user,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { edition }, "Edition article order updated.")
    );
});

/**
 * DELETE /api/editions/:editionId/articles/:articleId
 */
export const deleteEditionArticle = asyncHandler(async (req, res) => {
  const edition = await removeArticleFromEdition({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    articleId: req.params.articleId,
    user: req.user,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { edition }, "Article removed from edition.")
    );
});
