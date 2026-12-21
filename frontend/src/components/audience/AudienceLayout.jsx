import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useState } from "react";
import { BookOpen, LogOut } from "lucide-react";
import { useAudience } from "../../hooks/useAudience.js";

const AudienceLayout = () => {
  const { account, logout } = useAudience();
  const [logoutError, setLogoutError] = useState("");
  const navigate = useNavigate();

  const handleLogout = async () => {
    setLogoutError("");
    try {
      await logout();
      navigate("/reader/login", { replace: true });
    } catch (error) {
      setLogoutError(error.message || "Unable to sign out.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/dashboard/reader" className="flex items-center gap-2 font-bold text-slate-900">
            <BookOpen className="h-5 w-5 text-blue-700" aria-hidden="true" />
            PRESSORA Reader
          </Link>
          <nav aria-label="Reader workspace" className="flex flex-wrap items-center gap-2">
            <NavLink
              to={account?.accountType === "Participant" ? "/dashboard/participant" : "/dashboard/reader"}
              end
              className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100"}`}
            >
              Discover
            </NavLink>
            <NavLink
              to={`${account?.accountType === "Participant" ? "/dashboard/participant" : "/dashboard/reader"}/bookmarks`}
              className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100"}`}
            >
              Bookmarks
            </NavLink>
            <NavLink
              to={`${account?.accountType === "Participant" ? "/dashboard/participant" : "/dashboard/reader"}/history`}
              className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100"}`}
            >
              Reading history
            </NavLink>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-600 sm:inline">
              {account?.fullName} · {account?.accountType}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </header>
      {logoutError && (
        <p role="alert" className="mx-auto mt-3 max-w-7xl px-4 text-sm text-red-700 sm:px-6 lg:px-8">
          {logoutError}
        </p>
      )}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
};

export default AudienceLayout;
