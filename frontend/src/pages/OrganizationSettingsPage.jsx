import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Building2, Globe, MapPin, Plus, Settings, UserPlus } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import SafeMediaImage from "../components/common/SafeMediaImage.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchLanguages } from "../services/metaService.js";
import { fetchNewspapers } from "../services/newspaperService.js";
import { getRoleLabel, ORG_ROLES } from "../config/roles.js";
import {
  addOrganizationMember,
  fetchOrganizationMembers,
  updateOrganization,
  updateOrganizationStatus,
  updateOrganizationMember,
} from "../services/organizationService.js";
import {
  FALLBACK_LANGUAGES,
  buildOrganizationBharatProfile,
} from "../utils/bharatMeta.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const ROLES = ORG_ROLES;

const OrganizationSettingsPage = () => {
  const { user } = useAuth();
  const {
    organizations,
    activeOrganization,
    activeRole,
    switchOrganization,
    refreshOrganizations,
  } = useOrganization();
  const { openCreateOrgModal } = useOutletContext() || {};

  const isOrgAdmin = activeRole === "Admin";
  const isOrgOwner = activeOrganization?.isOwner === true;

  const [name, setName] = useState("");
  const [logo, setLogo] = useState("");
  const [status, setStatus] = useState("active");
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgMessage, setOrgMessage] = useState("");

  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [orgNewspapers, setOrgNewspapers] = useState([]);
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Journalist");
  const [memberMessage, setMemberMessage] = useState("");

  useEffect(() => {
    if (activeOrganization) {
      setName(activeOrganization.name || "");
      setLogo(activeOrganization.logo || "");
      setStatus(activeOrganization.status || "active");
    }
  }, [activeOrganization]);

  useEffect(() => {
    let active = true;
    fetchLanguages()
      .then((res) => {
        const list = res?.data?.languages;
        if (active && Array.isArray(list) && list.length > 0) {
          setLanguages(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      !activeOrganization?.id ||
      !hasRolePermission(activeRole, PERMISSIONS.NEWSPAPERS_VIEW)
    ) {
      setOrgNewspapers([]);
      return;
    }
    let active = true;
    fetchNewspapers({ limit: 100 })
      .then((res) => {
        if (active) setOrgNewspapers(res?.data?.newspapers || []);
      })
      .catch(() => {
        if (active) setOrgNewspapers([]);
      });
    return () => {
      active = false;
    };
  }, [activeOrganization?.id, activeRole]);

  const orgBharatProfile = useMemo(
    () => buildOrganizationBharatProfile(orgNewspapers, languages),
    [orgNewspapers, languages]
  );

  const loadMembers = useCallback(async () => {
    if (
      !activeOrganization?.id ||
      !hasRolePermission(activeRole, PERMISSIONS.ORG_MEMBERS_VIEW)
    ) {
      setMembers([]);
      return;
    }
    setLoadingMembers(true);
    try {
      const res = await fetchOrganizationMembers(activeOrganization.id);
      setMembers(res?.data?.members || []);
    } catch {
      setMembers([]);
    } finally {
      setLoadingMembers(false);
    }
  }, [activeOrganization?.id, activeRole]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleSaveOrg = async (event) => {
    event.preventDefault();
    if (!activeOrganization?.id || !isOrgAdmin) return;
    setSavingOrg(true);
    setOrgMessage("");
    try {
      await updateOrganization(activeOrganization.id, {
        name: name.trim(),
        logo: logo.trim(),
      });
      await refreshOrganizations();
      setOrgMessage("Organization settings updated.");
    } catch (err) {
      setOrgMessage(err.message || "Unable to update organization.");
    } finally {
      setSavingOrg(false);
    }
  };

  const handleOrganizationStatusChange = async () => {
    if (!activeOrganization?.id || !isOrgOwner || savingOrg) return;
    const nextStatus = status === "active" ? "suspended" : "active";
    const action = nextStatus === "suspended" ? "suspend" : "reactivate";
    if (
      !window.confirm(
        `Are you sure you want to ${action} ${activeOrganization.name}? Organization members will ${nextStatus === "suspended" ? "lose access until it is reactivated" : "regain access"}.`
      )
    ) {
      return;
    }

    setSavingOrg(true);
    setOrgMessage("");
    try {
      await updateOrganizationStatus(activeOrganization.id, nextStatus);
      setStatus(nextStatus);
      await refreshOrganizations();
      setOrgMessage(`Organization ${nextStatus === "suspended" ? "suspended" : "reactivated"}.`);
    } catch (err) {
      setOrgMessage(err.message || "Unable to update organization status.");
    } finally {
      setSavingOrg(false);
    }
  };

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!activeOrganization?.id || !isOrgAdmin) return;
    setMemberMessage("");
    try {
      const res = await addOrganizationMember(activeOrganization.id, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail("");
      setMemberMessage(res?.message || "Member added.");
      await loadMembers();
    } catch (err) {
      setMemberMessage(err.message || "Unable to add member.");
    }
  };

  const handleMemberRoleUpdate = async (membershipId, newRole) => {
    if (!activeOrganization?.id || !isOrgAdmin) return;
    setMemberMessage("");
    try {
      const res = await updateOrganizationMember(
        activeOrganization.id,
        membershipId,
        { role: newRole }
      );
      setMemberMessage(res?.message || "Membership role updated.");
      await loadMembers();
    } catch (err) {
      setMemberMessage(err.message || "Unable to update membership.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
            <Settings className="h-4 w-4" />
            <span>Organization Settings</span>
          </div>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
            Multi-Tenant Newsroom Configuration
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your organization profile, isolated memberships, and switch
            between workspaces.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateOrgModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
        >
          <Plus className="h-4 w-4 text-blue-400" />
          <span>New Organization</span>
        </button>
      </div>

      {/* Organization Switcher List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
          Your Organizations ({organizations.length})
        </h2>
        {organizations.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            You do not belong to any organization yet. Click &ldquo;New
            Organization&rdquo; above to create one.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {organizations.map((org) => {
              const selected = org.id === activeOrganization?.id;
              return (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => switchOrganization(org.id)}
                  className={`flex items-start justify-between rounded-xl border p-4 text-left transition ${
                    selected
                      ? "border-blue-700 bg-blue-50/50 ring-1 ring-blue-700"
                      : "border-slate-200 bg-slate-50 hover:border-slate-300"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 text-blue-700" />
                      <p className="truncate text-sm font-semibold text-[#0B132B]">
                        {org.name}
                      </p>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      /{org.slug}
                    </p>
                  </div>
                  <span className="ml-2 shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0B132B] shadow-2xs">
                    {org.membershipRole}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {activeOrganization && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Edit Active Organization */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
              Organization Profile
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Slug: <code className="font-mono">{activeOrganization.slug}</code>
            </p>

            {orgMessage && (
              <p className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900">
                {orgMessage}
              </p>
            )}

            <form onSubmit={handleSaveOrg} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="edit-org-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Organization Name
                </label>
                <input
                  id="edit-org-name"
                  type="text"
                  disabled={!isOrgAdmin}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-org-logo"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Logo URL
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                    <SafeMediaImage
                      src={logo}
                      alt={`${name || "Organization"} logo`}
                      className="h-full w-full object-cover"
                      fallback={
                        <Building2
                          className="h-4 w-4 text-slate-400"
                          aria-hidden="true"
                        />
                      }
                    />
                  </div>
                  <input
                    id="edit-org-logo"
                    type="text"
                    disabled={!isOrgAdmin}
                    value={logo}
                    onChange={(e) => setLogo(e.target.value)}
                    placeholder="/api/media/files/... or https://..."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B] disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div>
                  <p className="text-xs font-semibold text-slate-700">Organization status</p>
                  <p className="mt-1 text-xs capitalize text-slate-600">{status}</p>
                </div>
                {isOrgOwner && (
                  <button
                    type="button"
                    onClick={handleOrganizationStatusChange}
                    disabled={savingOrg}
                    className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-60"
                  >
                    {status === "active" ? "Suspend organization" : "Reactivate organization"}
                  </button>
                )}
              </div>

              {isOrgAdmin ? (
                <button
                  type="submit"
                  disabled={savingOrg}
                  className="rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-60"
                >
                  {savingOrg ? "Saving..." : "Save Changes"}
                </button>
              ) : (
                <p className="text-xs text-slate-500">
                  Only Organization Admins can modify organization settings.
                </p>
              )}
            </form>
          </section>

          {/* Organization Membership Management */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
              Organization Memberships
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Scoped permissions enforced per organization on the backend
            </p>

            {memberMessage && (
              <p className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900">
                {memberMessage}
              </p>
            )}

            {isOrgAdmin && (
              <form
                onSubmit={handleAddMember}
                className="mt-4 flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row"
              >
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Add registered user by email..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  aria-label="New member role"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0B132B]"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {getRoleLabel(r)}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Add Member</span>
                </button>
              </form>
            )}

            {loadingMembers ? (
              <div className="py-8">
                <LoadingSpinner label="Loading organization members..." />
              </div>
            ) : members.length === 0 ? (
              <p className="mt-5 text-xs text-slate-500">
                {!hasRolePermission(activeRole, PERMISSIONS.ORG_MEMBERS_VIEW)
                  ? "Member management requires Editor or Admin organization permissions."
                  : "No members found."}
              </p>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 font-semibold text-slate-500 uppercase">
                      <th className="py-2.5 pr-4">Member</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Organization Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.map((m) => {
                      const isSelf = m.user.id === user?.id;
                      return (
                        <tr key={m.id}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-[#0B132B]">
                              {m.user.fullName} {isSelf ? "(You)" : ""}
                            </p>
                            <p className="text-slate-500">{m.user.email}</p>
                          </td>
                          <td className="py-3 pr-4 capitalize text-slate-600">
                            {m.status}
                          </td>
                          <td className="py-3">
                            {isOrgAdmin && !m.isOrganizationOwner ? (
                              <select
                                aria-label={`Organization role for ${m.user.fullName}`}
                                value={m.role}
                                disabled={isSelf}
                                onChange={(e) =>
                                  handleMemberRoleUpdate(m.id, e.target.value)
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#0B132B] disabled:opacity-60"
                              >
                                {ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {getRoleLabel(r)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-semibold text-[#0B132B]">
                                {m.isOrganizationOwner
                                  ? "Owner · Admin"
                                  : getRoleLabel(m.role)}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Multilingual & Geographic Coverage Profile (Read-Only Derived from Organization Newspapers) */}
          <section
            aria-label="Organization Multilingual and Geographic Profile"
            className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-12"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Multilingual &amp; Geographic Coverage</span>
                </div>
                <h2 className="mt-1 font-serif text-xl font-semibold text-[#0B132B]">
                  Organization Language &amp; Regional Footprint
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Derived dynamically from active and regional publications in{" "}
                  <strong>{activeOrganization.name}</strong> ({orgBharatProfile.coverageSummaryText}).
                </p>
              </div>
              <Link
                to="/dashboard/newspapers"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
              >
                {hasRolePermission(activeRole, PERMISSIONS.NEWSPAPERS_MANAGE)
                  ? "Configure in Manage Newspapers"
                  : "View Publications"}
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  Primary / Default Publication Language
                </p>
                <p className="mt-2 font-serif text-lg font-bold text-[#0B132B]">
                  {orgBharatProfile.defaultPrimaryLanguage}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Primary languages across {orgBharatProfile.totalNewspapers}{" "}
                  configured publication
                  {orgBharatProfile.totalNewspapers === 1 ? "" : "s"}.
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-600">
                  Organization-Supported Languages
                </p>
                {orgBharatProfile.supportedLanguages.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    English [en] fallback active until regional newspapers are configured.
                  </p>
                ) : (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {orgBharatProfile.supportedLanguages.map((lang) => (
                      <span
                        key={lang.code || lang.language}
                        className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {lang.label} · {lang.newspaperCount}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>States / UTs &amp; Districts Covered</span>
                </div>
                {orgBharatProfile.newspapersByState.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No State or District distribution assigned yet.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-1.5 text-xs">
                    {orgBharatProfile.newspapersByState.slice(0, 4).map((st) => (
                      <li
                        key={st.state}
                        className="flex items-center justify-between gap-2 text-slate-700"
                      >
                        <span className="truncate font-medium text-[#0B132B]">
                          {st.state}
                          {st.districts.length > 0
                            ? ` (${st.districts.length} dist.)`
                            : ""}
                        </span>
                        <span className="shrink-0 font-semibold text-blue-800">
                          {st.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

export default OrganizationSettingsPage;
