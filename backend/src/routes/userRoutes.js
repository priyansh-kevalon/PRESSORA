import { Router } from "express";
import {
  getEditorialDesk,
  getJournalistWorkspace,
  getMyProfile,
  listUsers,
  updateUserRole,
} from "../controllers/userController.js";
import { USER_ROLES } from "../models/User.js";
import { protect } from "../middlewares/authMiddleware.js";
import { authorizeRoles } from "../middlewares/roleMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import { validateRoleUpdate } from "../middlewares/validationMiddleware.js";

const router = Router();

router.use(protect);

router.get("/me", getMyProfile);
router.get(
  "/journalist-workspace",
  authorizeRoles(USER_ROLES.JOURNALIST, USER_ROLES.EDITOR, USER_ROLES.ADMIN),
  getJournalistWorkspace
);
router.get(
  "/editorial-desk",
  authorizeRoles(USER_ROLES.EDITOR, USER_ROLES.ADMIN),
  getEditorialDesk
);
router.get("/", authorizeRoles(USER_ROLES.ADMIN), listUsers);
router.patch(
  "/:id/role",
  verifyCsrf,
  authorizeRoles(USER_ROLES.ADMIN),
  validateRoleUpdate,
  updateUserRole
);

export default router;
