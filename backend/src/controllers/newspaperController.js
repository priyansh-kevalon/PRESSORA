import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  archiveOrDeleteNewspaper,
  createNewspaperInOrganization,
  getNewspaperDetails,
  listNewspapersInOrganization,
  updateNewspaperInOrganization,
} from "../services/newspaperService.js";

const scopedIdsFor = (req, key) =>
  req.scopedPanelFilter && !req.scopedPanelFilter.bypass
    ? req.scopedPanelFilter[key] || []
    : null;

/**
 * GET /api/newspapers
 */
export const getNewspapers = asyncHandler(async (req, res) => {
  const result = await listNewspapersInOrganization({
    organizationId: req.organization._id,
    scopeNewspaperIds: scopedIdsFor(req, "newspaperIds"),
    search: req.query.search || "",
    status: req.query.status || "",
    language: req.query.language || "",
    languageCode: req.query.languageCode || "",
    state: req.query.state || "",
    district: req.query.district || "",
    sortBy: req.query.sortBy || "createdAt",
    sortOrder: req.query.sortOrder || "desc",
    page: req.query.page || 1,
    limit: req.query.limit || 10,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Newspapers retrieved successfully."));
});

/**
 * POST /api/newspapers
 */
export const createNewspaper = asyncHandler(async (req, res) => {
  const newspaper = await createNewspaperInOrganization({
    organization: req.organization,
    user: req.user,
    payload: req.body,
  });

  res
    .status(201)
    .json(
      new ApiResponse(201, { newspaper }, "Newspaper created successfully.")
    );
});

/**
 * GET /api/newspapers/:newspaperId
 */
export const getNewspaperById = asyncHandler(async (req, res) => {
  const details = await getNewspaperDetails({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, details, "Newspaper details retrieved."));
});

/**
 * PATCH /api/newspapers/:newspaperId
 */
export const updateNewspaper = asyncHandler(async (req, res) => {
  const newspaper = await updateNewspaperInOrganization({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
    user: req.user,
    updates: req.body,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { newspaper }, "Newspaper updated successfully.")
    );
});

/**
 * DELETE /api/newspapers/:newspaperId
 */
export const deleteNewspaper = asyncHandler(async (req, res) => {
  const permanent = req.query.permanent === "true";
  const result = await archiveOrDeleteNewspaper({
    organizationId: req.organization._id,
    newspaperId: req.params.newspaperId,
    user: req.user,
    permanent,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      result,
      result.deleted
        ? "Newspaper deleted permanently."
        : "Newspaper archived successfully."
    )
  );
});
