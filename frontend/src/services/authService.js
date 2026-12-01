import { authApiClient, setCachedCsrfToken } from "./apiClient.js";

export const fetchCsrfToken = async () => {
  const response = await authApiClient.get("/auth/csrf-token");
  const token = response?.data?.csrfToken || "";
  setCachedCsrfToken(token);
  return token;
};

export const registerUser = async (payload) => {
  return authApiClient.post("/auth/register", payload);
};

export const loginUser = async (payload) => {
  return authApiClient.post("/auth/login", payload);
};

export const logoutUser = async () => {
  return authApiClient.post("/auth/logout");
};

export const fetchCurrentUser = async () => {
  return authApiClient.get("/auth/me");
};

export const requestPasswordReset = async (email) => {
  return authApiClient.post("/auth/forgot-password", { email });
};

export const resetPasswordWithToken = async (token, payload) => {
  return authApiClient.post(`/auth/reset-password/${token}`, payload);
};

export const verifyEmailToken = async (token) => {
  return authApiClient.post(`/auth/verify-email/${token}`);
};

export const resendVerificationEmail = async (email) => {
  return authApiClient.post("/auth/resend-verification", { email });
};
