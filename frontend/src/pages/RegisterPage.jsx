import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Info, UserPlus } from "lucide-react";
import { PRICING_PLANS } from "../data/pricingData.js";
import { registerWorkspace } from "../services/authService.js";

const RegisterPage = () => {
  const [searchParams] = useSearchParams();
  const initialPlan = searchParams.get("plan") || "newsroom-pro";

  const [form, setForm] = useState({
    fullName: "",
    publicationName: "",
    email: "",
    role: "Managing Editor",
    planId: PRICING_PLANS.some((p) => p.id === initialPlan)
      ? initialPlan
      : "newsroom-pro",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const validate = () => {
    const next = {};
    if (!form.fullName.trim()) next.fullName = "Full name is required.";
    if (!form.publicationName.trim())
      next.publicationName = "Publication name is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      next.email = "Valid work email is required.";
    if (form.password.length < 8)
      next.password = "Password must be at least 8 characters.";
    if (form.password !== form.confirmPassword)
      next.confirmPassword = "Passwords do not match.";
    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setNotice(null);

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      await registerWorkspace({
        fullName: form.fullName.trim(),
        publicationName: form.publicationName.trim(),
        email: form.email.trim(),
        role: form.role,
        planId: form.planId,
        password: form.password,
      });
      setNotice({
        type: "info",
        text: "Registration request completed.",
      });
    } catch (err) {
      if (err.statusCode === 404) {
        setNotice({
          type: "info",
          text: "Client validation passed and sent to POST /api/v1/auth/register. Backend registration endpoints are not yet enabled in this phase.",
        });
      } else {
        setNotice({
          type: "error",
          text: err.message || "Unable to reach registration service.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-newsroom-grid min-h-[calc(100vh-140px)] px-4 py-14 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-[#0B132B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to PRESSORA Home</span>
        </Link>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Newsroom Account</span>
          </div>

          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
            Get Started with PRESSORA
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Configure your publication profile and choose an illustrative edition tier.
          </p>

          {notice && (
            <div
              className={`mt-5 flex items-start gap-2.5 rounded-xl border p-4 text-xs ${
                notice.type === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : "border-blue-200 bg-blue-50 text-blue-900"
              }`}
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <p>{notice.text}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div>
              <span className="block text-xs font-semibold text-slate-700">
                Illustrative Plan Tier
              </span>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {PRICING_PLANS.map((plan) => {
                  const active = form.planId === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, planId: plan.id }))}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        active
                          ? "border-blue-700 bg-blue-50/50 ring-1 ring-blue-700"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#0B132B]">
                        {plan.name}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {plan.annualPrice}
                        {plan.annualPrice !== "Custom" ? "/mo" : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-fullName"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name *
                </label>
                <input
                  id="reg-fullName"
                  name="fullName"
                  type="text"
                  value={form.fullName}
                  onChange={handleChange}
                  placeholder="Elena Rostova"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-rose-700">{errors.fullName}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-publicationName"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Publication / Organization *
                </label>
                <input
                  id="reg-publicationName"
                  name="publicationName"
                  type="text"
                  value={form.publicationName}
                  onChange={handleChange}
                  placeholder="Global Daily Press"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
                {errors.publicationName && (
                  <p className="mt-1 text-xs text-rose-700">
                    {errors.publicationName}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Work Email *
                </label>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="desk@publication.org"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-700">{errors.email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-role"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Editorial Role
                </label>
                <select
                  id="reg-role"
                  name="role"
                  value={form.role}
                  onChange={handleChange}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                >
                  <option value="Managing Editor">Managing Editor</option>
                  <option value="Publisher / Executive">Publisher / Executive</option>
                  <option value="Desk Editor">Desk Editor</option>
                  <option value="Journalist / Reporter">Journalist / Reporter</option>
                  <option value="Newsroom Technologist">Newsroom Technologist</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Password *
                </label>
                <input
                  id="reg-password"
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Minimum 8 characters"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-rose-700">{errors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-confirmPassword"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirm Password *
                </label>
                <input
                  id="reg-confirmPassword"
                  name="confirmPassword"
                  type="password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  placeholder="Re-enter password"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-rose-700">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
            >
              {submitting ? "Creating Workspace..." : "Create Account"}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            Already have a workspace account?{" "}
            <Link to="/login" className="font-semibold text-blue-700 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
