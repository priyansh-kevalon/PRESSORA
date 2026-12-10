import mongoose from "mongoose";

export const ARTICLE_STATUSES = Object.freeze({
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under Review",
  CHANGES_REQUESTED: "Changes Requested",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PUBLISHED: "Published",
});

const articleSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Author is required"],
      index: true,
    },
    title: {
      type: String,
      required: [true, "Article title is required"],
      trim: true,
      minlength: [3, "Article title must be at least 3 characters"],
      maxlength: [200, "Article title cannot exceed 200 characters"],
    },
    section: {
      type: String,
      default: "General",
      trim: true,
      maxlength: [60, "Section cannot exceed 60 characters"],
    },
    newspaper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Newspaper",
      default: null,
      index: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewspaperCategory",
      default: null,
      index: true,
    },
    language: {
      type: String,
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
    summary: {
      type: String,
      default: "",
      trim: true,
      maxlength: [600, "Summary cannot exceed 600 characters"],
    },
    content: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: Object.values(ARTICLE_STATUSES),
      default: ARTICLE_STATUSES.DRAFT,
      index: true,
    },
    workflowVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    revisionNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    assignedReviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    submissionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    reviewStartedAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    latestEditorialFeedback: {
      decision: {
        type: String,
        enum: [
          "",
          "under_review",
          "changes_requested",
          "approved",
          "rejected",
          "reopened",
          "published",
        ],
        default: "",
      },
      comment: {
        type: String,
        default: "",
        trim: true,
        maxlength: 2000,
      },
      actor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      createdAt: {
        type: Date,
        default: null,
      },
    },
    sourceInfo: {
      url: { type: String, default: "", trim: true, maxlength: 500 },
      attribution: { type: String, default: "", trim: true, maxlength: 240 },
    },
    aiMetadata: {
      isAiGenerated: { type: Boolean, default: false },
      requiresHumanVerification: { type: Boolean, default: false },
      humanVerifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      humanVerifiedAt: { type: Date, default: null },
      provider: { type: String, default: "", trim: true },
      model: { type: String, default: "", trim: true },
      historyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AiGenerationHistory",
        default: null,
      },
      writingTone: { type: String, default: "", trim: true },
      missingInformation: { type: [String], default: [] },
      unverifiedClaims: { type: [String], default: [] },
    },
    seoMetadata: {
      seoTitle: { type: String, default: "", trim: true, maxlength: 120 },
      metaDescription: { type: String, default: "", trim: true, maxlength: 320 },
      focusKeyword: { type: String, default: "", trim: true, maxlength: 100 },
      secondaryKeywords: { type: [String], default: [] },
      suggestedSlug: { type: String, default: "", trim: true, maxlength: 160 },
    },
    featuredImage: {
      url: { type: String, default: "", trim: true, maxlength: 500 },
      caption: { type: String, default: "", trim: true, maxlength: 300 },
      altText: { type: String, default: "", trim: true, maxlength: 240 },
    },
    translations: {
      type: [
        {
          language: { type: String, required: true, trim: true, maxlength: 60 },
          languageCode: {
            type: String,
            default: "",
            trim: true,
            lowercase: true,
            maxlength: 20,
          },
          title: { type: String, required: true, trim: true, maxlength: 240 },
          summary: { type: String, default: "", trim: true, maxlength: 800 },
          content: { type: String, default: "" },
          seoTitle: { type: String, default: "", trim: true, maxlength: 120 },
          seoDescription: { type: String, default: "", trim: true, maxlength: 320 },
          status: {
            type: String,
            enum: ["draft", "reviewed", "approved"],
            default: "draft",
          },
          provider: { type: String, default: "", trim: true },
          model: { type: String, default: "", trim: true },
          translatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
          },
          updatedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    verificationSummary: {
      latestReport: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "VerificationReport",
        default: null,
      },
      latestReportCreatedAt: {
        type: Date,
        default: null,
      },
      reportReviewVersion: {
        type: Number,
        default: 0,
        min: 0,
      },
      overallStatus: {
        type: String,
        enum: [
          "not_verified",
          "pending_review",
          "verified_by_human",
          "partially_verified",
          "flagged_contradictions",
          "unverified",
        ],
        default: "not_verified",
      },
      riskLevel: {
        type: String,
        enum: ["unknown", "low", "medium", "high", "critical"],
        default: "unknown",
      },
      confidenceScore: {
        type: Number,
        default: null,
        min: 0,
        max: 100,
      },
      claimCounts: {
        total: { type: Number, default: 0, min: 0 },
        verified: { type: Number, default: 0, min: 0 },
        contradicted: { type: Number, default: 0, min: 0 },
        unverified: { type: Number, default: 0, min: 0 },
      },
      lastCheckedAt: {
        type: Date,
        default: null,
      },
      humanSignOffBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      humanSignOffAt: {
        type: Date,
        default: null,
      },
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

articleSchema.index({ organization: 1, status: 1, updatedAt: -1 });
articleSchema.index({ organization: 1, author: 1, status: 1, updatedAt: -1 });
articleSchema.index({ organization: 1, assignedReviewer: 1, status: 1, updatedAt: -1 });
articleSchema.index({
  organization: 1,
  "verificationSummary.overallStatus": 1,
  "verificationSummary.riskLevel": 1,
});

const Article = mongoose.model("Article", articleSchema);

export default Article;
