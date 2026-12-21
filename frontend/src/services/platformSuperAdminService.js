import { authApiClient } from "./apiClient.js";

const PLATFORM_ADMIN_API = "/platform/super-admin";

export const verifyPlatformSuperAdminAccess = () =>
  authApiClient.get(`${PLATFORM_ADMIN_API}/access`);

export const fetchPlatformDashboard = () =>
  authApiClient.get(`${PLATFORM_ADMIN_API}/dashboard`);

export const fetchPlatformOrganizations = (params = {}) =>
  authApiClient.get(`${PLATFORM_ADMIN_API}/organizations`, { params });

export const updatePlatformOrganizationStatus = (organizationId, status) =>
  authApiClient.patch(
    `${PLATFORM_ADMIN_API}/organizations/${organizationId}/status`,
    { status }
  );

export const fetchPlatformAccounts = (params = {}) =>
  authApiClient.get(`${PLATFORM_ADMIN_API}/accounts`, { params });

export const grantPlatformAdminAccess = (email) =>
  authApiClient.post(`${PLATFORM_ADMIN_API}/admins`, { email });

export const revokePlatformAdminAccess = (userId) =>
  authApiClient.delete(`${PLATFORM_ADMIN_API}/admins/${userId}`);

export const fetchPlatformAuditLogs = (params = {}) =>
  authApiClient.get(`${PLATFORM_ADMIN_API}/audit-logs`, { params });

export const exportPlatformAuditLogsCsv = (params = {}) =>
  authApiClient.get(`${PLATFORM_ADMIN_API}/audit-logs/export`, {
    params,
    responseType: "blob",
    headers: { Accept: "text/csv" },
  });
