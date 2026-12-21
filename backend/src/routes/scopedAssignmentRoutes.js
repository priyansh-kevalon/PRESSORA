import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateCreateScopedAssignment,
  validateListScopedAssignments,
  validateScopedAssignmentIdParam,
  validateUpdateScopedAssignment,
} from "../middlewares/scopedAssignmentValidation.js";
import {
  deleteScopedAssignment,
  getMyScopedAssignments,
  getScopedAssignmentById,
  getScopedAssignments,
  patchScopedAssignment,
  postScopedAssignment,
} from "../controllers/scopedAssignmentController.js";

// Mounted at /api/organizations/:organizationId/scoped-assignments
const router = Router({ mergeParams: true });

router.use(protect, requireOrganization());

// Static path first so it is never captured by /:assignmentId.
router.get("/me", getMyScopedAssignments);

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_VIEW),
  validateListScopedAssignments,
  getScopedAssignments
);
router.get(
  "/:assignmentId",
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_VIEW),
  validateScopedAssignmentIdParam,
  getScopedAssignmentById
);
router.post(
  "/",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  validateCreateScopedAssignment,
  postScopedAssignment
);
router.patch(
  "/:assignmentId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  validateUpdateScopedAssignment,
  patchScopedAssignment
);
router.delete(
  "/:assignmentId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  validateScopedAssignmentIdParam,
  deleteScopedAssignment
);

export default router;
