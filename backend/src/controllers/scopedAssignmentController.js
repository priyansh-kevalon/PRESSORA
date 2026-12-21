import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  createScopedAssignment,
  getScopedAssignment,
  listOwnScopedAssignments,
  listScopedAssignments,
  revokeScopedAssignment,
  updateScopedAssignment,
} from "../services/scopeService.js";

/**
 * GET /api/organizations/:organizationId/scoped-assignments/me
 * Own assignments are readable by any active member; no org-admin permission required.
 */
export const getMyScopedAssignments = asyncHandler(async (req, res) => {
  const assignments = await listOwnScopedAssignments({
    organizationId: req.params.organizationId,
    actorUser: req.user,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { assignments },
      "Own scoped assignments retrieved successfully."
    )
  );
});

/**
 * GET /api/organizations/:organizationId/scoped-assignments
 */
export const getScopedAssignments = asyncHandler(async (req, res) => {
  const assignments = await listScopedAssignments({
    organizationId: req.params.organizationId,
    actorUser: req.user,
    membershipId: req.query.membershipId || null,
    userId: req.query.userId || null,
    scopeType: req.query.scopeType || null,
    status: req.query.status || undefined,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { assignments },
      "Scoped assignments retrieved successfully."
    )
  );
});

/**
 * GET /api/organizations/:organizationId/scoped-assignments/:assignmentId
 */
export const getScopedAssignmentById = asyncHandler(async (req, res) => {
  const assignment = await getScopedAssignment({
    organizationId: req.params.organizationId,
    assignmentId: req.params.assignmentId,
    actorUser: req.user,
  });

  res.status(200).json(
    new ApiResponse(200, { assignment }, "Scoped assignment retrieved successfully.")
  );
});

/**
 * POST /api/organizations/:organizationId/scoped-assignments
 */
export const postScopedAssignment = asyncHandler(async (req, res) => {
  const result = await createScopedAssignment({
    organizationId: req.params.organizationId,
    membershipId: req.body.membershipId,
    role: req.body.role,
    scopeType: req.body.scopeType,
    scopeRef: req.body.scopeRef || null,
    scopeKey: req.body.scopeKey || "",
    notes: req.body.notes || "",
    actorUser: req.user,
  });

  res.status(201).json(
    new ApiResponse(201, result, "Scoped assignment created successfully.")
  );
});

/**
 * PATCH /api/organizations/:organizationId/scoped-assignments/:assignmentId
 */
export const patchScopedAssignment = asyncHandler(async (req, res) => {
  const result = await updateScopedAssignment({
    organizationId: req.params.organizationId,
    assignmentId: req.params.assignmentId,
    role: req.body.role,
    scopeType: req.body.scopeType,
    scopeRef: req.body.scopeRef,
    scopeKey: req.body.scopeKey,
    notes: req.body.notes,
    actorUser: req.user,
  });

  res.status(200).json(
    new ApiResponse(200, result, "Scoped assignment updated successfully.")
  );
});

/**
 * DELETE /api/organizations/:organizationId/scoped-assignments/:assignmentId
 */
export const deleteScopedAssignment = asyncHandler(async (req, res) => {
  const result = await revokeScopedAssignment({
    organizationId: req.params.organizationId,
    assignmentId: req.params.assignmentId,
    actorUser: req.user,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      result,
      result.alreadyInactive
        ? "Scoped assignment was already inactive."
        : "Scoped assignment revoked successfully."
    )
  );
});
