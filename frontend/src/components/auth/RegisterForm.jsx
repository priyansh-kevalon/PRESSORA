import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import PasswordInput from "./PasswordInput.jsx";
import { getPasswordStrength } from "../../utils/passwordStrength.js";
import { useAuth } from "../../hooks/useAuth.js";

const RegisterForm = () => {
  const { register, getDashboardPathForRole } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    acceptTerms: false,
  });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, type, value, checked } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const validate = () => {
    const next = {};
    if (form.fullName.trim().length < 2) {
      next.fullName = "Full name must be at least 2 characters.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = "Please enter a valid email address.";
    }
    if (getPasswordStrength(form.password).score < 5) {
      next.password =
        "Password must be 8+ characters with uppercase, lowercase, number, and special character.";
    }
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = "Passwords do not match.";
    }
    if (!form.acceptTerms) {
      next.acceptTerms = "You must accept the Terms and Conditions.";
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
      const response = await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptTerms: form.acceptTerms,
      });

      const createdUser = response?.data?.user;
      setStatus({
        type: "success",
        message: response?.message || "Account created successfully.",
      });

      navigate(getDashboardPathForRole(createdUser?.role), { replace: true });
    } catch (err) {
      setStatus({
        type: "error",
        message: err.message || "Unable to complete registration.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
          htmlFor="register-fullName"
          className="block text-xs font-semibold text-slate-700"
        >
          Full Name
        </label>
        <input
          id="register-fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          value={form.fullName}
          onChange={handleChange}
          placeholder="Elena Rostova"
          className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:outline-none ${
            errors.fullName
              ? "border-rose-500 focus:border-rose-600"
              : "border-slate-300 focus:border-blue-700"
          }`}
        />
        {errors.fullName && (
          <p className="mt-1 text-xs text-rose-700">{errors.fullName}</p>
        )}
      </div>

      <div>
        <label
          htmlFor="register-email"
          className="block text-xs font-semibold text-slate-700"
        >
          Email Address
        </label>
        <input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          placeholder="journalist@publication.org"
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
        id="register-password"
        name="password"
        label="Password"
        value={form.password}
        onChange={handleChange}
        error={errors.password}
        showStrength
        autoComplete="new-password"
      />

      <PasswordInput
        id="register-confirmPassword"
        name="confirmPassword"
        label="Confirm Password"
        value={form.confirmPassword}
        onChange={handleChange}
        error={errors.confirmPassword}
        autoComplete="new-password"
      />

      <div>
        <label className="inline-flex cursor-pointer items-start gap-2.5 text-xs text-slate-600">
          <input
            type="checkbox"
            name="acceptTerms"
            checked={form.acceptTerms}
            onChange={handleChange}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
          />
          <span>
            I accept the PRESSORA Terms and Conditions and Privacy Policy. New
            public registrations are provisioned with the{" "}
            <strong className="text-[#0B132B]">Journalist</strong> role.
          </span>
        </label>
        {errors.acceptTerms && (
          <p className="mt-1 text-xs text-rose-700">{errors.acceptTerms}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#132043] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        <span>{submitting ? "Creating account..." : "Create Account"}</span>
      </button>

      <p className="border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-blue-700 hover:underline">
          Sign in here
        </Link>
      </p>
    </form>
  );
};

export default RegisterForm;
