import { Router } from "express";
import {
  createDashboardArticle,
  getDashboardActivity,
  getDashboardOverview,
  getDashboardWorkflow,
  getRecentArticles,
  updateDashboardArticleStatus,
} from "../controllers/dashboardController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateArticleStatusUpdate,
  validateCreateArticle,
} from "../middlewares/organizationValidation.js";

const router = Router();

router.use(protect);

router.get(
  "/overview",
  requireOrganization({ allowEmptyFallback: true }),
  getDashboardOverview
);
router.get(
  "/recent-articles",
  requireOrganization({ allowEmptyFallback: true }),
  getRecentArticles
);
router.get(
  "/activity",
  requireOrganization({ allowEmptyFallback: true }),
  getDashboardActivity
);
router.get(
  "/workflow",
  requireOrganization({ allowEmptyFallback: true }),
  getDashboardWorkflow
);

router.post(
  "/articles",
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_CREATE),
  validateCreateArticle,
  createDashboardArticle
);
router.patch(
  "/articles/:articleId/status",
  verifyCsrf,
  requireOrganization(),
  validateArticleStatusUpdate,
  updateDashboardArticleStatus
);

export default router;
