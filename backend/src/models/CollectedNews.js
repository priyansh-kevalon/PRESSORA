import mongoose from "mongoose";

export const COLLECTED_DUPLICATE_STATUSES = Object.freeze({
  UNIQUE: "unique",
  POSSIBLE_DUPLICATE: "possible_duplicate",
  CONFIRMED_DUPLICATE: "confirmed_duplicate",
  REVIEWED_DISTINCT: "reviewed_distinct",
});

export const COLLECTED_VERIFICATION_STATUSES = Object.freeze({
  PENDING: "pending",
  VERIFIED: "verified",
  REJECTED: "rejected",
  NEEDS_REVIEW: "needs_review",
});

export const COLLECTED_IMPORT_METHODS = Object.freeze({
  RSS: "rss",
  ATOM: "atom",
  URL: "url",
  MANUAL: "manual",
});

export const COLLECTED_IMPORT_STATUSES = Object.freeze({
  COLLECTED: "collected",
  DRAFT_CREATED: "draft_created",
  ARCHIVED: "archived",
});

export const COLLECTION_WORK_STATUSES = Object.freeze([
  "submitted",
  "triaged",
  "accepted",
  "rejected",
  "sent_to_newsroom",
]);

const duplicateMatchSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: ["collected", "article"],
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    title: {
      type: String,
      default: "",
      trim: true,
      maxlength: 260,
    },
    similarityScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    reason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 200,
    },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    country: { type: String, default: "", trim: true, maxlength: 80 },
    state: { type: String, default: "", trim: true, maxlength: 80 },
    stateCode: { type: String, default: "", trim: true, uppercase: true, maxlength: 20 },
    district: { type: String, default: "", trim: true, maxlength: 120 },
    districtCode: { type: String, default: "", trim: true, maxlength: 40 },
    city: { type: String, default: "", trim: true, maxlength: 80 },
    label: { type: String, default: "", trim: true, maxlength: 140 },
  },
  { _id: false }
);

const collectedNewsSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    collectionCenter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CollectionCenter",
      default: null,
      index: true,
    },
    collectionStatus: {
      type: String,
      enum: COLLECTION_WORK_STATUSES,
      default: null,
      index: true,
    },
    collectionAssignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    collectionAssignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    collectionAssignedAt: { type: Date, default: null },
    source: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewsSource",
      default: null,
      index: true,
    },
    sourceNameSnapshot: {
      type: String,
      default: "",
      trim: true,
      maxlength: 160,
    },
    sourceTypeSnapshot: {
      type: String,
      default: "",
      trim: true,
      maxlength: 60,
    },
    sourceReliabilitySnapshot: {
      type: String,
      default: "pending",
      trim: true,
      maxlength: 40,
    },
    headline: {
      type: String,
      required: [true, "Headline is required"],
      trim: true,
      minlength: [3, "Headline must be at least 3 characters"],
      maxlength: [260, "Headline cannot exceed 260 characters"],
    },
    excerpt: {
      type: String,
      default: "",
      trim: true,
      maxlength: [2500, "Excerpt cannot exceed 2500 characters"],
    },
    content: {
      type: String,
      default: "",
      trim: true,
      maxlength: [20000, "Content cannot exceed 20000 characters"],
    },
    originalUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Original URL cannot exceed 600 characters"],
    },
    canonicalUrlHash: {
      type: String,
      default: "",
      trim: true,
      maxlength: 128,
    },
    guid: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "GUID cannot exceed 500 characters"],
    },
    publishedAt: {
      type: Date,
      default: null,
      index: true,
    },
    author: {
      type: String,
      default: "",
      trim: true,
      maxlength: [160, "Author cannot exceed 160 characters"],
    },
    imageUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Image URL cannot exceed 600 characters"],
    },
    language: {
      type: String,
      default: "English",
      trim: true,
      maxlength: [60, "Language cannot exceed 60 characters"],
      index: true,
    },
    category: {
      type: String,
      default: "General",
      trim: true,
      maxlength: [60, "Category cannot exceed 60 characters"],
      index: true,
    },
    suggestedCategory: {
      type: String,
      default: "General",
      trim: true,
      maxlength: [60, "Suggested category cannot exceed 60 characters"],
    },
    suggestedKeywords: {
      type: [String],
      default: [],
    },
    location: {
      type: locationSchema,
      default: () => ({}),
    },
    shortSummary: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Short summary cannot exceed 600 characters"],
    },
    aiMetadata: {
      status: {
        type: String,
        enum: ["not_run", "completed", "unavailable", "failed"],
        default: "not_run",
      },
      provider: { type: String, default: "", trim: true },
      model: { type: String, default: "", trim: true },
      suggestedByAi: { type: Boolean, default: false },
      note: { type: String, default: "", trim: true, maxlength: 300 },
    },
    duplicateStatus: {
      type: String,
      enum: Object.values(COLLECTED_DUPLICATE_STATUSES),
      default: COLLECTED_DUPLICATE_STATUSES.UNIQUE,
      index: true,
    },
    duplicateGroupId: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },
    duplicateMatches: {
      type: [duplicateMatchSchema],
      default: [],
    },
    verificationStatus: {
      type: String,
      enum: Object.values(COLLECTED_VERIFICATION_STATUSES),
      default: COLLECTED_VERIFICATION_STATUSES.PENDING,
      index: true,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verificationNotes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Verification notes cannot exceed 600 characters"],
    },
    importMethod: {
      type: String,
      enum: Object.values(COLLECTED_IMPORT_METHODS),
      default: COLLECTED_IMPORT_METHODS.RSS,
    },
    importStatus: {
      type: String,
      enum: Object.values(COLLECTED_IMPORT_STATUSES),
      default: COLLECTED_IMPORT_STATUSES.COLLECTED,
      index: true,
    },
    linkedArticle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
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

collectedNewsSchema.index({ organization: 1, createdAt: -1 });
collectedNewsSchema.index({
  organization: 1,
  collectionCenter: 1,
  collectionStatus: 1,
  createdAt: -1,
});
collectedNewsSchema.index(
  { organization: 1, canonicalUrlHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      canonicalUrlHash: { $type: "string", $gt: "" },
    },
  }
);
collectedNewsSchema.index(
  { organization: 1, source: 1, guid: 1 },
  {
    unique: true,
    partialFilterExpression: {
      guid: { $type: "string", $gt: "" },
      source: { $type: "objectId" },
    },
  }
);
collectedNewsSchema.index({
  organization: 1,
  category: 1,
  language: 1,
  verificationStatus: 1,
  importStatus: 1,
});

const CollectedNews = mongoose.model("CollectedNews", collectedNewsSchema);

export default CollectedNews;
