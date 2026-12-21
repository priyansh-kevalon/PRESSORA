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

export const updateOrganizationStatus = async (orgId, status) => {
  return authApiClient.patch(`/organizations/${orgId}/status`, { status });
};

export const transferOrganizationOwnership = async (orgId, payload) => {
  return authApiClient.post(`/organizations/${orgId}/ownership`, payload);
};

export const fetchOrganizationMembers = async (orgId, params = {}) => {
  return authApiClient.get(`/organizations/${orgId}/members`, { params });
};

export const fetchManagedMembers = async (params = {}) => {
  return authApiClient.get("/organizations/managed/members", { params });
};

export const fetchOrganizationMemberDetail = async (orgId, membershipId) => {
  return authApiClient.get(`/organizations/${orgId}/members/${membershipId}`);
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

export const removeOrganizationMember = async (orgId, membershipId) => {
  return authApiClient.delete(
    `/organizations/${orgId}/members/${membershipId}`
  );
};

export const fetchOrganizationInvitations = async (orgId, params = {}) => {
  return authApiClient.get(`/organizations/${orgId}/invitations`, { params });
};

export const createOrganizationInvitation = async (orgId, payload) => {
  return authApiClient.post(`/organizations/${orgId}/invitations`, payload);
};

export const resendOrganizationInvitation = async (orgId, invitationId) => {
  return authApiClient.post(
    `/organizations/${orgId}/invitations/${invitationId}/resend`
  );
};

export const cancelOrganizationInvitation = async (orgId, invitationId) => {
  return authApiClient.delete(
    `/organizations/${orgId}/invitations/${invitationId}`
  );
};

export const verifyInvitationToken = async (token) => {
  return authApiClient.get(`/invitations/verify/${token}`);
};

export const acceptInvitationToken = async (token, payload = {}) => {
  return authApiClient.post(`/invitations/accept/${token}`, payload);
};
