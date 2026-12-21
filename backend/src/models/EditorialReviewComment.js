import mongoose from "mongoose";
import { ORG_MEMBERSHIP_ROLES } from "../config/roles.js";

export const EDITORIAL_COMMENT_TYPES = Object.freeze({
  FEEDBACK: "feedback",
  CHANGE_REQUEST: "change_request",
  APPROVAL: "approval",
  REJECTION: "rejection",
  RESUBMISSION_NOTE: "resubmission_note",
  ASSIGNMENT_NOTE: "assignment_note",
  REOPEN_NOTE: "reopen_note",
  PUBLISH_NOTE: "publish_note",
});

const editorialReviewCommentSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
      immutable: true,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      required: [true, "Article is required"],
      index: true,
      immutable: true,
    },
    revisionNumber: {
      type: Number,
      default: 1,
      min: 1,
      immutable: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Author is required"],
      immutable: true,
    },
    actorRole: {
      type: String,
      enum: [...ORG_MEMBERSHIP_ROLES],
      required: [true, "Actor role is required"],
      immutable: true,
    },
    type: {
      type: String,
      enum: Object.values(EDITORIAL_COMMENT_TYPES),
      default: EDITORIAL_COMMENT_TYPES.FEEDBACK,
      required: true,
      immutable: true,
    },
    decision: {
      type: String,
      default: "",
      trim: true,
      maxlength: 60,
      immutable: true,
    },
    fromStatus: {
      type: String,
      default: "",
      trim: true,
      maxlength: 60,
      immutable: true,
    },
    toStatus: {
      type: String,
      default: "",
      trim: true,
      maxlength: 60,
      immutable: true,
    },
    comment: {
      type: String,
      required: [true, "Editorial comment is required"],
      trim: true,
      minlength: [2, "Editorial comment must be at least 2 characters"],
      maxlength: [2000, "Editorial comment cannot exceed 2000 characters"],
      immutable: true,
    },
    addressesRevisionNumber: {
      type: Number,
      default: null,
      min: 1,
      immutable: true,
    },
    resolvedByReporter: {
      type: Boolean,
      default: false,
      immutable: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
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

editorialReviewCommentSchema.index({
  organization: 1,
  article: 1,
  createdAt: 1,
});

const rejectCommentMutation = function blockMutation(next) {
  next(
    new Error(
      "EditorialReviewComment historical records are append-only and cannot be modified or deleted."
    )
  );
};

editorialReviewCommentSchema.pre("save", function guardExistingSave(next) {
  if (!this.isNew) {
    return next(
      new Error(
        "EditorialReviewComment historical records are append-only and cannot be modified."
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
  editorialReviewCommentSchema.pre(op, rejectCommentMutation);
}

editorialReviewCommentSchema.pre("deleteMany", function guardDeleteMany(next) {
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
      "EditorialReviewComment historical records are append-only and cannot be deleted."
    )
  );
});

const EditorialReviewComment = mongoose.model(
  "EditorialReviewComment",
  editorialReviewCommentSchema
);

export default EditorialReviewComment;
