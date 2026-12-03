import mongoose from "mongoose";

export const CLAIM_CATEGORIES = Object.freeze({
  STATISTIC: "statistic",
  QUOTE: "quote",
  EVENT: "event",
  POLICY: "policy",
  ATTRIBUTION: "attribution",
  OTHER: "other",
});

export const CLAIM_AI_STATUSES = Object.freeze({
  NOT_EVALUATED: "not_evaluated",
  SUPPORTED: "supported",
  PARTIALLY_SUPPORTED: "partially_supported",
  UNVERIFIED: "unverified",
  CONTRADICTED: "contradicted",
  INCONCLUSIVE: "inconclusive",
});

export const CLAIM_HUMAN_STATUSES = Object.freeze({
  PENDING: "pending",
  VERIFIED: "verified",
  PARTIALLY_SUPPORTED: "partially_supported",
  CONTRADICTED: "contradicted",
  UNVERIFIED: "unverified",
  INCONCLUSIVE: "inconclusive",
});

const articleClaimSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    report: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VerificationReport",
      required: [true, "Verification report is required"],
      index: true,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      required: [true, "Article is required"],
      index: true,
    },
    claimIndex: {
      type: Number,
      default: 0,
      min: [0, "Claim index cannot be negative"],
    },
    claimText: {
      type: String,
      required: [true, "Claim text is required"],
      trim: true,
      minlength: [3, "Claim text must be at least 3 characters"],
      maxlength: [1000, "Claim text cannot exceed 1000 characters"],
    },
    claimCategory: {
      type: String,
      enum: Object.values(CLAIM_CATEGORIES),
      default: CLAIM_CATEGORIES.OTHER,
      index: true,
    },
    sourceSentence: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1500, "Source sentence cannot exceed 1500 characters"],
    },
    importance: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "medium",
    },
    extractionStatus: {
      type: String,
      enum: ["extracted", "deduplicated", "manual"],
      default: "extracted",
    },
    aiStatus: {
      type: String,
      enum: Object.values(CLAIM_AI_STATUSES),
      default: CLAIM_AI_STATUSES.NOT_EVALUATED,
      index: true,
    },
    aiConfidence: {
      type: Number,
      default: null,
      min: [0, "AI confidence cannot be negative"],
      max: [100, "AI confidence cannot exceed 100"],
    },
    aiRationale: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "AI rationale cannot exceed 1000 characters"],
    },
    missingInformation: {
      type: [String],
      default: [],
    },
    limitations: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Limitations cannot exceed 600 characters"],
    },
    humanStatus: {
      type: String,
      enum: Object.values(CLAIM_HUMAN_STATUSES),
      default: CLAIM_HUMAN_STATUSES.PENDING,
      index: true,
    },
    humanNotes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Human notes cannot exceed 1000 characters"],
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
    assessmentConflictWithHuman: {
      type: Boolean,
      default: false,
    },
    conflictingClaimIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "ArticleClaim",
      default: [],
    },
    evidenceRefs: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "VerificationEvidence",
      default: [],
    },
    supportingEvidenceRefs: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "VerificationEvidence",
      default: [],
    },
    contradictingEvidenceRefs: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "VerificationEvidence",
      default: [],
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

articleClaimSchema.index({ organization: 1, report: 1, claimIndex: 1 });
articleClaimSchema.index({
  organization: 1,
  article: 1,
  humanStatus: 1,
  createdAt: -1,
});
articleClaimSchema.index({ organization: 1, report: 1, aiStatus: 1 });

const ArticleClaim = mongoose.model("ArticleClaim", articleClaimSchema);

export default ArticleClaim;
