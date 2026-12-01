import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff, Info, Lock } from "lucide-react";
import { loginWorkspace } from "../services/authService.js";

const LoginPage = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  const validate = () => {
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid editorial email address.";
    }
    if (password.length < 6) {
      next.password = "Password must be at least 6 characters.";
    }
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
      await loginWorkspace({ email: email.trim(), password });
      setNotice({
        type: "info",
        text: "Authentication request completed.",
      });
    } catch (err) {
      if (err.statusCode === 404) {
        setNotice({
          type: "info",
          text: "Client validation passed and sent to POST /api/v1/auth/login. Backend authentication endpoints are not yet enabled in this phase.",
        });
      } else {
        setNotice({
          type: "error",
          text: err.message || "Unable to reach authentication service.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-newsroom-grid min-h-[calc(100vh-140px)] px-4 py-14 sm:px-6">
      <div className="mx-auto max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-[#0B132B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to PRESSORA Home</span>
        </Link>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Newsroom Workspace</span>
          </div>

          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
            Sign in to PRESSORA
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Access your assigned editorial desks, translation queues, and layout proofs.
          </p>

          {notice && (
            <div
              className={`mt-5 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                notice.type === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : "border-blue-200 bg-blue-50 text-blue-900"
              }`}
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <p>{notice.text}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Editorial Email
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                placeholder="editor@publication.org"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-700">{errors.email}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-[#0B132B]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-rose-700">{errors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0B132B] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            New to PRESSORA?{" "}
            <Link to="/register" className="font-semibold text-blue-700 hover:underline">
              Create a newsroom account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
