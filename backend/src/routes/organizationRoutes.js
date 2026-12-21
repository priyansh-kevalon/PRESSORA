import { Router } from "express";
import {
  addOrganizationMember,
  changeOrganizationStatus,
  cancelInvitation,
  createInvitation,
  createOrganization,
  deleteOrganizationMember,
  getManagedOrganizationMembers,
  getMyOrganizations,
  getOrganizationById,
  getOrganizationInvitations,
  getOrganizationMemberDetail,
  getOrganizationMembers,
  resendInvitation,
  updateOrganization,
  updateOrganizationMember,
  transferOwnership,
} from "../controllers/organizationController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganizationOwner,
  requireOrganizationOwnerStatusAccess,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateAddMember,
  validateCreateInvitation,
  validateCreateOrganization,
  validateInvitationIdParam,
  validateMemberIdParam,
  validateUpdateMember,
  validateUpdateOrganization,
  validateUpdateOrganizationStatus,
  validateTransferOrganizationOwnership,
} from "../middlewares/organizationValidation.js";

const router = Router();

router.use(protect);

router.get("/", getMyOrganizations);
router.post("/", verifyCsrf, validateCreateOrganization, createOrganization);
router.get("/managed/members", getManagedOrganizationMembers);

router.get("/:id", requireOrganization(), getOrganizationById);
router.patch(
  "/:id",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_SETTINGS_MANAGE),
  validateUpdateOrganization,
  updateOrganization
);
router.patch(
  "/:id/status",
  verifyCsrf,
  validateUpdateOrganizationStatus,
  requireOrganizationOwnerStatusAccess,
  changeOrganizationStatus
);
router.post(
  "/:id/ownership",
  verifyCsrf,
  requireOrganization(),
  requireOrganizationOwner,
  validateTransferOrganizationOwnership,
  transferOwnership
);

router.get(
  "/:id/members",
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_VIEW),
  getOrganizationMembers
);
router.get(
  "/:id/members/:membershipId",
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_VIEW),
  validateMemberIdParam,
  getOrganizationMemberDetail
);
router.post(
  "/:id/members",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  validateAddMember,
  addOrganizationMember
);
router.patch(
  "/:id/members/:membershipId",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  validateUpdateMember,
  updateOrganizationMember
);
router.delete(
  "/:id/members/:membershipId",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  validateMemberIdParam,
  deleteOrganizationMember
);

router.get(
  "/:id/invitations",
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_INVITATIONS_VIEW),
  getOrganizationInvitations
);
router.post(
  "/:id/invitations",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_INVITATIONS_MANAGE),
  validateCreateInvitation,
  createInvitation
);
router.post(
  "/:id/invitations/:invitationId/resend",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_INVITATIONS_MANAGE),
  validateInvitationIdParam,
  resendInvitation
);
router.delete(
  "/:id/invitations/:invitationId",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_INVITATIONS_MANAGE),
  validateInvitationIdParam,
  cancelInvitation
);

export default router;
