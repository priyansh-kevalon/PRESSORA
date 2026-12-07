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
import { PERMISSIONS } from "../config/permissions.js";

const router = Router({ mergeParams: true });

router.use(protect, requireOrganization());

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
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  createPage
);

router.patch(
  "/:pageId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  updatePage
);

router.delete(
  "/:pageId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  deletePage
);

export default router;
