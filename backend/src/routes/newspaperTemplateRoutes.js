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

const router = express.Router();

router.use(protect, verifyCsrf, requireOrganization());

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  getTemplatesController
);

router.get(
  "/:templateId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  getTemplateController
);

router.post(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  createTemplateController
);

router.patch(
  "/:templateId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  updateTemplateController
);

router.post(
  "/:templateId/duplicate",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  duplicateTemplateController
);

router.delete(
  "/:templateId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  deleteTemplateController
);

export default router;
