import { useCallback, useEffect, useMemo, useState } from "react";
import { OrganizationContext } from "./organizationContextValue.js";
import { useAuth } from "../hooks/useAuth.js";
import {
  createOrganization as createOrgApi,
  fetchMyOrganizations,
} from "../services/organizationService.js";
import {
  getActiveOrganizationId,
  setActiveOrganizationId,
} from "../services/apiClient.js";

export const OrganizationProvider = ({ children }) => {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [organizations, setOrganizations] = useState([]);
  const [activeOrgId, setActiveOrgId] = useState(getActiveOrganizationId);
  const [loading, setLoading] = useState(false);
  const [initializedForUserId, setInitializedForUserId] = useState(null);

  const refreshOrganizations = useCallback(async () => {
    if (!isAuthenticated || !user?.id) {
      setOrganizations([]);
      setActiveOrganizationId("");
      setActiveOrgId("");
      setInitializedForUserId(null);
      return [];
    }

    setLoading(true);
    try {
      const response = await fetchMyOrganizations();
      const list = response?.data?.organizations || [];
      setOrganizations(list);

      const currentId = getActiveOrganizationId();
      const matched = list.find((org) => org.id === currentId);
      const nextId = matched ? matched.id : list[0]?.id || "";
      setActiveOrganizationId(nextId);
      setActiveOrgId(nextId);
      return list;
    } catch {
      setOrganizations([]);
      return [];
    } finally {
      setLoading(false);
      setInitializedForUserId(user.id);
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    if (!authLoading) {
      refreshOrganizations();
    }
  }, [authLoading, refreshOrganizations]);

  const switchOrganization = useCallback((orgId) => {
    setActiveOrganizationId(orgId);
    setActiveOrgId(orgId);
  }, []);

  const createOrganization = useCallback(async (payload) => {
    const response = await createOrgApi(payload);
    const createdOrg = response?.data?.organization;
    const membership = response?.data?.membership;
    if (createdOrg) {
      const enriched = {
        ...createdOrg,
        isOwner: membership?.isOwner === true,
        membershipRole: membership?.role || "Admin",
        membershipStatus: membership?.status || "active",
        membershipId: membership?.id,
      };
      setOrganizations((prev) => [...prev, enriched]);
      setActiveOrganizationId(createdOrg.id);
      setActiveOrgId(createdOrg.id);
    }
    return response;
  }, []);

  const activeOrganization = useMemo(
    () => organizations.find((org) => org.id === activeOrgId) || null,
    [organizations, activeOrgId]
  );

  const activeRole = activeOrganization?.membershipRole || user?.role || "Journalist";
  const isReady =
    !authLoading &&
    (!isAuthenticated || (initializedForUserId === user?.id && !loading));

  const value = useMemo(
    () => ({
      organizations,
      activeOrganization,
      activeRole,
      loading: !isReady,
      switchOrganization,
      createOrganization,
      refreshOrganizations,
    }),
    [
      organizations,
      activeOrganization,
      activeRole,
      isReady,
      switchOrganization,
      createOrganization,
      refreshOrganizations,
    ]
  );

  return (
    <OrganizationContext.Provider value={value}>
      {children}
    </OrganizationContext.Provider>
  );
};
