import mongoose from "mongoose";

export const EDITION_STATUSES = Object.freeze({
  DRAFT: "Draft",
  IN_PROGRESS: "In Progress",
  READY_FOR_REVIEW: "Ready for Review",
  APPROVED: "Approved",
  SCHEDULED: "Scheduled",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
});

const selectedArticleSchema = new mongoose.Schema(
  {
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      required: true,
    },
    order: {
      type: Number,
      required: true,
      min: 0,
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const editionSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    newspaper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Newspaper",
      required: [true, "Newspaper is required"],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Edition name is required"],
      trim: true,
      minlength: [2, "Edition name must be at least 2 characters"],
      maxlength: [150, "Edition name cannot exceed 150 characters"],
    },
    editionCode: {
      type: String,
      required: [true, "Edition code is required"],
      uppercase: true,
      trim: true,
      minlength: [2, "Edition code must be at least 2 characters"],
      maxlength: [40, "Edition code cannot exceed 40 characters"],
      match: [
        /^[A-Z0-9][A-Z0-9_-]*$/,
        "Edition code may only contain uppercase letters, numbers, hyphens, and underscores",
      ],
    },
    publicationDate: {
      type: Date,
      required: [true, "Publication date is required"],
      index: true,
    },
    language: {
      type: String,
      required: [true, "Language is required"],
      default: "English",
      trim: true,
      maxlength: [60, "Language cannot exceed 60 characters"],
    },
    languageCode: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
      maxlength: [20, "Language code cannot exceed 20 characters"],
    },
    region: {
      type: String,
      default: "National",
      trim: true,
      maxlength: [100, "Region cannot exceed 100 characters"],
    },
    distribution: {
      state: { type: String, default: "", trim: true, maxlength: 120 },
      district: { type: String, default: "", trim: true, maxlength: 120 },
      city: { type: String, default: "", trim: true, maxlength: 120 },
      areaLabel: { type: String, default: "", trim: true, maxlength: 160 },
    },
    timezone: {
      type: String,
      required: [true, "Timezone is required"],
      default: "UTC",
      trim: true,
      maxlength: [80, "Timezone cannot exceed 80 characters"],
    },
    categories: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "NewspaperCategory",
        },
      ],
      default: [],
    },
    status: {
      type: String,
      enum: Object.values(EDITION_STATUSES),
      default: EDITION_STATUSES.DRAFT,
      index: true,
    },
    selectedArticles: {
      type: [selectedArticleSchema],
      default: [],
    },
    pageCount: {
      type: Number,
      default: 8,
      min: [1, "Page count must be at least 1"],
      max: [500, "Page count cannot exceed 500"],
    },
    scheduledAt: {
      type: Date,
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator is required"],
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

editionSchema.index({ newspaper: 1, editionCode: 1 }, { unique: true });
editionSchema.index({ organization: 1, publicationDate: -1 });

const Edition = mongoose.model("Edition", editionSchema);

export default Edition;
