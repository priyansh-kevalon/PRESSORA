import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notificationService.js";

export const listNotificationsController = asyncHandler(async (req, res) => {
  const data = await listUserNotifications({
    organizationId: req.organization._id,
    userId: req.user._id,
    unreadOnly:
      req.query.unreadOnly === "true" || req.query.unreadOnly === "1",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Notifications retrieved."));
});

export const markNotificationReadController = asyncHandler(async (req, res) => {
  const notification = await markNotificationRead({
    organizationId: req.organization._id,
    userId: req.user._id,
    notificationId: req.params.notificationId,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { notification }, "Notification marked as read.")
    );
});

export const markAllNotificationsReadController = asyncHandler(
  async (req, res) => {
    const result = await markAllNotificationsRead({
      organizationId: req.organization._id,
      userId: req.user._id,
    });

    res
      .status(200)
      .json(
        new ApiResponse(200, result, "All notifications marked as read.")
      );
  }
);
