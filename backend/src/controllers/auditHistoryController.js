import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  getOrganizationAuditReport,
  listOrganizationAuditHistory,
} from "../services/auditHistoryService.js";

export const getAuditHistoryController = asyncHandler(async (req, res) => {
  const data = await listOrganizationAuditHistory({
    organizationId: req.organization._id,
    from: req.query.from || "",
    to: req.query.to || "",
    action: req.query.action || "",
    page: req.query.page || 1,
    limit: req.query.limit || 30,
  });
  res.status(200).json(new ApiResponse(200, data, "Organization audit history loaded."));
});

export const getAuditReportController = asyncHandler(async (req, res) => {
  const report = await getOrganizationAuditReport({
    organizationId: req.organization._id,
    from: req.query.from || "",
    to: req.query.to || "",
  });
  res.status(200).json(new ApiResponse(200, { report }, "Audit report generated."));
});
