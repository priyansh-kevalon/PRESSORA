import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import { getDrawOfficerAssignmentsController } from "../controllers/drawOperationsController.js";
import { protect } from "../middlewares/authMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";

const router = Router();

router.use(protect, requireOrganization());
router.get(
  "/assignments",
  authorizeOrganizationPermissions(PERMISSIONS.DRAW_ASSIGNMENTS_VIEW_OWN),
  getDrawOfficerAssignmentsController
);

export default router;
