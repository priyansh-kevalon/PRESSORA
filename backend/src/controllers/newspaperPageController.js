import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  listNewspaperPages,
  getNewspaperPage,
  createNewspaperPage,
  updateNewspaperPage,
  deleteNewspaperPage,
  getEditionPrintExportData,
} from "../services/newspaperPageService.js";

export const getPages = asyncHandler(async (req, res) => {
  const result = await listNewspaperPages({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Newspaper pages retrieved successfully."));
});

export const getPage = asyncHandler(async (req, res) => {
  const result = await getNewspaperPage({
    organizationId: req.organization._id,
    editionId: req.params.editionId ?? "",
    pageId: req.params.pageId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Newspaper page retrieved successfully."));
});

export const createPage = asyncHandler(async (req, res) => {
  const result = await createNewspaperPage({
    organization: req.organization,
    user: req.user,
    editionId: req.params.editionId,
    payload: req.body,
  });

  res
    .status(201)
    .json(new ApiResponse(201, result, "Newspaper page created successfully."));
});

export const updatePage = asyncHandler(async (req, res) => {
  const result = await updateNewspaperPage({
    organizationId: req.organization._id,
    user: req.user,
    editionId: req.params.editionId ?? "",
    pageId: req.params.pageId,
    payload: req.body,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Newspaper page updated successfully."));
});

export const deletePage = asyncHandler(async (req, res) => {
  const result = await deleteNewspaperPage({
    organizationId: req.organization._id,
    editionId: req.params.editionId ?? "",
    pageId: req.params.pageId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Newspaper page deleted successfully."));
});

export const exportEditionPages = asyncHandler(async (req, res) => {
  const result = await getEditionPrintExportData({
    organizationId: req.organization._id,
    editionId: req.params.editionId,
    pageId: req.query.pageId || null,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Edition print export data retrieved successfully."));
});
