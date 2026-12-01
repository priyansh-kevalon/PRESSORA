import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  LogOut,
  MailWarning,
  Shield,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth.js";
import { resendVerificationEmail } from "../../services/authService.js";

const ROLE_STYLES = {
  Admin: "border-blue-300 bg-blue-50 text-blue-800",
  Editor: "border-indigo-300 bg-indigo-50 text-indigo-800",
  Journalist: "border-slate-300 bg-slate-100 text-slate-800",
};

const DashboardHeader = ({ title, subtitle }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const handleResend = async () => {
    if (!user?.email) return;
    setResending(true);
    setResendMessage("");
    try {
      const response = await resendVerificationEmail(user.email);
      setResendMessage(
        response?.message || "Verification instructions sent if email is unverified."
      );
    } catch (err) {
      setResendMessage(err.message || "Unable to resend verification email.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                ROLE_STYLES[user?.role] || ROLE_STYLES.Journalist
              }`}
            >
              <Shield className="h-3 w-3" aria-hidden="true" />
              {user?.role}
            </span>
            {user?.isEmailVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-3 w-3" />
                Verified Email
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                Unverified Email
              </span>
            )}
          </div>
          <h1 className="mt-3 font-serif text-3xl font-semibold text-[#0B132B]">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user?.role === "Admin" && (
            <Link
              to="/dashboard/admin"
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-[#0B132B] transition hover:bg-slate-50"
            >
              Admin
            </Link>
          )}
          {(user?.role === "Admin" || user?.role === "Editor") && (
            <Link
              to="/dashboard/editor"
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-[#0B132B] transition hover:bg-slate-50"
            >
              Editor Desk
            </Link>
          )}
          <Link
            to="/dashboard/journalist"
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-[#0B132B] transition hover:bg-slate-50"
          >
            Journalist
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {!user?.isEmailVerified && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Email Verification Pending</p>
              <p className="mt-0.5 text-amber-800">
                Verify <strong>{user?.email}</strong> to complete your account
                verification.
              </p>
              {resendMessage && (
                <p className="mt-1 font-medium text-[#0B132B]">{resendMessage}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
          >
            {resending ? "Sending..." : "Resend Verification Email"}
          </button>
        </div>
      )}
    </div>
  );
};

export default DashboardHeader;
