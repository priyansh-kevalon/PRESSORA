import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Ban,
  CheckCircle2,
  Eye,
  History,
  Mail,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import UserAvatar from "../components/common/UserAvatar.jsx";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import AddUserModal from "../components/dashboard/AddUserModal.jsx";
import MemberDetailDrawer from "../components/dashboard/MemberDetailDrawer.jsx";
import ActivityTimeline from "../components/dashboard/ActivityTimeline.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import { getRoleLabel, ORG_ROLES } from "../config/roles.js";
import {
  cancelOrganizationInvitation,
  fetchManagedMembers,
  fetchOrganizationInvitations,
  fetchOrganizationMembers,
  removeOrganizationMember,
  resendOrganizationInvitation,
  updateOrganizationMember,
} from "../services/organizationService.js";
import { fetchDashboardActivity } from "../services/dashboardService.js";

const ROLES = ORG_ROLES;

const UserManagementPage = () => {
  const { user: currentUser } = useAuth();
  const { organizations, activeOrganization } = useOrganization();

  const adminOrganizations = useMemo(
    () => organizations.filter((org) => org.membershipRole === "Admin"),
    [organizations]
  );

  const [activeTab, setActiveTab] = useState("members");
  const [selectedOrgFilter, setSelectedOrgFilter] = useState(
    activeOrganization?.id || "all"
  );

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("joinedAt");
  const [sortOrder, setSortOrder] = useState("asc");
  const [page, setPage] = useState(1);

  const [members, setMembers] = useState([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeUsers: 0,
    pendingInvitations: 0,
    suspendedUsers: 0,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });

  const [invitations, setInvitations] = useState([]);
  const [auditActivities, setAuditActivities] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [drawerState, setDrawerState] = useState({
    open: false,
    orgId: "",
    membershipId: "",
  });
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: "",
    message: "",
    confirmLabel: "Confirm",
    tone: "danger",
    onConfirm: null,
  });
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    if (
      selectedOrgFilter === "all" &&
      activeOrganization?.membershipRole === "Admin" &&
      adminOrganizations.length === 1
    ) {
      setSelectedOrgFilter(activeOrganization.id);
    }
  }, [activeOrganization, adminOrganizations.length, selectedOrgFilter]);

  const targetSingleOrgId =
    selectedOrgFilter !== "all"
      ? selectedOrgFilter
      : activeOrganization?.id || adminOrganizations[0]?.id || "";

  const loadUserManagementData = useCallback(async () => {
    if (adminOrganizations.length === 0) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const queryParams = {
        organizationId: selectedOrgFilter,
        search,
        role: roleFilter,
        status: statusFilter,
        sortBy,
        sortOrder,
        page,
        limit: 8,
      };

      const membersPromise =
        adminOrganizations.length > 1 || selectedOrgFilter === "all"
          ? fetchManagedMembers(queryParams)
          : fetchOrganizationMembers(targetSingleOrgId, queryParams);

      const invitesPromise = targetSingleOrgId
        ? fetchOrganizationInvitations(targetSingleOrgId, { search })
        : Promise.resolve({ data: { invitations: [] } });

      const activityPromise = targetSingleOrgId
        ? fetchDashboardActivity({ organizationId: targetSingleOrgId, limit: 25 })
        : Promise.resolve({ data: { activities: [] } });

      const [memRes, invRes, actRes] = await Promise.all([
        membersPromise,
        invitesPromise,
        activityPromise,
      ]);

      setMembers(memRes?.data?.members || []);
      setStats(
        memRes?.data?.stats || {
          totalUsers: 0,
          activeUsers: 0,
          pendingInvitations: 0,
          suspendedUsers: 0,
        }
      );
      setPagination(
        memRes?.data?.pagination || {
          total: 0,
          page: 1,
          limit: 8,
          totalPages: 1,
        }
      );
      setInvitations(invRes?.data?.invitations || []);
      setAuditActivities(actRes?.data?.activities || []);
    } catch (err) {
      setError(err.message || "Failed to load organization user directory.");
    } finally {
      setLoading(false);
    }
  }, [
    adminOrganizations.length,
    selectedOrgFilter,
    targetSingleOrgId,
    search,
    roleFilter,
    statusFilter,
    sortBy,
    sortOrder,
    page,
  ]);

  useEffect(() => {
    loadUserManagementData();
  }, [loadUserManagementData]);

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
  };

  const handleRoleChange = async (member, newRole) => {
    try {
      const res = await updateOrganizationMember(
        member.organization.id,
        member.id,
        { role: newRole }
      );
      showFeedback("success", res?.message || "Member role updated.");
      await loadUserManagementData();
    } catch (err) {
      showFeedback("error", err.message || "Unable to update member role.");
    }
  };

  const openSuspendConfirm = (member) => {
    const nextStatus = member.status === "active" ? "suspended" : "active";
    const verb = nextStatus === "suspended" ? "Suspend" : "Reactivate";

    setConfirmState({
      open: true,
      title: `${verb} ${member.user.fullName}?`,
      message:
        nextStatus === "suspended"
          ? `Suspending ${member.user.email} immediately revokes their access to ${member.organization.name}.`
          : `Reactivating ${member.user.email} restores their ${member.role} access in ${member.organization.name}.`,
      confirmLabel: `${verb} Member`,
      tone: nextStatus === "suspended" ? "danger" : "primary",
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          const res = await updateOrganizationMember(
            member.organization.id,
            member.id,
            { status: nextStatus }
          );
          showFeedback("success", res?.message || `Member ${verb.toLowerCase()}d.`);
          setConfirmState((p) => ({ ...p, open: false }));
          await loadUserManagementData();
        } catch (err) {
          showFeedback("error", err.message || `Unable to ${verb.toLowerCase()} member.`);
          setConfirmState((p) => ({ ...p, open: false }));
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const openRemoveConfirm = (member) => {
    setConfirmState({
      open: true,
      title: `Remove ${member.user.fullName}?`,
      message: `This removes ${member.user.email} from ${member.organization.name}. Their user account remains active on PRESSORA, and the action is recorded in the audit log.`,
      confirmLabel: "Remove Member",
      tone: "danger",
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          const res = await removeOrganizationMember(
            member.organization.id,
            member.id
          );
          showFeedback("success", res?.message || "Member removed.");
          setConfirmState((p) => ({ ...p, open: false }));
          await loadUserManagementData();
        } catch (err) {
          showFeedback("error", err.message || "Unable to remove member.");
          setConfirmState((p) => ({ ...p, open: false }));
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  const handleResendInvitation = async (invitation) => {
    try {
      const res = await resendOrganizationInvitation(
        targetSingleOrgId,
        invitation.id
      );
      const delivered = res?.data?.emailDelivered !== false;
      const recoveryAction = res?.data?.deliveryInfo?.recoveryAction;
      const message =
        !delivered && recoveryAction
          ? `${res?.message || "Invitation updated."} ${recoveryAction}`
          : res?.message || "Invitation resent.";
      showFeedback(delivered ? "success" : "warning", message);
      await loadUserManagementData();
    } catch (err) {
      showFeedback("error", err.message || "Unable to resend invitation.");
    }
  };

  const openCancelInvitationConfirm = (invitation) => {
    setConfirmState({
      open: true,
      title: `Cancel invitation for ${invitation.email}?`,
      message:
        "The existing invitation link will be invalidated immediately and cannot be accepted.",
      confirmLabel: "Cancel Invitation",
      tone: "danger",
      onConfirm: async () => {
        setConfirmLoading(true);
        try {
          const res = await cancelOrganizationInvitation(
            targetSingleOrgId,
            invitation.id
          );
          showFeedback("success", res?.message || "Invitation cancelled.");
          setConfirmState((p) => ({ ...p, open: false }));
          await loadUserManagementData();
        } catch (err) {
          showFeedback("error", err.message || "Unable to cancel invitation.");
          setConfirmState((p) => ({ ...p, open: false }));
        } finally {
          setConfirmLoading(false);
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
            <Users className="h-4 w-4" />
            <span>Organization User Management</span>
          </div>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
            Team Members, Invitations &amp; Access Control
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage organization memberships, invite new staff via email, enforce
            roles, and review audit activity.
          </p>
        </div>

        <button
          type="button"
          disabled={adminOrganizations.length === 0}
          onClick={() => setAddModalOpen(true)}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4 text-blue-400" />
          <span>Add / Invite User</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Users</p>
          <p className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
            {stats.totalUsers}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Users</p>
          <p className="mt-2 font-serif text-3xl font-semibold text-emerald-700">
            {stats.activeUsers}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Pending Invitations
          </p>
          <p className="mt-2 font-serif text-3xl font-semibold text-blue-700">
            {stats.pendingInvitations}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Suspended Users</p>
          <p className="mt-2 font-serif text-3xl font-semibold text-rose-700">
            {stats.suspendedUsers}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-900"
              : feedback.type === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs + Organization Filter */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("members")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "members"
                ? "bg-[#0B132B] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Members ({stats.totalUsers})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("invitations")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "invitations"
                ? "bg-[#0B132B] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Invitations ({invitations.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("audit")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "audit"
                ? "bg-[#0B132B] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Audit Log</span>
          </button>
        </div>

        {adminOrganizations.length > 0 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="org-scope-filter"
              className="text-xs font-medium text-slate-500"
            >
              Organization:
            </label>
            <select
              id="org-scope-filter"
              value={selectedOrgFilter}
              onChange={(e) => {
                setSelectedOrgFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0B132B]"
            >
              {adminOrganizations.length > 1 && (
                <option value="all">All Managed Organizations</option>
              )}
              {adminOrganizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {activeTab === "members" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          {/* Search, Filter & Sort Toolbar */}
          <div className="grid grid-cols-1 gap-3 border-b border-slate-100 pb-5 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name or email..."
                aria-label="Search users"
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              >
                <option value="">All Roles</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {getRoleLabel(r)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            <div className="flex gap-2 md:col-span-4">
              <select
                aria-label="Sort users by"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              >
                <option value="joinedAt">Sort: Date Joined</option>
                <option value="name">Sort: User Name</option>
                <option value="email">Sort: Email</option>
                <option value="role">Sort: Role</option>
                <option value="status">Sort: Status</option>
                <option value="lastActivity">Sort: Last Activity</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                }
                aria-label="Toggle sort direction"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span className="uppercase">{sortOrder}</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-12">
              <LoadingSpinner label="Loading organization members..." />
            </div>
          ) : members.length === 0 ? (
            <div className="py-12 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-[#0B132B]">
                No matching members found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing filters or invite a new team member.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[780px] xl:min-w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 font-semibold text-slate-500 uppercase">
                      <th className="py-3 pr-3">User</th>
                      <th className="py-3 pr-3">Email</th>
                      <th className="py-3 pr-3">Organization</th>
                      <th className="py-3 pr-3">Role</th>
                      <th className="py-3 pr-3">Status</th>
                      <th className="py-3 pr-3">Joined</th>
                      <th className="py-3 pr-3">Last Activity</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.map((member) => {
                      const isSelf = member.user.id === currentUser?.id;
                      return (
                        <tr key={member.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 pr-3">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                name={member.user.fullName}
                                src={member.user.profileImage}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#0B132B]">
                                  {member.user.fullName}{" "}
                                  {isSelf ? "(You)" : ""}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {member.user.isEmailVerified
                                    ? "Verified"
                                    : "Unverified"}
                                  {member.isOrganizationOwner ? " · Organization owner" : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 pr-3 text-slate-600">
                            {member.user.email}
                          </td>
                          <td className="py-3.5 pr-3 font-medium text-slate-700">
                            {member.organization.name}
                          </td>
                          <td className="py-3.5 pr-3">
                            <select
                              aria-label={`Role for ${member.user.fullName}`}
                              value={member.role}
                              disabled={member.isOrganizationOwner}
                              onChange={(e) =>
                                handleRoleChange(member, e.target.value)
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-[#0B132B] disabled:bg-slate-100 disabled:opacity-70"
                            >
                              {ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {getRoleLabel(r)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3.5 pr-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                                member.status === "active"
                                  ? "bg-emerald-50 text-emerald-800"
                                  : "bg-rose-50 text-rose-800"
                              }`}
                            >
                              {member.status === "active" ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <Ban className="h-3 w-3" />
                              )}
                              {member.status}
                            </span>
                          </td>
                          <td className="py-3.5 pr-3 font-mono text-slate-500 whitespace-nowrap">
                            {new Date(member.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3.5 pr-3 font-mono text-slate-500 whitespace-nowrap">
                            {member.lastActivityAt
                              ? new Date(
                                  member.lastActivityAt
                                ).toLocaleDateString()
                              : "—"}
                          </td>
                          <td className="py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setDrawerState({
                                    open: true,
                                    orgId: member.organization.id,
                                    membershipId: member.id,
                                  })
                                }
                                title="View member details"
                                aria-label={`View details for ${member.user.fullName}`}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0B132B]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openSuspendConfirm(member)}
                                title={
                                  member.status === "active"
                                    ? "Suspend member"
                                    : "Reactivate member"
                                }
                                aria-label={
                                  member.status === "active"
                                    ? `Suspend ${member.user.fullName}`
                                    : `Reactivate ${member.user.fullName}`
                                }
                                disabled={member.isOrganizationOwner}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {member.status === "active" ? (
                                  <Ban className="h-3.5 w-3.5" />
                                ) : (
                                  <UserCheck className="h-3.5 w-3.5" />
                                )}
                              </button>
                              {!isSelf && !member.isOrganizationOwner && (
                                <button
                                  type="button"
                                  onClick={() => openRemoveConfirm(member)}
                                  title="Remove from organization"
                                  aria-label={`Remove ${member.user.fullName}`}
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <span>
                  Showing page <strong>{pagination.page}</strong> of{" "}
                  <strong>{pagination.totalPages}</strong> ({pagination.total}{" "}
                  total)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(p - 1, 1))}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(p + 1, pagination.totalPages))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === "invitations" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Organization Invitations
              </h2>
              <p className="text-xs text-slate-500">
                Track pending, accepted, expired, and cancelled email invitations
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-10">
              <LoadingSpinner label="Loading invitations..." />
            </div>
          ) : invitations.length === 0 ? (
            <div className="py-12 text-center">
              <Mail className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-[#0B132B]">
                No invitations yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Invite editors or journalists using &ldquo;Add / Invite
                User&rdquo;.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 font-semibold text-slate-500 uppercase">
                    <th className="py-3 pr-4">Recipient</th>
                    <th className="py-3 pr-4">Role</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Expires</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-[#0B132B]">
                          {inv.fullName || inv.email}
                        </p>
                        <p className="text-slate-500">{inv.email}</p>
                      </td>
                      <td className="py-3.5 pr-4 font-medium text-[#0B132B]">
                        {inv.role}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            inv.status === "pending"
                              ? "bg-blue-50 text-blue-800"
                              : inv.status === "accepted"
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-slate-500">
                        {new Date(inv.expiresAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 text-right">
                        {(inv.status === "pending" ||
                          inv.status === "expired") && (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleResendInvitation(inv)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-[#0B132B] hover:bg-slate-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Resend</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openCancelInvitationConfirm(inv)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              <XCircle className="h-3 w-3" />
                              <span>Cancel</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === "audit" && (
        <ActivityTimeline activities={auditActivities} />
      )}

      <AddUserModal
        open={addModalOpen}
        organizations={adminOrganizations}
        defaultOrgId={targetSingleOrgId}
        onClose={() => setAddModalOpen(false)}
        onSuccess={(msg, meta) => {
          showFeedback(meta?.type || "success", msg);
          loadUserManagementData();
        }}
      />

      <MemberDetailDrawer
        open={drawerState.open}
        orgId={drawerState.orgId}
        membershipId={drawerState.membershipId}
        onClose={() =>
          setDrawerState({ open: false, orgId: "", membershipId: "" })
        }
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        tone={confirmState.tone}
        loading={confirmLoading}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((p) => ({ ...p, open: false }))}
      />
    </div>
  );
};

export default UserManagementPage;
