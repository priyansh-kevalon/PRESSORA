import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import PasswordInput from "../components/auth/PasswordInput.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  acceptInvitationToken,
  verifyInvitationToken,
} from "../services/organizationService.js";
import { isStrongInvitationPassword } from "../utils/passwordStrength.js";

// Deduplicates invitation token preview across React StrictMode double-mounts.
const invitationPreviewCache = new Map();

const AcceptInvitationPage = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, refreshUser, logout } = useAuth();
  const { refreshOrganizations, switchOrganization } = useOrganization();

  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const [loadError, setLoadError] = useState("");

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [acceptedInfo, setAcceptedInfo] = useState(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setLoadError("Invitation token is missing from the link.");
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError("");

    let promise = invitationPreviewCache.get(token);
    if (!promise) {
      promise = verifyInvitationToken(token);
      invitationPreviewCache.set(token, promise);
    }

    promise
      .then((response) => {
        if (!active) return;
        const inv = response?.data?.invitation || null;
        setPreview(inv);
        if (inv?.invitedFullName) {
          setFullName(inv.invitedFullName);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err.message || "This invitation link is invalid or has expired."
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  const emailMatchesSignedIn =
    isAuthenticated &&
    user?.email &&
    preview?.invitedEmail &&
    user.email.toLowerCase() === preview.invitedEmail.toLowerCase();

  const emailMismatchedSignedIn =
    isAuthenticated &&
    user?.email &&
    preview?.invitedEmail &&
    user.email.toLowerCase() !== preview.invitedEmail.toLowerCase();

  const handleAcceptExistingSignedIn = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await acceptInvitationToken(token, {});
      const org = response?.data?.organization;
      const membership = response?.data?.membership;
      await refreshUser();
      await refreshOrganizations();
      if (org?.id) {
        switchOrganization(org.id);
      }
      setAcceptedInfo({ organization: org, membership });
    } catch (err) {
      setSubmitError(err.message || "Unable to accept invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptNewAccount = async (e) => {
    e.preventDefault();
    setSubmitError("");

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setSubmitError("Full name must be at least 2 characters.");
      return;
    }

    if (!isStrongInvitationPassword(password)) {
      setSubmitError(
        "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character."
      );
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError("Passwords do not match.");
      return;
    }

    if (!acceptTerms) {
      setSubmitError("You must accept the workspace terms to activate your account.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await acceptInvitationToken(token, {
        fullName: trimmedName,
        password,
        confirmPassword,
        acceptTerms,
      });
      const org = response?.data?.organization;
      const membership = response?.data?.membership;
      await refreshUser();
      await refreshOrganizations();
      if (org?.id) {
        switchOrganization(org.id);
      }
      setAcceptedInfo({ organization: org, membership });
    } catch (err) {
      setSubmitError(err.message || "Unable to complete invitation setup.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    await logout();
  };

  const expirationLabel = preview?.expiresAt
    ? new Date(preview.expiresAt).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <AuthLayout
      eyebrow="Organization Invitation"
      title="Accept Newsroom Invitation"
      subtitle="Verify your invited organization workspace and activate your editorial credentials."
    >
      {loading && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-6 py-12 text-center">
          <LoadingSpinner label="Verifying invitation token..." />
        </div>
      )}

      {!loading && loadError && (
        <div className="space-y-5 rounded-xl border border-rose-200 bg-rose-50 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-bold text-rose-900">
                Invitation Unavailable
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-rose-800">
                {loadError}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/login"
              className="rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
            >
              Go to Sign In
            </Link>
            <Link
              to="/"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Return Home
            </Link>
          </div>
        </div>
      )}

      {!loading && acceptedInfo && (
        <div className="space-y-5 rounded-xl border border-emerald-200 bg-emerald-50 p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-bold text-emerald-950">
                Welcome to {acceptedInfo.organization?.name}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                Your membership has been activated with the{" "}
                <strong>{acceptedInfo.membership?.role}</strong> role.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/dashboard", { replace: true })}
            className="w-full rounded-lg bg-[#0B132B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#132043]"
          >
            Enter Newsroom Dashboard
          </button>
        </div>
      )}

      {!loading && !loadError && preview && !acceptedInfo && (
        <div className="space-y-5">
          {/* Invitation Summary Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0B132B] text-white">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Invited Organization
                  </p>
                  <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                    {preview.organizationName}
                  </h2>
                  <p className="text-xs text-slate-600">
                    Invited email:{" "}
                    <span className="font-semibold text-[#0B132B]">
                      {preview.invitedEmail}
                    </span>
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {preview.role}
              </span>
            </div>

            {expirationLabel && (
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Invitation expires on {expirationLabel}</span>
              </p>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {submitError}
            </div>
          )}

          {/* Case 1: Logged in with a different email */}
          {emailMismatchedSignedIn && (
            <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-950">
              <p className="font-semibold">Different Account Signed In</p>
              <p className="leading-relaxed">
                You are currently signed in as <strong>{user.email}</strong>,
                but this invitation was issued for{" "}
                <strong>{preview.invitedEmail}</strong>. Sign out first to
                accept with the invited account.
              </p>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out to Switch Account</span>
              </button>
            </div>
          )}

          {/* Case 2: Logged in with matching email */}
          {emailMatchesSignedIn && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs leading-relaxed text-slate-600">
                You are signed in as{" "}
                <strong className="text-[#0B132B]">{user.email}</strong>. Click
                below to join{" "}
                <strong className="text-[#0B132B]">
                  {preview.organizationName}
                </strong>{" "}
                as <strong>{preview.role}</strong>.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleAcceptExistingSignedIn}
                className="w-full rounded-lg bg-[#0B132B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#132043] disabled:opacity-60"
              >
                {submitting
                  ? "Joining Organization..."
                  : `Accept & Join ${preview.organizationName}`}
              </button>
            </div>
          )}

          {/* Case 3: Not logged in, existing user */}
          {!isAuthenticated && preview.accountExists && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs leading-relaxed text-slate-600">
                An account already exists for{" "}
                <strong className="text-[#0B132B]">
                  {preview.invitedEmail}
                </strong>
                . Sign in with that account and return to this invitation link
                to activate your membership.
              </p>
              <Link
                to="/login"
                state={{ from: { pathname: `/invitations/accept/${token}` } }}
                className="block w-full rounded-lg bg-[#0B132B] px-5 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#132043]"
              >
                Sign In as {preview.invitedEmail}
              </Link>
            </div>
          )}

          {/* Case 4: Not logged in, brand-new user */}
          {!isAuthenticated && !preview.accountExists && (
            <form onSubmit={handleAcceptNewAccount} className="space-y-4">
              <div>
                <label
                  htmlFor="invite-fullName"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="invite-fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                />
              </div>

              <PasswordInput
                id="invite-password"
                name="password"
                label="Create Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                showStrength
                autoComplete="new-password"
              />

              <PasswordInput
                id="invite-confirmPassword"
                name="confirmPassword"
                label="Confirm Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />

              <label className="flex items-start gap-2.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0B132B] focus:ring-[#0B132B]"
                />
                <span>
                  I accept the PRESSORA workspace policies and confirm my email{" "}
                  <strong className="text-[#0B132B]">
                    {preview.invitedEmail}
                  </strong>{" "}
                  for this organization invitation.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#0B132B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#132043] disabled:opacity-60"
              >
                {submitting
                  ? "Creating Account & Joining..."
                  : `Activate Account & Join ${preview.organizationName}`}
              </button>
            </form>
          )}
        </div>
      )}
    </AuthLayout>
  );
};

export default AcceptInvitationPage;
