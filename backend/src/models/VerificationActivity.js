import mongoose from "mongoose";

export const VERIFICATION_ACTIVITY_ACTIONS = Object.freeze([
  "report.started",
  "report.completed",
  "report.unavailable",
  "report.failed",
  "evidence.attached",
  "claim.human_reviewed",
  "report.human_signed_off",
  "credibility.updated",
  "media.checked",
  "report.requested",
  "report.partial",
  "report.retried",
  "claims.extracted",
  "claims.ai_assessed",
  "conflicts.detected",
  "human.decision_preserved",
]);

const verificationActivitySchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
      index: true,
    },
    claim: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ArticleClaim",
      default: null,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Actor is required"],
    },
    action: {
      type: String,
      enum: VERIFICATION_ACTIVITY_ACTIONS,
      required: [true, "Action is required"],
      index: true,
    },
    summary: {
      type: String,
      required: [true, "Summary is required"],
      trim: true,
      minlength: [3, "Summary must be at least 3 characters"],
      maxlength: [300, "Summary cannot exceed 300 characters"],
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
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

verificationActivitySchema.index({ organization: 1, createdAt: -1 });
verificationActivitySchema.index({ organization: 1, article: 1, createdAt: -1 });
verificationActivitySchema.index({ organization: 1, report: 1, createdAt: -1 });

const VerificationActivity = mongoose.model(
  "VerificationActivity",
  verificationActivitySchema
);

export default VerificationActivity;
