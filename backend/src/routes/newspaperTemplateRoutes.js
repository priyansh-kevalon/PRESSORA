import express from "express";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { PERMISSIONS } from "../config/permissions.js";
import {
  getTemplatesController,
  getTemplateController,
  createTemplateController,
  updateTemplateController,
  duplicateTemplateController,
  deleteTemplateController,
} from "../controllers/newspaperTemplateController.js";
import {
  attachScopedPanelAccess,
  denyScopedTemplateMutation,
  requireScopedTemplateAccess,
} from "../middlewares/scopedResourceMiddleware.js";

const router = express.Router();

router.use(protect, verifyCsrf, requireOrganization(), attachScopedPanelAccess);

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  requireScopedTemplateAccess,
  getTemplatesController
);

router.get(
  "/:templateId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  requireScopedTemplateAccess,
  getTemplateController
);

router.post(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  denyScopedTemplateMutation,
  createTemplateController
);

router.patch(
  "/:templateId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  denyScopedTemplateMutation,
  updateTemplateController
);

router.post(
  "/:templateId/duplicate",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  denyScopedTemplateMutation,
  duplicateTemplateController
);

router.delete(
  "/:templateId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  denyScopedTemplateMutation,
  deleteTemplateController
);

export default router;
