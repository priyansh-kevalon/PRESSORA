import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import AdvertisingInventory, {
  ADVERTISING_BOOKING_STATUSES,
  ADVERTISING_PLACEMENTS,
} from "../models/AdvertisingInventory.js";
import Newspaper from "../models/Newspaper.js";
import { roleHasPermission, PERMISSIONS } from "../config/permissions.js";

const parseDateOnly = (value, label) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, `${label} must use YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, `${label} is not a valid calendar date.`);
  }
  return parsed;
};

const requirePermission = (role, permission) => {
  if (!roleHasPermission(role, permission)) {
    throw new ApiError(403, "You do not have permission to manage advertising.");
  }
};

const parseSlots = (value) => {
  const slots = Number(value);
  if (!Number.isInteger(slots) || slots < 1 || slots > 1000) {
    throw new ApiError(400, "Slots must be an integer between 1 and 1000.");
  }
  return slots;
};

const assertDateRange = (startsOn, endsOn, label = "Date range") => {
  if (endsOn < startsOn) throw new ApiError(400, `${label} end must be on or after its start.`);
};

const loadInventory = async (organizationId, inventoryId) => {
  if (!mongoose.Types.ObjectId.isValid(String(inventoryId || ""))) {
    throw new ApiError(400, "Inventory ID is invalid.");
  }
  const inventory = await AdvertisingInventory.findOne({
    _id: inventoryId,
    organization: organizationId,
  }).populate("newspaper", "name slug");
  if (!inventory) throw new ApiError(404, "Advertising inventory item not found.");
  return inventory;
};

export const getAdvertisingDashboard = async ({ organizationId }) => {
  const inventory = await AdvertisingInventory.find({ organization: organizationId })
    .populate("newspaper", "name slug")
    .sort({ startsOn: 1, createdAt: -1 })
    .limit(200)
    .lean();
  const campaigns = inventory.flatMap((item) =>
    (item.bookings || []).map((booking) => ({
      ...booking,
      inventoryId: item._id,
      newspaper: item.newspaper,
      placement: item.placement,
      inventoryLabel: item.label,
      inventoryCapacity: item.capacity,
      inventoryReservedSlots: item.reservedSlots,
    }))
  );
  const activeCampaigns = campaigns.filter((item) =>
    ["booked", "active"].includes(item.status)
  ).length;
  const summary = {
    inventoryItems: inventory.length,
    totalCapacity: inventory.reduce((sum, item) => sum + item.capacity, 0),
    reservedSlots: inventory.reduce((sum, item) => sum + item.reservedSlots, 0),
    campaigns: campaigns.length,
    activeCampaigns,
    completedCampaigns: campaigns.filter((item) => item.status === "completed").length,
  };
  return { inventory, campaigns, summary };
};

export const createAdvertisingInventory = async ({
  organizationId,
  actorId,
  role,
  payload,
}) => {
  requirePermission(role, PERMISSIONS.ADVERTISING_INVENTORY_MANAGE);
  const newspaperId = String(payload.newspaperId || "");
  if (!mongoose.Types.ObjectId.isValid(newspaperId)) {
    throw new ApiError(400, "A valid publication is required.");
  }
  const newspaper = await Newspaper.findOne({
    _id: newspaperId,
    organization: organizationId,
  }).select("_id");
  if (!newspaper) throw new ApiError(404, "Publication not found in this organization.");

  const placement = String(payload.placement || "");
  if (!ADVERTISING_PLACEMENTS.includes(placement)) {
    throw new ApiError(400, "Choose a supported advertising placement.");
  }
  const label = String(payload.label || "").trim();
  if (label.length < 2 || label.length > 100) {
    throw new ApiError(400, "Inventory label must be between 2 and 100 characters.");
  }
  const startsOn = parseDateOnly(payload.startsOn, "Start date");
  const endsOn = parseDateOnly(payload.endsOn, "End date");
  assertDateRange(startsOn, endsOn, "Inventory date range");

  const inventory = await AdvertisingInventory.create({
    organization: organizationId,
    newspaper: newspaper._id,
    placement,
    label,
    startsOn,
    endsOn,
    capacity: parseSlots(payload.capacity),
    createdBy: actorId,
  });
  return AdvertisingInventory.findById(inventory._id).populate("newspaper", "name slug");
};

export const createAdvertisingCampaign = async ({
  organizationId,
  actorId,
  role,
  inventoryId,
  payload,
}) => {
  requirePermission(role, PERMISSIONS.ADVERTISING_CAMPAIGNS_MANAGE);
  const inventory = await loadInventory(organizationId, inventoryId);
  if (!inventory.isActive) throw new ApiError(409, "This inventory item is inactive.");

  const advertiserName = String(payload.advertiserName || "").trim();
  const title = String(payload.title || "").trim();
  const summary = String(payload.summary || "").trim();
  if (advertiserName.length < 2 || advertiserName.length > 120) {
    throw new ApiError(400, "Advertiser name must be between 2 and 120 characters.");
  }
  if (title.length < 3 || title.length > 140) {
    throw new ApiError(400, "Campaign title must be between 3 and 140 characters.");
  }
  if (summary.length > 1000) throw new ApiError(400, "Campaign summary is too long.");
  const startsOn = parseDateOnly(payload.startsOn, "Campaign start date");
  const endsOn = parseDateOnly(payload.endsOn, "Campaign end date");
  assertDateRange(startsOn, endsOn, "Campaign date range");
  if (startsOn < inventory.startsOn || endsOn > inventory.endsOn) {
    throw new ApiError(400, "Campaign dates must fall within the selected inventory window.");
  }
  const slots = parseSlots(payload.slots ?? 1);
  const booking = {
    _id: new mongoose.Types.ObjectId(),
    advertiserName,
    title,
    summary,
    startsOn,
    endsOn,
    slots,
    status: "booked",
    bookedBy: actorId,
    statusChangedBy: actorId,
    bookedAt: new Date(),
    version: 0,
  };

  const updatedInventory = await AdvertisingInventory.findOneAndUpdate(
    {
      _id: inventory._id,
      organization: organizationId,
      isActive: true,
      $expr: {
        $lte: [{ $add: ["$reservedSlots", slots] }, "$capacity"],
      },
    },
    {
      $inc: { reservedSlots: slots },
      $push: { bookings: booking },
    },
    { new: true, runValidators: true }
  ).populate("newspaper", "name slug");
  if (!updatedInventory) {
    throw new ApiError(409, "There are not enough available slots for this campaign.");
  }
  return {
    inventory: updatedInventory,
    campaign: updatedInventory.bookings.id(booking._id),
  };
};

export const updateAdvertisingCampaignStatus = async ({
  organizationId,
  actorId,
  role,
  inventoryId,
  campaignId,
  status,
  expectedVersion,
}) => {
  requirePermission(role, PERMISSIONS.ADVERTISING_CAMPAIGNS_MANAGE);
  if (!mongoose.Types.ObjectId.isValid(String(campaignId || ""))) {
    throw new ApiError(400, "Campaign ID is invalid.");
  }
  if (!ADVERTISING_BOOKING_STATUSES.includes(status)) {
    throw new ApiError(400, "Campaign status is invalid.");
  }
  const inventory = await loadInventory(organizationId, inventoryId);
  const campaign = inventory.bookings.id(campaignId);
  if (!campaign) throw new ApiError(404, "Campaign not found in this inventory.");
  if (Number(expectedVersion) !== campaign.version) {
    throw new ApiError(409, "Campaign changed in another session. Refresh and retry.");
  }

  const transitions = {
    booked: ["active", "completed", "cancelled"],
    active: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
  };
  if (!transitions[campaign.status]?.includes(status)) {
    throw new ApiError(409, `Cannot change campaign status from ${campaign.status} to ${status}.`);
  }

  const update = {
    $set: {
      "bookings.$.status": status,
      "bookings.$.statusChangedBy": actorId,
    },
    $inc: { "bookings.$.version": 1 },
  };
  if (status === "cancelled") {
    update.$inc.reservedSlots = -campaign.slots;
  }
  const updated = await AdvertisingInventory.findOneAndUpdate(
    {
      _id: inventory._id,
      organization: organizationId,
      bookings: {
        $elemMatch: {
          _id: campaign._id,
          status: campaign.status,
          version: campaign.version,
        },
      },
      ...(status === "cancelled" ? { reservedSlots: { $gte: campaign.slots } } : {}),
    },
    update,
    { new: true, runValidators: true }
  ).populate("newspaper", "name slug");
  if (!updated) throw new ApiError(409, "Campaign changed in another session. Refresh and retry.");
  return { inventory: updated, campaign: updated.bookings.id(campaignId) };
};

export const updateAdvertisingInventory = async ({
  organizationId,
  actorId,
  role,
  inventoryId,
  payload,
}) => {
  requirePermission(role, PERMISSIONS.ADVERTISING_INVENTORY_MANAGE);
  const inventory = await loadInventory(organizationId, inventoryId);
  const updates = { updatedBy: actorId };
  if (payload.capacity !== undefined) {
    const capacity = parseSlots(payload.capacity);
    if (capacity < inventory.reservedSlots) {
      throw new ApiError(409, "Capacity cannot be lower than already reserved slots.");
    }
    updates.capacity = capacity;
  }
  if (payload.isActive !== undefined) {
    if (typeof payload.isActive !== "boolean") {
      throw new ApiError(400, "isActive must be a boolean.");
    }
    if (!payload.isActive && inventory.reservedSlots > 0) {
      throw new ApiError(409, "Inventory cannot be deactivated while campaign slots are reserved.");
    }
    updates.isActive = payload.isActive;
  }
  if (payload.label !== undefined) {
    const label = String(payload.label || "").trim();
    if (label.length < 2 || label.length > 100) {
      throw new ApiError(400, "Inventory label must be between 2 and 100 characters.");
    }
    updates.label = label;
  }
  if (payload.startsOn !== undefined || payload.endsOn !== undefined) {
    const startsOn = payload.startsOn === undefined
      ? inventory.startsOn
      : parseDateOnly(payload.startsOn, "Start date");
    const endsOn = payload.endsOn === undefined
      ? inventory.endsOn
      : parseDateOnly(payload.endsOn, "End date");
    assertDateRange(startsOn, endsOn, "Inventory date range");
    if (inventory.bookings.some((booking) =>
      booking.status !== "cancelled" &&
      (booking.startsOn < startsOn || booking.endsOn > endsOn)
    )) {
      throw new ApiError(409, "Inventory dates cannot exclude an active campaign.");
    }
    updates.startsOn = startsOn;
    updates.endsOn = endsOn;
  }
  if (payload.isActive === false) {
    const updated = await AdvertisingInventory.findOneAndUpdate(
      {
        _id: inventory._id,
        organization: organizationId,
        reservedSlots: 0,
      },
      { $set: updates },
      { new: true, runValidators: true }
    ).populate("newspaper", "name slug");
    if (!updated) {
      throw new ApiError(409, "Inventory cannot be deactivated while campaign slots are reserved.");
    }
    return updated;
  }
  inventory.set(updates);
  await inventory.save();
  return inventory;
};
