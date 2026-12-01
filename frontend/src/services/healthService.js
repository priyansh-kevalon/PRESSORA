import apiClient from "./apiClient.js";

/**
 * Fetches live backend & database connectivity status from /api/v1/health.
 */
export const fetchSystemHealth = async () => {
  const response = await apiClient.get("/health");
  return response;
};
