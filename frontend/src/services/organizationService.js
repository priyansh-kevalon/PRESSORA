import { authApiClient } from "./apiClient.js";

export const fetchMyOrganizations = async () => {
  return authApiClient.get("/organizations");
};

export const createOrganization = async (payload) => {
  return authApiClient.post("/organizations", payload);
};

export const fetchOrganizationById = async (orgId) => {
  return authApiClient.get(`/organizations/${orgId}`);
};

export const updateOrganization = async (orgId, payload) => {
  return authApiClient.patch(`/organizations/${orgId}`, payload);
};

export const fetchOrganizationMembers = async (orgId) => {
  return authApiClient.get(`/organizations/${orgId}/members`);
};

export const addOrganizationMember = async (orgId, payload) => {
  return authApiClient.post(`/organizations/${orgId}/members`, payload);
};

export const updateOrganizationMember = async (orgId, membershipId, payload) => {
  return authApiClient.patch(
    `/organizations/${orgId}/members/${membershipId}`,
    payload
  );
};
