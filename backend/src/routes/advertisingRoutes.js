import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  createAdvertisingCampaignController,
  createAdvertisingInventoryController,
  getAdvertisingDashboardController,
  updateAdvertisingCampaignStatusController,
  updateAdvertisingInventoryController,
} from "../controllers/advertisingController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";

const router = Router();

router.use(protect, requireOrganization());

router.get(
  "/dashboard",
  authorizeOrganizationPermissions(PERMISSIONS.ADVERTISING_VIEW),
  getAdvertisingDashboardController
);
router.post(
  "/inventory",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ADVERTISING_INVENTORY_MANAGE),
  createAdvertisingInventoryController
);
router.patch(
  "/inventory/:inventoryId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ADVERTISING_INVENTORY_MANAGE),
  updateAdvertisingInventoryController
);
router.post(
  "/inventory/:inventoryId/campaigns",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ADVERTISING_CAMPAIGNS_MANAGE),
  createAdvertisingCampaignController
);
router.patch(
  "/inventory/:inventoryId/campaigns/:campaignId/status",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ADVERTISING_CAMPAIGNS_MANAGE),
  updateAdvertisingCampaignStatusController
);

export default router;
