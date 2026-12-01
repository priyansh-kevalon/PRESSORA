import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import { requestPasswordReset } from "../services/authService.js";

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus(null);
    setError("");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await requestPasswordReset(email.trim());
      setStatus({
        type: "success",
        message:
          response?.message ||
          "If an account with that email exists, password reset instructions have been sent.",
      });
    } catch (err) {
      setStatus({
        type: "error",
        message: err.message || "Unable to process password reset request.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Account Recovery"
      title="Forgot your password?"
      subtitle="Enter your registered email address and we will send a secure single-use reset link."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {status && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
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
            <p>{status.message}</p>
          </div>
        )}

        <div>
          <label
            htmlFor="forgot-email"
            className="block text-xs font-semibold text-slate-700"
          >
            Email Address
          </label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              placeholder="editor@publication.org"
              className={`w-full rounded-lg border bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#0B132B] placeholder-slate-400 focus:outline-none ${
                error
                  ? "border-rose-500 focus:border-rose-600"
                  : "border-slate-300 focus:border-blue-700"
              }`}
            />
          </div>
          {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>{submitting ? "Sending Reset Link..." : "Send Reset Link"}</span>
        </button>

        <p className="border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          Remembered your password?{" "}
          <Link to="/login" className="font-semibold text-blue-700 hover:underline">
            Return to Login
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};

export default ForgotPasswordPage;
