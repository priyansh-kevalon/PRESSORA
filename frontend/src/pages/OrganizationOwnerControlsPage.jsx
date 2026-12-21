import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightLeft, Crown, Settings, Users } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchOrganizationMembers,
  transferOrganizationOwnership,
} from "../services/organizationService.js";

const OrganizationOwnerControlsPage = () => {
  const { activeOrganization, refreshOrganizations } = useOrganization();
  const [members, setMembers] = useState([]);
  const [targetMembershipId, setTargetMembershipId] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [transferring, setTransferring] = useState(false);
  const [error, setError] = useState("");

  const loadMembers = useCallback(async () => {
    if (!activeOrganization?.id) return;
    setLoadingMembers(true);
    setError("");
    try {
      const response = await fetchOrganizationMembers(activeOrganization.id);
      setMembers(response?.data?.members || []);
    } catch (requestError) {
      setMembers([]);
      setError(requestError.message || "Unable to load organization Admins.");
    } finally {
      setLoadingMembers(false);
    }
  }, [activeOrganization?.id]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const eligibleAdmins = members.filter(
    (member) =>
      member.role === "Admin" &&
      member.status === "active" &&
      member.user.isActive !== false &&
      !member.isOrganizationOwner
  );

  const handleTransfer = async (event) => {
    event.preventDefault();
    if (
      !activeOrganization?.id ||
      !targetMembershipId ||
      confirmation !== "TRANSFER OWNERSHIP"
    ) {
      return;
    }

    setTransferring(true);
    setError("");
    try {
      await transferOrganizationOwnership(activeOrganization.id, {
        targetMembershipId,
        currentPassword,
        confirmation,
      });
      setCurrentPassword("");
      setConfirmation("");
      await refreshOrganizations();
    } catch (requestError) {
      setError(requestError.message || "Unable to transfer organization ownership.");
    } finally {
      setTransferring(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-700 uppercase">
          <Crown className="h-4 w-4" aria-hidden="true" />
          Organization Owner Controls
        </div>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
          {activeOrganization?.name}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Ownership is separate from your Admin membership. Existing Admin
          permissions and team roles remain unchanged.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/dashboard/settings/organization"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Organization settings
          </Link>
          <Link
            to="/dashboard/users"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Team management
          </Link>
        </div>
      </header>

      <section className="rounded-2xl border border-amber-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <ArrowRightLeft className="mt-1 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
              Transfer ownership
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Transfer is permanent for this workflow. The new owner must be an
              active Admin in this organization. Your Admin membership will not
              be changed.
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </p>
        )}

        {loadingMembers ? (
          <div className="py-8">
            <LoadingSpinner label="Loading organization Admins..." />
          </div>
        ) : eligibleAdmins.length === 0 ? (
          <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
            No other active Admin is available to receive ownership. Add or
            promote an Admin before transferring ownership.
          </p>
        ) : (
          <form onSubmit={handleTransfer} className="mt-5 space-y-4">
            <div>
              <label htmlFor="owner-transfer-target" className="block text-xs font-semibold text-slate-700">
                New owner
              </label>
              <select
                id="owner-transfer-target"
                required
                value={targetMembershipId}
                onChange={(event) => setTargetMembershipId(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0B132B]"
              >
                <option value="">Select an active Admin</option>
                {eligibleAdmins.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.user.fullName} — {member.user.email}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="owner-transfer-password" className="block text-xs font-semibold text-slate-700">
                Confirm your current password
              </label>
              <input
                id="owner-transfer-password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-[#0B132B]"
              />
            </div>

            <div>
              <label htmlFor="owner-transfer-confirmation" className="block text-xs font-semibold text-slate-700">
                Type TRANSFER OWNERSHIP to confirm
              </label>
              <input
                id="owner-transfer-confirmation"
                type="text"
                required
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-[#0B132B]"
              />
            </div>

            <button
              type="submit"
              disabled={
                transferring ||
                !targetMembershipId ||
                confirmation !== "TRANSFER OWNERSHIP"
              }
              className="rounded-lg bg-amber-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {transferring ? "Transferring..." : "Transfer ownership"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
};

export default OrganizationOwnerControlsPage;
