import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  createSource,
  getSourceDetails,
  getSourceFetchHistory,
  getSources,
  getSourcesOverviewStats,
  removeSource,
  testSourceConnection,
  triggerSourceFetchNow,
  updateSource,
  verifySourceReliability,
} from "../controllers/newsSourceController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  validateCreateNewsSource,
  validateSourceHistoryQuery,
  validateSourceIdParam,
  validateUpdateNewsSource,
  validateVerifySourceReliability,
} from "../middlewares/newsSourceValidation.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { newsIngestionRateLimiter } from "../middlewares/rateLimitMiddleware.js";

const router = Router();

router.use(protect, requireOrganization());

router.get(
  "/stats",
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_VIEW),
  getSourcesOverviewStats
);

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_VIEW),
  getSources
);

router.post(
  "/",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_MANAGE),
  validateCreateNewsSource,
  createSource
);

router.get(
  "/:id",
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_VIEW),
  validateSourceIdParam,
  getSourceDetails
);

router.patch(
  "/:id",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_MANAGE),
  validateUpdateNewsSource,
  updateSource
);

router.delete(
  "/:id",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_DELETE),
  validateSourceIdParam,
  removeSource
);

router.post(
  "/:id/test",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_FETCH),
  newsIngestionRateLimiter,
  validateSourceIdParam,
  testSourceConnection
);

router.post(
  "/:id/fetch",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_FETCH),
  newsIngestionRateLimiter,
  validateSourceIdParam,
  triggerSourceFetchNow
);

router.patch(
  "/:id/reliability",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_VERIFY),
  validateVerifySourceReliability,
  verifySourceReliability
);

router.get(
  "/:id/history",
  authorizeOrganizationPermissions(PERMISSIONS.SOURCES_VIEW),
  validateSourceHistoryQuery,
  getSourceFetchHistory
);

export default router;
