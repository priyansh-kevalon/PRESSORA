import { authApiClient } from "./apiClient.js";

export const fetchAdvertisingDashboard = () =>
  authApiClient.get("/advertising/dashboard");

export const createAdvertisingInventory = (payload) =>
  authApiClient.post("/advertising/inventory", payload);

export const updateAdvertisingInventory = (inventoryId, payload) =>
  authApiClient.patch(`/advertising/inventory/${inventoryId}`, payload);

export const createAdvertisingCampaign = (inventoryId, payload) =>
  authApiClient.post(`/advertising/inventory/${inventoryId}/campaigns`, payload);

export const updateAdvertisingCampaignStatus = (
  inventoryId,
  campaignId,
  status,
  expectedVersion
) =>
  authApiClient.patch(
    `/advertising/inventory/${inventoryId}/campaigns/${campaignId}/status`,
    { status, expectedVersion }
  );
