import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  createAdvertisingCampaign,
  createAdvertisingInventory,
  getAdvertisingDashboard,
  updateAdvertisingCampaignStatus,
  updateAdvertisingInventory,
} from "../services/advertisingService.js";

export const getAdvertisingDashboardController = asyncHandler(async (req, res) => {
  const data = await getAdvertisingDashboard({
    organizationId: req.organization._id,
  });
  res.status(200).json(new ApiResponse(200, data, "Advertising dashboard loaded."));
});

export const createAdvertisingInventoryController = asyncHandler(async (req, res) => {
  const inventory = await createAdvertisingInventory({
    organizationId: req.organization._id,
    actorId: req.user._id,
    role: req.membership.role,
    payload: req.body,
  });
  res.status(201).json(new ApiResponse(201, { inventory }, "Inventory created."));
});

export const updateAdvertisingInventoryController = asyncHandler(async (req, res) => {
  const inventory = await updateAdvertisingInventory({
    organizationId: req.organization._id,
    actorId: req.user._id,
    role: req.membership.role,
    inventoryId: req.params.inventoryId,
    payload: req.body,
  });
  res.status(200).json(new ApiResponse(200, { inventory }, "Inventory updated."));
});

export const createAdvertisingCampaignController = asyncHandler(async (req, res) => {
  const result = await createAdvertisingCampaign({
    organizationId: req.organization._id,
    actorId: req.user._id,
    role: req.membership.role,
    inventoryId: req.params.inventoryId,
    payload: req.body,
  });
  res.status(201).json(new ApiResponse(201, result, "Campaign booked."));
});

export const updateAdvertisingCampaignStatusController = asyncHandler(async (req, res) => {
  const result = await updateAdvertisingCampaignStatus({
    organizationId: req.organization._id,
    actorId: req.user._id,
    role: req.membership.role,
    inventoryId: req.params.inventoryId,
    campaignId: req.params.campaignId,
    status: req.body.status,
    expectedVersion: req.body.expectedVersion,
  });
  res.status(200).json(new ApiResponse(200, result, "Campaign status updated."));
});
