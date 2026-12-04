import { authApiClient } from "./apiClient.js";

export const fetchNotifications = async (params = {}) => {
  return authApiClient.get("/notifications", { params });
};

export const markNotificationRead = async (notificationId) => {
  return authApiClient.patch(`/notifications/${notificationId}/read`, {});
};

export const markAllNotificationsRead = async () => {
  return authApiClient.post("/notifications/read-all", {});
};
