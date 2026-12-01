import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import PasswordInput from "../components/auth/PasswordInput.jsx";
import { getPasswordStrength } from "../utils/passwordStrength.js";
import { resetPasswordWithToken } from "../services/authService.js";
import { useAuth } from "../hooks/useAuth.js";

const ResetPasswordPage = () => {
  const { token } = useParams();
  const { refreshUser } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (getPasswordStrength(password).score < 5) {
      next.password =
        "Password must be 8+ characters with uppercase, lowercase, number, and special character.";
    }
    if (confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match.";
    }
    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus(null);

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      const response = await resetPasswordWithToken(token, {
        password,
        confirmPassword,
      });
      setStatus({
        type: "success",
        message:
          response?.message ||
          "Password updated successfully. You may now sign in.",
      });
      setPassword("");
      setConfirmPassword("");
      await refreshUser();
    } catch (err) {
      setStatus({
        type: "error",
        message: err.message || "Reset token is invalid or has expired.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Credential Update"
      title="Set a New Password"
      subtitle="Choose a strong password for your PRESSORA account. All prior active sessions will be signed out."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {status && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs ${
              status.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {status.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            )}
            <div>
              <p>{status.message}</p>
              {status.type === "success" && (
                <Link
                  to="/login"
                  className="mt-2 inline-block font-semibold text-emerald-800 underline"
                >
                  Proceed to Login &rarr;
                </Link>
              )}
            </div>
          </div>
        )}

        <PasswordInput
          id="reset-password"
          name="password"
          label="New Password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
          }}
          error={errors.password}
          showStrength
          autoComplete="new-password"
        />

        <PasswordInput
          id="reset-confirm-password"
          name="confirmPassword"
          label="Confirm New Password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (errors.confirmPassword)
              setErrors((p) => ({ ...p, confirmPassword: undefined }));
          }}
          error={errors.confirmPassword}
          autoComplete="new-password"
        />

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>{submitting ? "Updating Password..." : "Reset Password"}</span>
        </button>

        <p className="border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          Need a new reset link?{" "}
          <Link
            to="/forgot-password"
            className="font-semibold text-blue-700 hover:underline"
          >
            Request another email
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};

export default ResetPasswordPage;
