import { Router } from "express";
import {
  addOrganizationMember,
  createOrganization,
  getMyOrganizations,
  getOrganizationById,
  getOrganizationMembers,
  updateOrganization,
  updateOrganizationMember,
} from "../controllers/organizationController.js";
import { USER_ROLES } from "../models/User.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationRoles,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateAddMember,
  validateCreateOrganization,
  validateUpdateMember,
  validateUpdateOrganization,
} from "../middlewares/organizationValidation.js";

const router = Router();

router.use(protect);

router.get("/", getMyOrganizations);
router.post("/", verifyCsrf, validateCreateOrganization, createOrganization);

router.get("/:id", requireOrganization(), getOrganizationById);
router.patch(
  "/:id",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationRoles(USER_ROLES.ADMIN),
  validateUpdateOrganization,
  updateOrganization
);

router.get(
  "/:id/members",
  requireOrganization(),
  authorizeOrganizationRoles(USER_ROLES.ADMIN, USER_ROLES.EDITOR),
  getOrganizationMembers
);
router.post(
  "/:id/members",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationRoles(USER_ROLES.ADMIN),
  validateAddMember,
  addOrganizationMember
);
router.patch(
  "/:id/members/:membershipId",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationRoles(USER_ROLES.ADMIN),
  validateUpdateMember,
  updateOrganizationMember
);

export default router;
