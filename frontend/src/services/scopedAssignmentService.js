import { authApiClient, getActiveOrganizationId } from "./apiClient.js";

/**
 * Returns the current user's active scoped assignments for the active
 * organization. The backend derives these from OrganizationMembership and
 * never trusts a client-supplied user id.
 */
export const fetchMyScopedAssignments = async (
  organizationId = getActiveOrganizationId()
) =>
  authApiClient.get(`/organizations/${organizationId}/scoped-assignments/me`);
