import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  importFromRss,
  importFromUrl,
  importManual,
} from "../controllers/newsImportController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  validateImportManual,
  validateImportRss,
  validateImportUrl,
} from "../middlewares/newsSourceValidation.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { newsIngestionRateLimiter } from "../middlewares/rateLimitMiddleware.js";

const router = Router();

router.use(protect, requireOrganization());

router.post(
  "/url",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.NEWS_IMPORT),
  newsIngestionRateLimiter,
  validateImportUrl,
  importFromUrl
);

router.post(
  "/rss",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.NEWS_IMPORT),
  newsIngestionRateLimiter,
  validateImportRss,
  importFromRss
);

router.post(
  "/manual",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.NEWS_IMPORT),
  validateImportManual,
  importManual
);

export default router;
