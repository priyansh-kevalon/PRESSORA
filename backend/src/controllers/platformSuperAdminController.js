import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  exportPlatformAuditLogsCsv,
  fetchPlatformDashboard,
  grantPlatformSuperAdmin,
  listPlatformAccounts,
  listPlatformAuditLogs,
  listPlatformOrganizations,
  revokePlatformSuperAdmin,
  updatePlatformOrganizationStatus,
} from "../services/platformSuperAdminService.js";

export const getPlatformAccess = asyncHandler(async (req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        userId: req.user._id.toString(),
        access: "platform_super_admin",
      },
      "Platform access verified."
    )
  );
});

export const getPlatformDashboard = asyncHandler(async (_req, res) => {
  const dashboard = await fetchPlatformDashboard();
  res
    .status(200)
    .json(new ApiResponse(200, dashboard, "Platform overview retrieved."));
});

export const getPlatformOrganizations = asyncHandler(async (req, res) => {
  const result = await listPlatformOrganizations({
    search: req.query.search || "",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Platform organizations retrieved."));
});

export const patchPlatformOrganizationStatus = asyncHandler(
  async (req, res) => {
    const organization = await updatePlatformOrganizationStatus({
      organizationId: req.params.organizationId,
      status: req.body.status,
      actorId: req.user._id,
    });
    res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { organization },
          "Organization status updated."
        )
      );
  }
);

export const getPlatformAccounts = asyncHandler(async (req, res) => {
  const result = await listPlatformAccounts({
    search: req.query.search || "",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Platform accounts retrieved."));
});

export const postPlatformAdmin = asyncHandler(async (req, res) => {
  const platformAdmin = await grantPlatformSuperAdmin({
    email: req.body.email,
    actorId: req.user._id,
  });
  res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { platformAdmin },
        "Platform Super Admin access granted."
      )
    );
});

export const deletePlatformAdmin = asyncHandler(async (req, res) => {
  const platformAdmin = await revokePlatformSuperAdmin({
    userId: req.params.userId,
    actorId: req.user._id,
  });
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { platformAdmin },
        "Platform Super Admin access revoked."
      )
    );
});

const extractAuditQueryParams = (query = {}) => ({
  dateFrom: query.dateFrom || query.from || "",
  dateTo: query.dateTo || query.to || "",
  actorId: query.actorId || "",
  action: query.action || "",
  organizationId: query.organizationId || "",
  search: query.search || "",
  sortBy: query.sortBy || "createdAt",
  sortOrder: query.sortOrder || "desc",
  page: query.page,
  limit: query.limit,
});

export const getPlatformAuditLogs = asyncHandler(async (req, res) => {
  const result = await listPlatformAuditLogs(extractAuditQueryParams(req.query));
  res
    .status(200)
    .json(new ApiResponse(200, result, "Platform audit history retrieved."));
});

export const exportPlatformAuditLogs = asyncHandler(async (req, res) => {
  const { csv, filename } = await exportPlatformAuditLogsCsv(
    extractAuditQueryParams(req.query)
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.status(200).send(csv);
});
