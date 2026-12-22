import { useEffect, useState } from "react";
import { Loader2, Mail, UserPlus, X } from "lucide-react";
import {
  addOrganizationMember,
  createOrganizationInvitation,
} from "../../services/organizationService.js";
import { getRoleLabel, ORG_ROLES } from "../../config/roles.js";

const ROLES = ORG_ROLES;

const AddUserModal = ({
  open,
  organizations = [],
  defaultOrgId = "",
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState("direct");
  const [organizationId, setOrganizationId] = useState(defaultOrgId);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Journalist");
  const [status, setStatus] = useState("active");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setOrganizationId(defaultOrgId || organizations[0]?.id || "");
      setError("");
    }
  }, [open, defaultOrgId, organizations]);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!organizationId) {
      setError("Please select an organization.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "invite") {
        const res = await createOrganizationInvitation(organizationId, {
          fullName: fullName.trim(),
          email: email.trim(),
          role,
        });
        const delivered = res?.data?.emailDelivered !== false;
        const recoveryAction = res?.data?.deliveryInfo?.recoveryAction;
        const message =
          !delivered && recoveryAction
            ? `${res?.message || "Invitation created."} ${recoveryAction}`
            : res?.message || "Invitation created.";
        onSuccess?.(message, {
          type: delivered ? "success" : "warning",
          emailDeliveryStatus: res?.data?.emailDeliveryStatus,
          deliveryInfo: res?.data?.deliveryInfo,
        });
      } else {
        const res = await addOrganizationMember(organizationId, {
          email: email.trim(),
          role,
          status,
        });
        onSuccess?.(res?.message || "Member added to organization.");
      }

      setFullName("");
      setEmail("");
      setRole("Journalist");
      setStatus("active");
      onClose();
    } catch (err) {
      setError(err.message || "Unable to complete request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-user-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="add-user-modal-title"
                className="font-serif text-xl font-semibold text-[#0B132B]"
              >
                Add or Invite Newsroom Member
              </h2>
              <p className="text-xs text-slate-500">
                Assign role and organization membership securely
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("direct");
              setError("");
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              mode === "direct"
                ? "bg-[#0B132B] text-white"
                : "text-slate-600 hover:text-[#0B132B]"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Existing User</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("invite");
              setError("");
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              mode === "invite"
                ? "bg-[#0B132B] text-white"
                : "text-slate-600 hover:text-[#0B132B]"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Pending Invitation</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "invite" && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Automated email invitations are unavailable because email delivery is disabled.
              Ask your teammate to register with email and password first, then use{" "}
              <strong>Add Existing User</strong>.
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="add-user-org"
              className="block text-xs font-semibold text-slate-700"
            >
              Organization *
            </label>
            <select
              id="add-user-org"
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.slug})
                </option>
              ))}
            </select>
          </div>

          {mode === "invite" && (
            <div>
              <label
                htmlFor="add-user-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Full Name
              </label>
              <input
                id="add-user-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Clara Vance"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="add-user-email"
              className="block text-xs font-semibold text-slate-700"
            >
              Email Address *
            </label>
            <input
              id="add-user-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="reporter@publication.org"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="add-user-role"
                className="block text-xs font-semibold text-slate-700"
              >
                Assigned Role *
              </label>
              <select
                id="add-user-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {getRoleLabel(r)}
                  </option>
                ))}
              </select>
            </div>

            {mode === "direct" && (
              <div>
                <label
                  htmlFor="add-user-status"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Account Status
                </label>
                <select
                  id="add-user-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {submitting
                  ? "Processing..."
                  : mode === "invite"
                  ? "Save Pending Invitation"
                  : "Add Member"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddUserModal;
