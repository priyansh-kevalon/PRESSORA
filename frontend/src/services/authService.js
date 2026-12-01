import apiClient from "./apiClient.js";

/**
 * Backend-ready authentication service.
 * Expects POST /api/v1/auth/login and POST /api/v1/auth/register when auth routes are mounted.
 */
export const loginWorkspace = async (credentials) => {
  return apiClient.post("/auth/login", credentials);
};

export const registerWorkspace = async (registrationData) => {
  return apiClient.post("/auth/register", registrationData);
};
