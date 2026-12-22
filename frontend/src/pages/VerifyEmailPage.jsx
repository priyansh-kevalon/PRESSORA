import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import { verifyEmailToken } from "../services/authService.js";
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
            Email Verification Delivery Unavailable
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Automated verification email delivery is disabled in this environment. Normal
            newsroom and audience accounts sign in directly using their registered email
            address and password.
          </p>
          <div className="mt-4">
            <Link
              to={isAuthenticated ? getDashboardPathForRole(user?.role) : "/login"}
              className="inline-block rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
            >
              {isAuthenticated ? "Go to Dashboard" : "Sign In"}
            </Link>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
};

export default VerifyEmailPage;
