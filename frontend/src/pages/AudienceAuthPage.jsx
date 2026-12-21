import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAudience } from "../hooks/useAudience.js";

const AudienceAuthPage = ({ mode = "login" }) => {
  const isRegister = mode === "register";
  const { account, loading: accountLoading, login, register } = useAudience();
  const location = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    accountType: "Reader",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (account && !accountLoading) {
      navigate(
        account.accountType === "Participant" ? "/dashboard/participant" : "/dashboard/reader",
        { replace: true }
      );
    }
  }, [account, accountLoading, navigate]);

  const update = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = isRegister
        ? await register(values)
        : await login({
            email: values.email,
            password: values.password,
            accountType: values.accountType,
          });
      const authenticated = response?.data?.account;
      navigate(
        authenticated?.accountType === "Participant" ? "/dashboard/participant" : "/dashboard/reader",
        { replace: true }
      );
    } catch (requestError) {
      setError(requestError.message || "Unable to authenticate this audience account.");
    } finally {
      setBusy(false);
    }
  };

  if (account && !accountLoading) {
    return (
      <Navigate
        to={account.accountType === "Participant" ? "/dashboard/participant" : "/dashboard/reader"}
        replace
      />
    );
  }

  return (
    <section className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">
          Separate audience account
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          {isRegister ? "Create your reader account" : "Sign in to your reader account"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Reader accounts are separate from PRESSORA newsroom and organization memberships.
        </p>
        {error && (
          <div role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
        <form onSubmit={submit} className="mt-6 space-y-4">
          {isRegister && (
            <label className="block text-sm font-medium text-slate-700">
              Full name
              <input
                name="fullName"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                value={values.fullName}
                onChange={update}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
          )}
          <label className="block text-sm font-medium text-slate-700">
            Account type
            <select
              name="accountType"
              value={values.accountType}
              onChange={update}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
            >
              <option value="Reader">Reader</option>
              <option value="Participant">Participant</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              value={values.email}
              onChange={update}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Password
            <input
              name="password"
              type="password"
              required
              minLength={isRegister ? 10 : undefined}
              autoComplete={isRegister ? "new-password" : "current-password"}
              value={values.password}
              onChange={update}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
            />
          </label>
          {isRegister && (
            <label className="block text-sm font-medium text-slate-700">
              Confirm password
              <input
                name="confirmPassword"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={values.confirmPassword}
                onChange={update}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
          )}
          {isRegister && (
            <p className="text-xs leading-5 text-slate-500">
              Use at least 10 characters with uppercase and lowercase letters, a number, and a symbol.
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Please wait..." : isRegister ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-5 text-sm text-slate-600">
          {isRegister ? "Already registered?" : "New to PRESSORA Reader?"}{" "}
          <Link
            to={isRegister ? "/reader/login" : "/reader/register"}
            state={location.state}
            className="font-semibold text-blue-700 hover:underline"
          >
            {isRegister ? "Sign in" : "Create an account"}
          </Link>
        </p>
        <Link to="/" className="mt-4 inline-block text-sm text-slate-500 hover:text-slate-800">
          Return to PRESSORA
        </Link>
      </div>
    </section>
  );
};

export default AudienceAuthPage;
