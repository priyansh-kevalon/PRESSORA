import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import { extractArticleFromUrl } from "../controllers/scraperController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  aiRateLimiter,
  newsIngestionRateLimiter,
} from "../middlewares/rateLimitMiddleware.js";
import { validateExtractUrl } from "../middlewares/scraperValidation.js";

const router = Router();

router.use(protect, requireOrganization());

router.post(
  "/extract-url",
  verifyCsrf,
  authorizeOrganizationPermissions(
    PERMISSIONS.NEWS_IMPORT,
    PERMISSIONS.AI_NEWSROOM_USE,
    PERMISSIONS.ARTICLES_CREATE
  ),
  newsIngestionRateLimiter,
  aiRateLimiter,
  validateExtractUrl,
  extractArticleFromUrl
);

export default router;
