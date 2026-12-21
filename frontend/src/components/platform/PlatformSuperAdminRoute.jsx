import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { ApiClientError } from "../../services/apiClient.js";
import { verifyPlatformSuperAdminAccess } from "../../services/platformSuperAdminService.js";

const PlatformSuperAdminRoute = ({ children }) => {
  const location = useLocation();
  const [state, setState] = useState({ loading: true, denied: false, error: "" });

  const verifyAccess = useCallback(async () => {
    setState({ loading: true, denied: false, error: "" });
    try {
      await verifyPlatformSuperAdminAccess();
      setState({ loading: false, denied: false, error: "" });
    } catch (error) {
      if (error instanceof ApiClientError && error.statusCode === 401) {
        setState({ loading: false, denied: true, error: "sign-in" });
        return;
      }
      if (error instanceof ApiClientError && error.statusCode === 403) {
        setState({ loading: false, denied: true, error: "restricted" });
        return;
      }
      setState({
        loading: false,
        denied: false,
        error: error.message || "Unable to verify platform access.",
      });
    }
  }, []);

  useEffect(() => {
    verifyAccess();
  }, [verifyAccess]);

  if (state.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingSpinner branded label="Verifying platform access..." />
      </div>
    );
  }

  if (state.denied && state.error === "sign-in") {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (state.denied) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <section className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" aria-hidden="true" />
          <h1 className="mt-4 font-serif text-2xl font-semibold text-[#0B132B]">
            Platform access restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            This control panel is available only to explicitly designated Platform Super Admins.
            Organization roles do not grant access.
          </p>
          <Link className="mt-5 inline-block text-sm font-semibold text-blue-700" to="/">
            Return to PRESSORA
          </Link>
        </section>
      </main>
    );
  }

  if (state.error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <section className="max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <h1 className="font-serif text-2xl font-semibold text-[#0B132B]">
            Could not verify access
          </h1>
          <p role="alert" className="mt-2 text-sm text-rose-700">{state.error}</p>
          <button
            type="button"
            onClick={verifyAccess}
            className="mt-5 rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white"
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  return children;
};

export default PlatformSuperAdminRoute;
