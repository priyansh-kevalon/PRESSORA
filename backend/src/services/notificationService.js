import mongoose from "mongoose";
import Notification, { NOTIFICATION_TYPES } from "../models/Notification.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import { USER_ROLES } from "../models/User.js";
import ApiError from "../utils/ApiError.js";

const formatNotification = (doc) => ({
  id: doc._id.toString(),
  organization: doc.organization?._id
    ? doc.organization._id.toString()
    : doc.organization?.toString(),
  recipient: doc.recipient?._id
    ? doc.recipient._id.toString()
    : doc.recipient?.toString(),
  actor: doc.actor?._id
    ? {
        id: doc.actor._id.toString(),
        fullName: doc.actor.fullName,
        email: doc.actor.email,
      }
    : doc.actor?.toString() || null,
  article: doc.article?._id
    ? {
        id: doc.article._id.toString(),
        title: doc.article.title,
        status: doc.article.status,
      }
    : doc.article?.toString() || null,
  type: doc.type,
  title: doc.title,
  message: doc.message,
  actionUrl: doc.actionUrl || "",
  metadata: doc.metadata || {},
  isRead: Boolean(doc.isRead),
  readAt: doc.readAt || null,
  createdAt: doc.createdAt,
});

export const createNotificationsForUsers = async ({
  organizationId,
  recipientIds = [],
  actorId = null,
  articleId = null,
  type,
  title,
  message,
  actionUrl = "",
  metadata = {},
}) => {
  if (!type || !Object.values(NOTIFICATION_TYPES).includes(type)) {
    throw new ApiError(400, "Invalid notification type.");
  }

  const actorKey = actorId ? String(actorId) : "";
  const uniqueRecipients = Array.from(
    new Set(
      (recipientIds || [])
        .map((id) => (id?._id ? id._id.toString() : id ? String(id) : ""))
        .filter((id) => id && id !== actorKey && mongoose.Types.ObjectId.isValid(id))
    )
  );

  if (uniqueRecipients.length === 0) {
    return [];
  }

  const docs = uniqueRecipients.map((recipient) => ({
    organization: organizationId,
    recipient,
    actor: actorId || null,
    article: articleId || null,
    type,
    title: String(title || "Editorial Notification").trim().slice(0, 160),
    message: String(message || "").trim().slice(0, 500),
    actionUrl: String(actionUrl || "").trim().slice(0, 300),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
  }));

  return Notification.insertMany(docs);
};

export const notifyOrganizationEditors = async ({
  organizationId,
  actorId,
  articleId = null,
  type,
  title,
  message,
  actionUrl = "",
  metadata = {},
}) => {
  const editorialMembers = await OrganizationMembership.find({
    organization: organizationId,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    role: { $in: [USER_ROLES.ADMIN, USER_ROLES.EDITOR] },
  }).select("user");

  return createNotificationsForUsers({
    organizationId,
    recipientIds: editorialMembers.map((m) => m.user),
    actorId,
    articleId,
    type,
    title,
    message,
    actionUrl,
    metadata,
  });
};

export const listUserNotifications = async ({
  organizationId,
  userId,
  unreadOnly = false,
  page = 1,
  limit = 20,
}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 50);

  const baseFilter = {
    organization: organizationId,
    recipient: userId,
  };
  const listFilter = unreadOnly
    ? { ...baseFilter, isRead: false }
    : baseFilter;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(listFilter)
      .populate("actor", "fullName email")
      .populate("article", "title status")
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
    Notification.countDocuments(listFilter),
    Notification.countDocuments({ ...baseFilter, isRead: false }),
  ]);

  return {
    notifications: notifications.map(formatNotification),
    unreadCount,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
};

export const markNotificationRead = async ({
  organizationId,
  userId,
  notificationId,
}) => {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    throw new ApiError(400, "Invalid notification ID.");
  }

  const now = new Date();
  const updated = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      organization: organizationId,
      recipient: userId,
    },
    {
      $set: {
        isRead: true,
        readAt: now,
      },
    },
    { new: true }
  )
    .populate("actor", "fullName email")
    .populate("article", "title status");

  if (!updated) {
    const existing = await Notification.findById(notificationId).select(
      "organization recipient"
    );
    if (existing && existing.organization.toString() === organizationId.toString()) {
      throw new ApiError(
        403,
        "Access denied. You cannot modify another user's notification."
      );
    }
    throw new ApiError(404, "Notification not found in this organization.");
  }

  return formatNotification(updated);
};

export const markAllNotificationsRead = async ({ organizationId, userId }) => {
  const now = new Date();
  const result = await Notification.updateMany(
    {
      organization: organizationId,
      recipient: userId,
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: now,
      },
    }
  );

  return {
    markedCount: result.modifiedCount ?? 0,
  };
};
