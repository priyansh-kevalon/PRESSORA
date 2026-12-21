import mongoose from "mongoose";

export const ADVERTISING_PLACEMENTS = Object.freeze([
  "front_page",
  "inside_page",
  "back_page",
  "classified",
  "digital",
]);

export const ADVERTISING_BOOKING_STATUSES = Object.freeze([
  "booked",
  "active",
  "completed",
  "cancelled",
]);

const advertisingBookingSchema = new mongoose.Schema(
  {
    advertiserName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 140,
    },
    summary: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    startsOn: { type: Date, required: true },
    endsOn: { type: Date, required: true },
    slots: { type: Number, required: true, min: 1, max: 1000 },
    status: {
      type: String,
      enum: ADVERTISING_BOOKING_STATUSES,
      default: "booked",
    },
    bookedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    statusChangedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    bookedAt: { type: Date, default: Date.now },
    version: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

const advertisingInventorySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    newspaper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Newspaper",
      required: true,
      index: true,
    },
    placement: {
      type: String,
      enum: ADVERTISING_PLACEMENTS,
      required: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    startsOn: { type: Date, required: true },
    endsOn: { type: Date, required: true },
    capacity: { type: Number, required: true, min: 1, max: 1000 },
    reservedSlots: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    bookings: { type: [advertisingBookingSchema], default: [] },
  },
  { timestamps: true }
);

advertisingInventorySchema.index(
  { organization: 1, newspaper: 1, placement: 1, label: 1, startsOn: 1, endsOn: 1 },
  { unique: true, name: "uniq_ad_inventory_window" }
);
advertisingInventorySchema.index({ organization: 1, startsOn: 1, endsOn: 1 });

const AdvertisingInventory = mongoose.model(
  "AdvertisingInventory",
  advertisingInventorySchema
);

export default AdvertisingInventory;
