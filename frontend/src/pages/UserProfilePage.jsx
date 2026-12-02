import { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Mail,
  Save,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import UserAvatar from "../components/common/UserAvatar.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchMyDetailedProfile,
  updateMyProfile,
} from "../services/userService.js";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const ROLE_BADGE_CLASSES = {
  Admin: "border-purple-200 bg-purple-50 text-purple-800",
  Editor: "border-blue-200 bg-blue-50 text-blue-800",
  Journalist: "border-slate-200 bg-slate-100 text-slate-700",
};

const STATUS_BADGE_CLASSES = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-800",
  suspended: "border-rose-200 bg-rose-50 text-rose-800",
};

const UserProfilePage = () => {
  const { refreshUser } = useAuth();
  const { switchOrganization, activeOrganization } = useOrganization();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profileData, setProfileData] = useState(null);

  const [formState, setFormState] = useState({
    fullName: "",
    profileImage: "",
    jobTitle: "",
    bio: "",
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchMyDetailedProfile();
      const payload = response?.data || {};
      setProfileData(payload);
      if (payload.user) {
        setFormState({
          fullName: payload.user.fullName || "",
          profileImage: payload.user.profileImage || "",
          jobTitle: payload.user.jobTitle || "",
          bio: payload.user.bio || "",
        });
      }
    } catch (err) {
      setError(err.message || "Unable to load your profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
    if (saveMessage) setSaveMessage("");
    if (saveError) setSaveError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = formState.fullName.trim();
    if (trimmedName.length < 2) {
      setSaveError("Full name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    setSaveMessage("");
    setSaveError("");

    try {
      const response = await updateMyProfile({
        fullName: trimmedName,
        profileImage: formState.profileImage.trim(),
        jobTitle: formState.jobTitle.trim(),
        bio: formState.bio.trim(),
      });

      const updatedUser = response?.data?.user;
      if (updatedUser) {
        setProfileData((prev) => ({
          ...prev,
          user: updatedUser,
        }));
      }
      await refreshUser();
      await loadProfile();
      setSaveMessage("Your personal profile has been updated.");
    } catch (err) {
      setSaveError(err.message || "Unable to save profile changes.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !profileData) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-8">
        <LoadingSpinner label="Loading personal profile..." />
      </div>
    );
  }

  if (error && !profileData) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        <p className="font-semibold">Failed to load user profile</p>
        <p className="mt-1">{error}</p>
        <button
          type="button"
          onClick={loadProfile}
          className="mt-4 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
        >
          Retry
        </button>
      </div>
    );
  }

  const profileUser = profileData?.user || {};
  const memberships = profileData?.memberships || [];
  const recentActivity = profileData?.recentActivity || [];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-[#0B132B] via-[#132043] to-[#1D3557] px-6 py-7 text-white">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <UserAvatar
                name={profileUser.fullName}
                src={profileUser.profileImage}
                size="lg"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-serif text-2xl font-bold tracking-tight text-white">
                    {profileUser.fullName}
                  </h1>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      profileUser.isActive
                        ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-100"
                        : "border-rose-400/40 bg-rose-500/20 text-rose-100"
                    }`}
                  >
                    {profileUser.isActive ? "Active Account" : "Inactive Account"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-300">
                  {profileUser.jobTitle || "Editorial Team Member"} • {profileUser.email}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left sm:text-right">
              <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
                <p className="text-[11px] font-medium text-slate-300 uppercase">
                  Primary Role
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  {profileUser.role || "Journalist"}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2">
                <p className="text-[11px] font-medium text-slate-300 uppercase">
                  Organizations
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  {memberships.length}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Account Metadata Strip */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-200 bg-slate-50/60 px-6 py-4 text-xs text-slate-600 sm:grid-cols-4">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-500">Email Verification</p>
              <p className="font-semibold text-[#0B132B]">
                {profileUser.isEmailVerified ? "Verified" : "Pending Verification"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-500">Account Created</p>
              <p className="font-semibold text-[#0B132B]">
                {formatDate(profileUser.createdAt)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-500">Last Login</p>
              <p className="font-semibold text-[#0B132B]">
                {formatDateTime(profileUser.lastLoginAt)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-500">Active Desk</p>
              <p className="truncate font-semibold text-[#0B132B]">
                {activeOrganization?.name || "None selected"}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Edit Personal Profile Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                Personal & Editorial Details
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Update your newsroom display name, byline title, bio, and avatar URL.
                Role and organization permissions are managed by an Admin.
              </p>
            </div>
            <UserIcon className="h-5 w-5 text-slate-400" aria-hidden="true" />
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {saveMessage && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{saveMessage}</span>
              </div>
            )}

            {saveError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {saveError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-fullName"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="profile-fullName"
                  name="fullName"
                  type="text"
                  required
                  maxLength={100}
                  value={formState.fullName}
                  onChange={handleChange}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Email Address (Read-only)
                </label>
                <input
                  id="profile-email"
                  type="email"
                  disabled
                  value={profileUser.email || ""}
                  className="mt-1.5 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-jobTitle"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Editorial Title / Desk Role
                </label>
                <div className="relative mt-1.5">
                  <Briefcase
                    className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="profile-jobTitle"
                    name="jobTitle"
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Senior Economics Correspondent"
                    value={formState.jobTitle}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3.5 pl-9 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-image"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Profile Image URL
                </label>
                <input
                  id="profile-image"
                  name="profileImage"
                  type="url"
                  maxLength={500}
                  placeholder="https://example.com/avatar.jpg"
                  value={formState.profileImage}
                  onChange={handleChange}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-bio"
                className="block text-xs font-semibold text-slate-700"
              >
                Newsroom Biography
              </label>
              <textarea
                id="profile-bio"
                name="bio"
                rows={4}
                maxLength={400}
                placeholder="Brief editorial background, coverage areas, and languages..."
                value={formState.bio}
                onChange={handleChange}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
              />
              <p className="mt-1 text-right text-[11px] text-slate-400">
                {formState.bio.length}/400 characters
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? "Saving..." : "Save Profile Changes"}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Organization Memberships & Recent Activity */}
        <div className="space-y-6 lg:col-span-5">
          {/* Organization Memberships */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                  Organization Memberships
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Assigned newsrooms, roles, and membership statuses.
                </p>
              </div>
              <Building2 className="h-5 w-5 text-slate-400" aria-hidden="true" />
            </div>

            {memberships.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                You are not assigned to any organization yet.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {memberships.map((m) => {
                  const isCurrent = activeOrganization?.id === m.organization.id;
                  return (
                    <li
                      key={m.id}
                      className={`rounded-xl border p-3.5 transition ${
                        isCurrent
                          ? "border-blue-200 bg-blue-50/40"
                          : "border-slate-200 bg-slate-50/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#0B132B]">
                            {m.organization.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            /{m.organization.slug} • Joined {formatDate(m.joinedAt)}
                          </p>
                        </div>

                        {m.status === "active" && !isCurrent && (
                          <button
                            type="button"
                            onClick={() => switchOrganization(m.organization.id)}
                            className="shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B132B] hover:bg-slate-100"
                          >
                            Switch Desk
                          </button>
                        )}
                        {isCurrent && (
                          <span className="shrink-0 rounded-md bg-blue-700 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Active
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            ROLE_BADGE_CLASSES[m.role] || ROLE_BADGE_CLASSES.Journalist
                          }`}
                        >
                          {m.role}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            STATUS_BADGE_CLASSES[m.status] ||
                            STATUS_BADGE_CLASSES.active
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Recent Activity */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                  Recent Activity
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Your latest recorded newsroom actions and profile updates.
                </p>
              </div>
              <FileText className="h-5 w-5 text-slate-400" aria-hidden="true" />
            </div>

            {recentActivity.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No recent editorial or account activity recorded yet.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {recentActivity.map((item) => (
                  <li
                    key={item.id}
                    className="border-l-2 border-blue-600/40 pl-3 text-xs"
                  >
                    <p className="font-medium text-[#0B132B]">{item.summary}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.organizationName ? `${item.organizationName} • ` : ""}
                      {formatDateTime(item.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default UserProfilePage;
