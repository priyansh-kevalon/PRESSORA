import { Router } from "express";
import {
  deletePlatformAdmin,
  exportPlatformAuditLogs,
  getPlatformAccess,
  getPlatformAccounts,
  getPlatformAuditLogs,
  getPlatformDashboard,
  getPlatformOrganizations,
  patchPlatformOrganizationStatus,
  postPlatformAdmin,
} from "../controllers/platformSuperAdminController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import { requirePlatformSuperAdmin } from "../middlewares/platformSuperAdminMiddleware.js";

const router = Router();

router.use(protect, requirePlatformSuperAdmin);

router.get("/access", getPlatformAccess);
router.get("/dashboard", getPlatformDashboard);
router.get("/organizations", getPlatformOrganizations);
router.patch(
  "/organizations/:organizationId/status",
  verifyCsrf,
  patchPlatformOrganizationStatus
);
router.get("/accounts", getPlatformAccounts);
router.post("/admins", verifyCsrf, postPlatformAdmin);
router.delete("/admins/:userId", verifyCsrf, deletePlatformAdmin);
router.get("/audit-logs", getPlatformAuditLogs);
router.get("/audit-logs/export", exportPlatformAuditLogs);

export default router;
