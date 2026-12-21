import { createElement } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Activity, Building2, LayoutDashboard, ShieldCheck, Users } from "lucide-react";
import BrandLogo from "../common/BrandLogo.jsx";
import { useAuth } from "../../hooks/useAuth.js";

const NAV_ITEMS = [
  { to: "/platform/super-admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/platform/super-admin/organizations", label: "Organizations", icon: Building2 },
  { to: "/platform/super-admin/accounts", label: "Accounts & access", icon: Users },
  { to: "/platform/super-admin/activity", label: "Audit activity", icon: Activity },
];

const PlatformSuperAdminLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/login", { replace: true, state: null });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-[#0B132B] lg:flex">
      <aside className="border-b border-slate-200 bg-[#0B132B] text-slate-100 lg:min-h-screen lg:w-64 lg:shrink-0 lg:border-b-0">
        <div className="flex items-center justify-between border-b border-slate-700 bg-white px-5 py-3.5">
          <Link to="/" aria-label="PRESSORA Home"><BrandLogo size="md" /></Link>
        </div>
        <div className="px-5 py-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-blue-300">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Platform control plane
          </div>
          <nav aria-label="Platform administration" className="mt-4 flex gap-1 overflow-x-auto lg:flex-col">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? "bg-blue-600 text-white"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`
                }
              >
                {createElement(Icon, {
                  className: "h-4 w-4",
                  "aria-hidden": true,
                })}
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="border-t border-slate-700 px-5 py-4 text-xs text-slate-300">
          <p className="truncate font-semibold text-white">{user?.fullName}</p>
          <p className="mt-1 truncate">{user?.email}</p>
          <p className="mt-2 text-blue-300">Platform Super Admin</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-4 text-slate-300 underline-offset-2 hover:text-white hover:underline"
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default PlatformSuperAdminLayout;
