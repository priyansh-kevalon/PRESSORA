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
import { LEGACY_ORG_ROLES, ORG_ROLE_KEYS } from "../config/roles.js";
import ApiError from "../utils/ApiError.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { attachScopedPanelAccess } from "../middlewares/scopedResourceMiddleware.js";
import {
  validateArticleStatusUpdate,
  validateCreateArticle,
} from "../middlewares/organizationValidation.js";

const router = Router();

router.use(protect);

const DASHBOARD_READ_ROLES = new Set([
  ...LEGACY_ORG_ROLES,
  ORG_ROLE_KEYS.STATE_MANAGER,
  ORG_ROLE_KEYS.EDITION_MANAGER,
  ORG_ROLE_KEYS.CHIEF_EDITOR,
  ORG_ROLE_KEYS.REPORTER,
  ORG_ROLE_KEYS.DESIGNER,
  ORG_ROLE_KEYS.PREPRESS_OPERATOR,
]);

/**
 * Dashboard reads remain available to legacy roles with unchanged behavior and
 * to the two implemented scoped-panel roles with per-request scope filters.
 * All other organization roles are denied by default.
 */
const requireDashboardReadRole = (req, _res, next) => {
  if (!req.membership) return next();
  if (!DASHBOARD_READ_ROLES.has(req.membership.role)) {
    return next(
      new ApiError(403, "Your organization role cannot access dashboard data.")
    );
  }
  return next();
};

router.get(
  "/overview",
  requireOrganization({ allowEmptyFallback: true }),
  requireDashboardReadRole,
  attachScopedPanelAccess,
  getDashboardOverview
);
router.get(
  "/recent-articles",
  requireOrganization({ allowEmptyFallback: true }),
  requireDashboardReadRole,
  attachScopedPanelAccess,
  getRecentArticles
);
router.get(
  "/activity",
  requireOrganization({ allowEmptyFallback: true }),
  requireDashboardReadRole,
  attachScopedPanelAccess,
  getDashboardActivity
);
router.get(
  "/workflow",
  requireOrganization({ allowEmptyFallback: true }),
  requireDashboardReadRole,
  attachScopedPanelAccess,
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
