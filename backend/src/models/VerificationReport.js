import mongoose from "mongoose";

export const VERIFICATION_TRIGGER_MODES = Object.freeze({
  SYNC: "sync",
  ASYNC: "async",
});

export const VERIFICATION_JOB_STATUSES = Object.freeze({
  QUEUED: "queued",
  RUNNING: "running",
  COMPLETED: "completed",
  PARTIAL: "partial",
  UNAVAILABLE: "unavailable",
  FAILED: "failed",
});

export const VERIFICATION_AI_STATUSES = Object.freeze({
  NOT_RUN: "not_run",
  COMPLETED: "completed",
  UNAVAILABLE: "unavailable",
  FAILED: "failed",
});

export const VERIFICATION_OVERALL_STATUSES = Object.freeze({
  PENDING_REVIEW: "pending_review",
  VERIFIED_BY_HUMAN: "verified_by_human",
  PARTIALLY_VERIFIED: "partially_verified",
  FLAGGED_CONTRADICTIONS: "flagged_contradictions",
  UNVERIFIED: "unverified",
});

export const VERIFICATION_RISK_LEVELS = Object.freeze({
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
  CRITICAL: "critical",
});

export const MEDIA_VERIFICATION_STATUSES = Object.freeze({
  NOT_CHECKED: "not_checked",
  CHECKED: "checked",
  WARNINGS: "warnings",
  FAILED: "failed",
});

const conflictAlertSchema = new mongoose.Schema(
  {
    severity: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    description: {
      type: String,
      required: [true, "Conflict description is required"],
      trim: true,
      maxlength: 500,
    },
    claimIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "ArticleClaim",
      default: [],
    },
    evidenceIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "VerificationEvidence",
      default: [],
    },
  },
  { _id: false }
);

const claimCountsSchema = new mongoose.Schema(
  {
    total: { type: Number, default: 0, min: 0 },
    verified: { type: Number, default: 0, min: 0 },
    supported: { type: Number, default: 0, min: 0 },
    partiallySupported: { type: Number, default: 0, min: 0 },
    contradicted: { type: Number, default: 0, min: 0 },
    unverified: { type: Number, default: 0, min: 0 },
    inconclusive: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const mediaVerificationSummarySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(MEDIA_VERIFICATION_STATUSES),
      default: MEDIA_VERIFICATION_STATUSES.NOT_CHECKED,
    },
    hasFeaturedImage: { type: Boolean, default: false },
    imageUrl: { type: String, default: "", trim: true, maxlength: 600 },
    urlReachable: { type: Boolean, default: null },
    contentType: { type: String, default: "", trim: true, maxlength: 120 },
    attributionPresent: { type: Boolean, default: false },
    warnings: { type: [String], default: [] },
    checkedAt: { type: Date, default: null },
  },
  { _id: false }
);

const verificationReportSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      required: [true, "Article is required"],
      index: true,
    },
    collectedNews: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CollectedNews",
      default: null,
      index: true,
    },
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Triggering user is required"],
    },
    triggerMode: {
      type: String,
      enum: Object.values(VERIFICATION_TRIGGER_MODES),
      default: VERIFICATION_TRIGGER_MODES.SYNC,
    },
    jobStatus: {
      type: String,
      enum: Object.values(VERIFICATION_JOB_STATUSES),
      default: VERIFICATION_JOB_STATUSES.QUEUED,
      index: true,
    },
    lockUntil: {
      type: Date,
      default: null,
      index: true,
    },
    lockOwner: {
      type: String,
      default: "",
      trim: true,
      maxlength: 120,
    },
    leaseEpoch: {
      type: Number,
      default: 0,
      min: [0, "Lease epoch cannot be negative"],
    },
    activeWorkflowSlot: {
      type: Boolean,
      default: undefined,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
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
      min: [0, "Retry count cannot be negative"],
    },
    maxRetries: {
      type: Number,
      default: 2,
      min: [0, "Max retries cannot be negative"],
      max: [5, "Max retries cannot exceed 5"],
    },
    lastFailedAt: {
      type: Date,
      default: null,
    },
    articleSnapshotHash: {
      type: String,
      required: [true, "Article snapshot hash is required"],
      trim: true,
      maxlength: 128,
    },
    aiStatus: {
      type: String,
      enum: Object.values(VERIFICATION_AI_STATUSES),
      default: VERIFICATION_AI_STATUSES.NOT_RUN,
    },
    provider: {
      type: String,
      default: "",
      trim: true,
      maxlength: 80,
    },
    model: {
      type: String,
      default: "",
      trim: true,
      maxlength: 120,
    },
    // AI verification outputs remain strictly advisory; human editorial review is mandatory.
    isAdvisory: {
      type: Boolean,
      default: true,
      immutable: true,
      validate: {
        validator: (value) => value === true,
        message: "VerificationReport must remain advisory (isAdvisory = true).",
      },
    },
    overallStatus: {
      type: String,
      enum: Object.values(VERIFICATION_OVERALL_STATUSES),
      default: VERIFICATION_OVERALL_STATUSES.PENDING_REVIEW,
      index: true,
    },
    riskLevel: {
      type: String,
      enum: Object.values(VERIFICATION_RISK_LEVELS),
      default: VERIFICATION_RISK_LEVELS.MEDIUM,
      index: true,
    },
    rumourRiskScore: {
      type: Number,
      default: 0,
      min: [0, "Rumour risk score cannot be negative"],
      max: [100, "Rumour risk score cannot exceed 100"],
    },
    aiConfidenceScore: {
      type: Number,
      default: null,
      min: [0, "AI confidence score cannot be negative"],
      max: [100, "AI confidence score cannot exceed 100"],
    },
    advisorySummary: {
      type: String,
      default: "",
      trim: true,
      maxlength: [2000, "Advisory summary cannot exceed 2000 characters"],
    },
    claimCounts: {
      type: claimCountsSchema,
      default: () => ({}),
    },
    conflictAlerts: {
      type: [conflictAlertSchema],
      default: [],
    },
    rumourSignals: {
      type: [String],
      default: [],
    },
    mediaVerificationSummary: {
      type: mediaVerificationSummarySchema,
      default: () => ({}),
    },
    deterministicFindings: {
      missingAttribution: { type: Boolean, default: false },
      missingPublicationDate: { type: Boolean, default: false },
      missingLocationDetails: { type: Boolean, default: false },
      missingEvidenceCount: { type: Number, default: 0, min: 0 },
      unresolvedEvidenceCount: { type: Number, default: 0, min: 0 },
      duplicateClaimCount: { type: Number, default: 0, min: 0 },
      inconsistencies: { type: [String], default: [] },
      warnings: { type: [String], default: [] },
      checkedAt: { type: Date, default: null },
    },
    humanReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    humanReviewedAt: {
      type: Date,
      default: null,
    },
    humanDecisionNotes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1500, "Human decision notes cannot exceed 1500 characters"],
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

verificationReportSchema.index({ organization: 1, article: 1, createdAt: -1 });
verificationReportSchema.index(
  { organization: 1, article: 1 },
  {
    unique: true,
    partialFilterExpression: {
      activeWorkflowSlot: true,
      jobStatus: {
        $in: [
          VERIFICATION_JOB_STATUSES.QUEUED,
          VERIFICATION_JOB_STATUSES.RUNNING,
        ],
      },
    },
    name: "uniq_active_verification_report_per_article",
  }
);
verificationReportSchema.index({
  organization: 1,
  overallStatus: 1,
  riskLevel: 1,
  createdAt: -1,
});
verificationReportSchema.index({ organization: 1, jobStatus: 1, lockUntil: 1 });

const VerificationReport = mongoose.model(
  "VerificationReport",
  verificationReportSchema
);

export default VerificationReport;
