import mongoose from "mongoose";

export const EVIDENCE_TYPES = Object.freeze({
  INTERNAL_COLLECTED_NEWS: "internal_collected_news",
  INTERNAL_ARTICLE: "internal_article",
  SOURCE_URL: "source_url",
  EDITOR_SUPPLIED_URL: "editor_supplied_url",
  OFFICIAL_DOCUMENT_NOTE: "official_document_note",
});

export const EVIDENCE_STANCES = Object.freeze({
  SUPPORTING: "supporting",
  CONTRADICTING: "contradicting",
  NEUTRAL_CONTEXT: "neutral_context",
});

export const HUMAN_EVIDENCE_REVIEW_STATUSES = Object.freeze({
  PENDING: "pending",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  NEEDS_MORE_REVIEW: "needs_more_review",
});

const evidenceReviewHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(HUMAN_EVIDENCE_REVIEW_STATUSES),
      required: [true, "Evidence review status is required"],
    },
    previousStatus: {
      type: String,
      enum: Object.values(HUMAN_EVIDENCE_REVIEW_STATUSES),
      default: HUMAN_EVIDENCE_REVIEW_STATUSES.PENDING,
    },
    reason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Reviewer user ID is required"],
    },
    reviewedAt: {
      type: Date,
      required: [true, "Review timestamp is required"],
    },
    reviewVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { _id: false }
);

const isValidHttpUrl = (value) => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const credibilitySnapshotSchema = new mongoose.Schema(
  {
    tier: { type: String, default: "pending", trim: true, maxlength: 40 },
    score: { type: Number, default: null, min: 0, max: 100 },
  },
  { _id: false }
);

const verificationEvidenceSchema = new mongoose.Schema(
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
    claim: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ArticleClaim",
      default: null,
      index: true,
    },
    collectedNews: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CollectedNews",
      default: null,
    },
    referencedArticle: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
    },
    newsSource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewsSource",
      default: null,
    },
    evidenceType: {
      type: String,
      enum: Object.values(EVIDENCE_TYPES),
      required: [true, "Evidence type is required"],
      index: true,
    },
    stance: {
      type: String,
      enum: Object.values(EVIDENCE_STANCES),
      default: EVIDENCE_STANCES.NEUTRAL_CONTEXT,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Evidence title is required"],
      trim: true,
      minlength: [2, "Evidence title must be at least 2 characters"],
      maxlength: [260, "Evidence title cannot exceed 260 characters"],
    },
    url: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Evidence URL cannot exceed 600 characters"],
      validate: {
        validator: isValidHttpUrl,
        message: "Evidence URL must use http:// or https:// protocol.",
      },
    },
    domain: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
      maxlength: [255, "Domain cannot exceed 255 characters"],
    },
    excerpt: {
      type: String,
      default: "",
      trim: true,
      maxlength: [2500, "Excerpt cannot exceed 2500 characters"],
    },
    fetchedAt: {
      type: Date,
      default: null,
    },
    httpStatus: {
      type: Number,
      default: null,
      min: [100, "HTTP status must be valid"],
      max: [599, "HTTP status must be valid"],
    },
    similarityScore: {
      type: Number,
      default: null,
      min: [0, "Similarity score cannot be negative"],
      max: [100, "Similarity score cannot exceed 100"],
    },
    credibilitySnapshot: {
      type: credibilitySnapshotSchema,
      default: () => ({}),
    },
    // Guarantees evidence objects always represent grounded source provenance rather than synthetic AI text.
    isGrounded: {
      type: Boolean,
      default: true,
      immutable: true,
      validate: {
        validator: (value) => value === true,
        message: "VerificationEvidence must remain grounded (isGrounded = true).",
      },
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    // Human evidence review state stays completely independent of AI stance & source provenance.
    humanReviewStatus: {
      type: String,
      enum: Object.values(HUMAN_EVIDENCE_REVIEW_STATUSES),
      default: HUMAN_EVIDENCE_REVIEW_STATUSES.PENDING,
      index: true,
    },
    humanReviewReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Evidence review reason cannot exceed 1000 characters"],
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
    humanReviewVersion: {
      type: Number,
      default: 0,
      min: [0, "Evidence review version cannot be negative"],
    },
    humanReviewHistory: {
      type: [evidenceReviewHistorySchema],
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

const PROVENANCE_RULES = Object.freeze({
  [EVIDENCE_TYPES.INTERNAL_COLLECTED_NEWS]: (doc) => ({
    valid: Boolean(doc.collectedNews),
    field: "collectedNews",
    message:
      "internal_collected_news evidence requires a collectedNews reference.",
  }),
  [EVIDENCE_TYPES.INTERNAL_ARTICLE]: (doc) => ({
    valid: Boolean(doc.referencedArticle),
    field: "referencedArticle",
    message:
      "internal_article evidence requires a referencedArticle reference.",
  }),
  [EVIDENCE_TYPES.SOURCE_URL]: (doc) => ({
    valid:
      Boolean(doc.url && doc.url.trim()) && isValidHttpUrl(doc.url.trim()),
    field: "url",
    message: "source_url evidence requires a valid HTTP/HTTPS URL.",
  }),
  [EVIDENCE_TYPES.EDITOR_SUPPLIED_URL]: (doc) => ({
    valid:
      Boolean(doc.url && doc.url.trim()) && isValidHttpUrl(doc.url.trim()),
    field: "url",
    message: "editor_supplied_url evidence requires a valid HTTP/HTTPS URL.",
  }),
  [EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE]: (doc) => ({
    valid: Boolean(
      (doc.excerpt && doc.excerpt.trim()) ||
        (doc.url && doc.url.trim() && isValidHttpUrl(doc.url.trim()))
    ),
    field: "excerpt",
    message:
      "official_document_note evidence requires a non-empty official document reference or editorial excerpt.",
  }),
});

verificationEvidenceSchema.pre("validate", function ensureProvenance(next) {
  const rule = PROVENANCE_RULES[this.evidenceType];
  if (rule) {
    const check = rule(this);
    if (!check.valid) {
      this.invalidate(check.field, check.message);
    }
  }
  next();
});

verificationEvidenceSchema.index({ organization: 1, report: 1, createdAt: -1 });
verificationEvidenceSchema.index({ organization: 1, article: 1, claim: 1 });
verificationEvidenceSchema.index({ organization: 1, domain: 1 });

const VerificationEvidence = mongoose.model(
  "VerificationEvidence",
  verificationEvidenceSchema
);

export default VerificationEvidence;
