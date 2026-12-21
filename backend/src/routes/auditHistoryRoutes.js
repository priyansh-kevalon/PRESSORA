import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  getAuditHistoryController,
  getAuditReportController,
} from "../controllers/auditHistoryController.js";
import { protect } from "../middlewares/authMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";

const router = Router();

router.use(protect, requireOrganization());
router.get(
  "/history",
  authorizeOrganizationPermissions(PERMISSIONS.AUDIT_HISTORY_VIEW),
  getAuditHistoryController
);
router.get(
  "/report",
  authorizeOrganizationPermissions(PERMISSIONS.AUDIT_HISTORY_VIEW),
  getAuditReportController
);

export default router;
