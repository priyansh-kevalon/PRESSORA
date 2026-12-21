import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  listTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  duplicateTemplate,
  deleteTemplate,
} from "../services/newspaperTemplateService.js";

export const getTemplatesController = asyncHandler(async (req, res) => {
  const { search, category, pageSize, orientation, status, sort } = req.query;
  const role = req.membership?.role;
  const scoped = req.scopedPanelFilter && !req.scopedPanelFilter.bypass;
  // Designers/Prepress need built-ins; State/Edition managers remain built-in only.
  const builtInOnly = scoped && !["Designer", "PrepressOperator"].includes(role);
  const templates = await listTemplates({
    organizationId: req.organization._id,
    builtInOnly,
    search,
    category,
    pageSize,
    orientation,
    status,
    sort,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { templates }, "Newspaper templates retrieved successfully."));
});

export const getTemplateController = asyncHandler(async (req, res) => {
  const template = await getTemplateById({
    organizationId: req.organization._id,
    templateId: req.params.templateId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { template }, "Newspaper template retrieved successfully."));
});

export const createTemplateController = asyncHandler(async (req, res) => {
  const template = await createTemplate({
    organizationId: req.organization._id,
    userId: req.user?._id,
    payload: req.body,
  });

  res
    .status(201)
    .json(new ApiResponse(201, { template }, "Newspaper template created successfully."));
});

export const updateTemplateController = asyncHandler(async (req, res) => {
  const template = await updateTemplate({
    organizationId: req.organization._id,
    userId: req.user?._id,
    templateId: req.params.templateId,
    payload: req.body,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { template }, "Newspaper template updated successfully."));
});

export const duplicateTemplateController = asyncHandler(async (req, res) => {
  const template = await duplicateTemplate({
    organizationId: req.organization._id,
    userId: req.user?._id,
    templateId: req.params.templateId,
    name: req.body?.name,
  });

  res
    .status(201)
    .json(new ApiResponse(201, { template }, "Newspaper template duplicated successfully."));
});

export const deleteTemplateController = asyncHandler(async (req, res) => {
  const result = await deleteTemplate({
    organizationId: req.organization._id,
    templateId: req.params.templateId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "Newspaper template deleted successfully."));
});
