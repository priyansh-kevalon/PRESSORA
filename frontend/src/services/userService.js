import { authApiClient } from "./apiClient.js";

export const fetchJournalistWorkspace = async () => {
  return authApiClient.get("/users/journalist-workspace");
};

export const fetchEditorialDesk = async () => {
  return authApiClient.get("/users/editorial-desk");
};

export const fetchAllUsers = async () => {
  return authApiClient.get("/users");
};

export const updateUserRole = async (userId, role) => {
  return authApiClient.patch(`/users/${userId}/role`, { role });
};

export const fetchMyDetailedProfile = async () => {
  return authApiClient.get("/users/me/profile");
};

export const updateMyProfile = async (payload) => {
  return authApiClient.patch("/users/me/profile", payload);
};
