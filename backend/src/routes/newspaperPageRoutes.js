import { Router } from "express";
import {
  getPages,
  getPage,
  createPage,
  updatePage,
  deletePage,
  exportEditionPages,
} from "../controllers/newspaperPageController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import ApiError from "../utils/ApiError.js";
import { roleHasPermission } from "../config/permissions.js";

const authorizePageDesignPermission = (req, _res, next) => {
  const role = req.membership?.role;
  if (
    roleHasPermission(role, PERMISSIONS.EDITIONS_MANAGE) ||
    roleHasPermission(role, PERMISSIONS.ASSIGNED_PAGES_MANAGE)
  ) {
    return next();
  }
  return next(new ApiError(403, "You do not have permission to manage page layouts"));
};
import { PERMISSIONS } from "../config/permissions.js";
import {
  attachScopedPanelAccess,
  requireScopedEditionAccess,
  denyScopedEditionMutation,
} from "../middlewares/scopedResourceMiddleware.js";

const router = Router({ mergeParams: true });

router.use(
  protect,
  requireOrganization(),
  attachScopedPanelAccess,
  requireScopedEditionAccess
);

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  getPages
);

router.get(
  "/export",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  exportEditionPages
);

router.get(
  "/:pageId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  getPage
);

router.post(
  "/",
  verifyCsrf,
  authorizePageDesignPermission,
  denyScopedEditionMutation,
  createPage
);

router.patch(
  "/:pageId",
  verifyCsrf,
  authorizePageDesignPermission,
  denyScopedEditionMutation,
  updatePage
);

router.delete(
  "/:pageId",
  verifyCsrf,
  authorizePageDesignPermission,
  denyScopedEditionMutation,
  deletePage
);

export default router;
