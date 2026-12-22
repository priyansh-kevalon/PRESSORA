import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import PasswordInput from "./PasswordInput.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { resolveStaffLoginRedirect } from "../../utils/loginRedirect.js";

const LoginForm = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Please enter a valid email address.";
    }
    if (!password) {
      next.password = "Password is required.";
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
      const response = await login({
        email: email.trim(),
        password,
        rememberMe,
      });

      setStatus({
        type: "success",
        message: response?.message || "Signed in successfully.",
      });

      const { to: destination, state: redirectState } =
        resolveStaffLoginRedirect(location.state?.from);

      if (redirectState) {
        navigate(destination, { replace: true, state: redirectState });
      } else {
        navigate(destination, { replace: true });
      }
    } catch (err) {
      setStatus({
        type: "error",
        message: err.message || "Invalid email or password.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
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
          htmlFor="login-email"
          className="block text-xs font-semibold text-slate-700"
        >
          Email Address
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
          }}
          placeholder="editor@publication.org"
          className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:outline-none ${
            errors.email
              ? "border-rose-500 focus:border-rose-600"
              : "border-slate-300 focus:border-blue-700"
          }`}
        />
        {errors.email && (
          <p className="mt-1 text-xs text-rose-700">{errors.email}</p>
        )}
      </div>

      <PasswordInput
        id="login-password"
        name="password"
        label="Password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
        }}
        error={errors.password}
        autoComplete="current-password"
      />

      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
          />
          <span>Remember me for 7 days</span>
        </label>

        <Link
          to="/forgot-password"
          className="text-xs font-semibold text-blue-700 hover:underline"
        >
          Forgot password?
        </Link>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#132043] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        <span>{submitting ? "Signing in..." : "Login to Workspace"}</span>
      </button>

      <p className="border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
        Need a newsroom account?{" "}
        <Link to="/register" className="font-semibold text-blue-700 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
};

export default LoginForm;
