import mongoose from "mongoose";

export const NEWS_SOURCE_TYPES = Object.freeze({
  RSS: "rss",
  ATOM: "atom",
  GOVERNMENT: "government",
  TRUSTED_WEBSITE: "trusted_website",
  LOCAL: "local",
  MANUAL_URL: "manual_url",
  MANUAL_ENTRY: "manual_entry",
});

export const SOURCE_RELIABILITY_RATINGS = Object.freeze({
  TRUSTED: "trusted",
  PENDING: "pending",
  UNRELIABLE: "unreliable",
});

export const SOURCE_FETCH_STATUSES = Object.freeze({
  IDLE: "idle",
  SUCCESS: "success",
  PARTIAL: "partial",
  FAILED: "failed",
});

export const SCRAPE_MODES = Object.freeze({
  DISABLED: "disabled",
  WEBSITE_DISCOVERY: "website_discovery",
});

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

const newsSourceSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Source name is required"],
      trim: true,
      minlength: [2, "Source name must be at least 2 characters"],
      maxlength: [160, "Source name cannot exceed 160 characters"],
    },
    sourceType: {
      type: String,
      enum: Object.values(NEWS_SOURCE_TYPES),
      default: NEWS_SOURCE_TYPES.RSS,
      index: true,
    },
    websiteUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Website URL cannot exceed 500 characters"],
    },
    feedUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Feed URL cannot exceed 500 characters"],
    },
    normalizedFeedUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Normalized feed URL cannot exceed 500 characters"],
    },
    category: {
      type: String,
      default: "General",
      trim: true,
      maxlength: [60, "Category cannot exceed 60 characters"],
    },
    language: {
      type: String,
      default: "English",
      trim: true,
      maxlength: [60, "Language cannot exceed 60 characters"],
    },
    location: {
      type: locationSchema,
      default: () => ({}),
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Description cannot exceed 1000 characters"],
    },
    reliabilityRating: {
      type: String,
      enum: Object.values(SOURCE_RELIABILITY_RATINGS),
      default: SOURCE_RELIABILITY_RATINGS.PENDING,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(SOURCE_RELIABILITY_RATINGS),
      default: SOURCE_RELIABILITY_RATINGS.PENDING,
    },
    verificationNotes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Verification notes cannot exceed 1000 characters"],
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
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    autoFetchEnabled: {
      type: Boolean,
      default: true,
    },
    fetchIntervalMinutes: {
      type: Number,
      default: 60,
      min: [5, "Fetch interval must be at least 5 minutes"],
      max: [10080, "Fetch interval cannot exceed 7 days"],
    },
    lastFetchAt: {
      type: Date,
      default: null,
    },
    nextFetchAt: {
      type: Date,
      default: () => new Date(),
      index: true,
    },
    lastFetchStatus: {
      type: String,
      enum: Object.values(SOURCE_FETCH_STATUSES),
      default: SOURCE_FETCH_STATUSES.IDLE,
    },
    lastError: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Last error cannot exceed 600 characters"],
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },
    successCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    failureCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalCollectedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFetching: {
      type: Boolean,
      default: false,
    },
    fetchLockUntil: {
      type: Date,
      default: null,
    },
    fetchLockOwner: {
      type: String,
      default: "",
      trim: true,
    },
    // Batch 3B (config only): website-scraping controls. No runtime scraper/scheduler in 3B.
    scrapingEnabled: {
      type: Boolean,
      default: false,
      index: true,
    },
    scrapeMode: {
      type: String,
      enum: Object.values(SCRAPE_MODES),
      default: SCRAPE_MODES.DISABLED,
    },
    scrapeIntervalMinutes: {
      type: Number,
      default: 360,
      min: [30, "Scrape interval must be at least 30 minutes"],
      max: [10080, "Scrape interval cannot exceed 7 days"],
    },
    scrapeMaxPagesPerRun: {
      type: Number,
      default: 1,
      min: [1, "Scrape max pages per run must be at least 1"],
      max: [5, "Scrape max pages per run cannot exceed 5"],
    },
    scrapeMaxArticleCandidatesPerRun: {
      type: Number,
      default: 20,
      min: [1, "Scrape max article candidates must be at least 1"],
      max: [40, "Scrape max article candidates cannot exceed 40"],
    },
    scrapeUseSitemap: {
      type: Boolean,
      default: true,
    },
    scrapeUseHomepage: {
      type: Boolean,
      default: true,
    },
    scrapeDraftAuthor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    lastScrapeAt: {
      type: Date,
      default: null,
    },
    nextScrapeAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastScrapeStatus: {
      type: String,
      enum: Object.values(SOURCE_FETCH_STATUSES),
      default: SOURCE_FETCH_STATUSES.IDLE,
    },
    lastScrapeError: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Last scrape error cannot exceed 600 characters"],
    },
    consecutiveScrapeFailures: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Capped exponential backoff config for Batch 3C (config/state only in 3B).
    scrapeBackoffBaseMinutes: {
      type: Number,
      default: 30,
      min: [1, "Scrape backoff base must be at least 1 minute"],
      max: [1440, "Scrape backoff base cannot exceed 1440 minutes"],
    },
    scrapeBackoffMaxMinutes: {
      type: Number,
      default: 1440,
      min: [1, "Scrape backoff max must be at least 1 minute"],
      max: [10080, "Scrape backoff max cannot exceed 7 days"],
    },
    scrapeBackoffUntil: {
      type: Date,
      default: null,
    },
    // Independent scrape lease (must not collide with RSS fetch lease fields).
    isScraping: {
      type: Boolean,
      default: false,
    },
    scrapeLockUntil: {
      type: Date,
      default: null,
    },
    scrapeLockOwner: {
      type: String,
      default: "",
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator is required"],
    },
    updatedBy: {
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
        delete ret.fetchLockOwner;
        delete ret.scrapeLockOwner;
        return ret;
      },
    },
  }
);

newsSourceSchema.index({ organization: 1, isActive: 1, createdAt: -1 });
newsSourceSchema.index(
  { organization: 1, normalizedFeedUrl: 1 },
  {
    unique: true,
    partialFilterExpression: {
      normalizedFeedUrl: { $type: "string", $gt: "" },
    },
  }
);
newsSourceSchema.index({ isActive: 1, autoFetchEnabled: 1, nextFetchAt: 1 });
newsSourceSchema.index({
  isActive: 1,
  scrapingEnabled: 1,
  nextScrapeAt: 1,
  isScraping: 1,
});

const NewsSource = mongoose.model("NewsSource", newsSourceSchema);

export default NewsSource;
