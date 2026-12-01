import { Link, Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { useAuth } from "../../hooks/useAuth.js";

const RoleProtectedRoute = ({ allowedRoles = [], children }) => {
  const { user, isAuthenticated, loading, getDashboardPathForRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner label="Checking role permissions..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!allowedRoles.includes(user?.role)) {
    const homeDashboard = getDashboardPathForRole(user?.role);
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-serif text-3xl font-semibold text-[#0B132B]">
          Access Restricted
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Your current role (<strong>{user?.role}</strong>) does not have
          permission to open this workspace.
        </p>
        <Link
          to={homeDashboard}
          className="mt-6 inline-block rounded-lg bg-[#0B132B] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#132043]"
        >
          Go to Your Dashboard
        </Link>
      </div>
    );
  }

  return children;
};

export default RoleProtectedRoute;
