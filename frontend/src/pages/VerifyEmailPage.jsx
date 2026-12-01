import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import {
  resendVerificationEmail,
  verifyEmailToken,
} from "../services/authService.js";
import { useAuth } from "../hooks/useAuth.js";

// Deduplicates single-use token verification across React StrictMode double-mounts.
const verificationRequestCache = new Map();

const VerifyEmailPage = () => {
  const { token } = useParams();
  const { isAuthenticated, refreshUser, getDashboardPathForRole, user } = useAuth();
  const refreshUserRef = useRef(refreshUser);
  refreshUserRef.current = refreshUser;

  const [verifying, setVerifying] = useState(Boolean(token));
  const [verifyResult, setVerifyResult] = useState(null);
  const [resendEmail, setResendEmail] = useState("");
  const [resendStatus, setResendStatus] = useState(null);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) {
      setVerifying(false);
      return;
    }

    let active = true;
    setVerifying(true);

    let requestPromise = verificationRequestCache.get(token);
    if (!requestPromise) {
      requestPromise = verifyEmailToken(token);
      verificationRequestCache.set(token, requestPromise);
    }

    requestPromise
      .then(async (response) => {
        if (!active) return;
        setVerifyResult({
          type: "success",
          message: response?.message || "Email verified successfully.",
        });
        await refreshUserRef.current();
      })
      .catch((err) => {
        if (!active) return;
        setVerifyResult({
          type: "error",
          message:
            err.message || "Email verification token is invalid or has expired.",
        });
      })
      .finally(() => {
        if (active) {
          setVerifying(false);
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleResend = async (event) => {
    event.preventDefault();
    setResendStatus(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resendEmail.trim())) {
      setResendStatus({
        type: "error",
        message: "Please enter a valid email address.",
      });
      return;
    }

    setResending(true);
    try {
      const response = await resendVerificationEmail(resendEmail.trim());
      setResendStatus({
        type: "success",
        message:
          response?.message ||
          "If an unverified account matches that email, a verification link has been sent.",
      });
    } catch (err) {
      setResendStatus({
        type: "error",
        message: err.message || "Unable to resend verification email.",
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Email Verification"
      title="Verify Your Editorial Email"
      subtitle="Confirming your email address protects your PRESSORA newsroom identity."
    >
      <div className="space-y-6">
        {verifying && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
            <span>Verifying your email token...</span>
          </div>
        )}

        {!verifying && verifyResult && (
          <div
            role="alert"
            className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
              verifyResult.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {verifyResult.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
            )}
            <div>
              <p className="font-medium">{verifyResult.message}</p>
              <div className="mt-3">
                {isAuthenticated ? (
                  <Link
                    to={getDashboardPathForRole(user?.role)}
                    className="inline-block rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
                  >
                    Go to Dashboard
                  </Link>
                ) : (
                  <Link
                    to="/login"
                    className="inline-block rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
            Need a new verification link?
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Enter your registered email address to request a fresh verification email.
          </p>

          {resendStatus && (
            <p
              className={`mt-3 text-xs font-medium ${
                resendStatus.type === "success"
                  ? "text-emerald-700"
                  : "text-rose-700"
              }`}
            >
              {resendStatus.message}
            </p>
          )}

          <form onSubmit={handleResend} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Mail
                className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="email"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="editor@publication.org"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={resending}
              className="rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
            >
              {resending ? "Sending..." : "Resend Link"}
            </button>
          </form>
        </div>
      </div>
    </AuthLayout>
  );
};

export default VerifyEmailPage;
