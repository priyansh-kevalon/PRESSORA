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
  "claim.reviewed",
  "claim.review_updated",
  "evidence.accepted",
  "evidence.rejected",
  "evidence.review_requested",
  "report.review_note_added",
  "report.additional_evidence_requested",
  "report.additional_evidence_resolved",
  "report.ready_for_signoff",
  "report.signed_off",
  "report.signoff_invalidated",
  "report.assigned",
  "report.unassigned",
]);

const verificationActivitySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
      immutable: true,
    },
    report: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VerificationReport",
      default: null,
      index: true,
      immutable: true,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
      index: true,
      immutable: true,
    },
    claim: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ArticleClaim",
      default: null,
      immutable: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Actor is required"],
      immutable: true,
    },
    action: {
      type: String,
      enum: VERIFICATION_ACTIVITY_ACTIONS,
      required: [true, "Action is required"],
      index: true,
      immutable: true,
    },
    summary: {
      type: String,
      required: [true, "Summary is required"],
      trim: true,
      minlength: [3, "Summary must be at least 3 characters"],
      maxlength: [300, "Summary cannot exceed 300 characters"],
      immutable: true,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true,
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

const rejectActivityMutation = function blockMutation(next) {
  next(
    new Error(
      "VerificationActivity audit history is append-only and cannot be modified or deleted."
    )
  );
};

// Note: Mongoose hooks & field immutability protect application ORM paths;
// direct MongoDB bulkWrite() or admin shell operations require DB-level RBAC.
verificationActivitySchema.pre("save", function guardExistingSave(next) {
  if (!this.isNew) {
    return next(
      new Error(
        "VerificationActivity audit history is append-only and cannot be modified."
      )
    );
  }
  return next();
});

for (const op of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "deleteOne",
  "findOneAndDelete",
]) {
  verificationActivitySchema.pre(op, rejectActivityMutation);
}

// Allow empty test-suite collection cleanup ONLY when running in NODE_ENV="test" or a *_test DB.
verificationActivitySchema.pre("deleteMany", function guardDeleteMany(next) {
  const filter = this.getFilter() || {};
  const dbName = String(this.model?.db?.name || "");
  const isEmptyTestWipe =
    Object.keys(filter).length === 0 &&
    (process.env.NODE_ENV === "test" || dbName.endsWith("_test"));
  if (isEmptyTestWipe) {
    return next();
  }
  return next(
    new Error(
      "VerificationActivity audit history is append-only and cannot be deleted."
    )
  );
});

const VerificationActivity = mongoose.model(
  "VerificationActivity",
  verificationActivitySchema
);

export default VerificationActivity;
