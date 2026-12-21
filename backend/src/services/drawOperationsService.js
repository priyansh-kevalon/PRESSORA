import ApiError from "../utils/ApiError.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import { ORG_ROLE_KEYS } from "../config/roles.js";
import ScopedAssignment, {
  SCOPED_ASSIGNMENT_STATUSES,
} from "../models/ScopedAssignment.js";

export const listDrawOfficerAssignments = async ({
  organizationId,
  userId,
  role,
}) => {
  if (
    role !== ORG_ROLE_KEYS.DRAW_OFFICER ||
    !roleHasPermission(role, PERMISSIONS.DRAW_ASSIGNMENTS_VIEW_OWN)
  ) {
    throw new ApiError(403, "Draw assignment access is not available for this role.");
  }
  return ScopedAssignment.find({
    organization: organizationId,
    user: userId,
    role: ORG_ROLE_KEYS.DRAW_OFFICER,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  })
    .sort({ createdAt: -1 })
    .lean();
};
