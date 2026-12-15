import { Router } from "express";
import {
  getEditorialDesk,
  getJournalistWorkspace,
  getMyDetailedProfile,
  getMyProfile,
  listUsers,
  updateMyProfile,
  updateUserRole,
} from "../controllers/userController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import { validateRoleUpdate } from "../middlewares/validationMiddleware.js";
import { validateProfileUpdate } from "../middlewares/organizationValidation.js";

const router = Router();

router.use(protect);

router.get("/me", getMyProfile);
router.get("/me/profile", getMyDetailedProfile);
router.patch("/me/profile", verifyCsrf, validateProfileUpdate, updateMyProfile);

router.get(
  "/journalist-workspace",
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_CREATE),
  getJournalistWorkspace
);
router.get(
  "/editorial-desk",
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_REVIEW),
  getEditorialDesk
);
router.get(
  "/",
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  listUsers
);
router.patch(
  "/:userId/role",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ORG_MEMBERS_MANAGE),
  validateRoleUpdate,
  updateUserRole
);

export default router;
