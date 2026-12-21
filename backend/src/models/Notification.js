import mongoose from "mongoose";

export const NOTIFICATION_TYPES = Object.freeze({
  ARTICLE_SUBMITTED: "article.submitted",
  ARTICLE_ASSIGNED: "article.assigned",
  ARTICLE_UNDER_REVIEW: "article.under_review",
  ARTICLE_CHANGES_REQUESTED: "article.changes_requested",
  ARTICLE_APPROVED: "article.approved",
  ARTICLE_REJECTED: "article.rejected",
  ARTICLE_PUBLISHED: "article.published",
  ARTICLE_REOPENED: "article.reopened",
  ARTICLE_COMMENT_ADDED: "article.comment_added",
  PRODUCTION_ISSUE_REPORTED: "production.issue_reported",
});

const notificationSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Recipient is required"],
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPES),
      required: [true, "Notification type is required"],
    },
    title: {
      type: String,
      required: [true, "Notification title is required"],
      trim: true,
      maxlength: [160, "Notification title cannot exceed 160 characters"],
    },
    message: {
      type: String,
      required: [true, "Notification message is required"],
      trim: true,
      maxlength: [500, "Notification message cannot exceed 500 characters"],
    },
    actionUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: [300, "Action URL cannot exceed 300 characters"],
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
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

notificationSchema.index({
  organization: 1,
  recipient: 1,
  isRead: 1,
  createdAt: -1,
});
notificationSchema.index({
  organization: 1,
  recipient: 1,
  createdAt: -1,
});

const Notification = mongoose.model("Notification", notificationSchema);

export default Notification;
