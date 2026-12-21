import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { listDrawOfficerAssignments } from "../services/drawOperationsService.js";

export const getDrawOfficerAssignmentsController = asyncHandler(async (req, res) => {
  const assignments = await listDrawOfficerAssignments({
    organizationId: req.organization._id,
    userId: req.user._id,
    role: req.membership.role,
  });
  res.status(200).json(new ApiResponse(200, { assignments }, "Assigned operational scopes loaded."));
});
