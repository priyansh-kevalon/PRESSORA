import mongoose from "mongoose";

export const FETCH_TRIGGER_TYPES = Object.freeze({
  SCHEDULER: "scheduler",
  MANUAL: "manual",
  TEST: "test",
});

export const FETCH_HISTORY_STATUSES = Object.freeze({
  SUCCESS: "success",
  PARTIAL: "partial",
  FAILED: "failed",
});

const newsFetchHistorySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    source: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewsSource",
      required: [true, "Source is required"],
      index: true,
    },
    triggeredBy: {
      type: String,
      enum: Object.values(FETCH_TRIGGER_TYPES),
      default: FETCH_TRIGGER_TYPES.MANUAL,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(FETCH_HISTORY_STATUSES),
      required: true,
    },
    itemsFound: {
      type: Number,
      default: 0,
      min: 0,
    },
    itemsImported: {
      type: Number,
      default: 0,
      min: 0,
    },
    duplicatesSkipped: {
      type: Number,
      default: 0,
      min: 0,
    },
    durationMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    errorMessage: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Error message cannot exceed 600 characters"],
    },
    retryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    finishedAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

newsFetchHistorySchema.index({ organization: 1, createdAt: -1 });
newsFetchHistorySchema.index({ organization: 1, source: 1, createdAt: -1 });

const NewsFetchHistory = mongoose.model(
  "NewsFetchHistory",
  newsFetchHistorySchema
);

export default NewsFetchHistory;
