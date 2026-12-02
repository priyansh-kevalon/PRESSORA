import { Link, NavLink } from "react-router-dom";
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  Image,
  Layers,
  LayoutDashboard,
  Newspaper,
  Rss,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import BrandLogo from "../common/BrandLogo.jsx";
import { DASHBOARD_NAV_GROUPS } from "../../data/dashboardNavData.js";
import { useOrganization } from "../../hooks/useOrganization.js";
import { useAuth } from "../../hooks/useAuth.js";

const ICON_MAP = {
  LayoutDashboard,
  Building2,
  FileText,
  Sparkles,
  Rss,
  ClipboardCheck,
  Newspaper,
  Layers,
  Image,
  BarChart3,
  Users,
  Settings,
};

const SidebarContent = ({ onClose }) => {
  const { user, getDashboardPathForRole } = useAuth();
  const { activeRole } = useOrganization();
  const effectiveRole = activeRole || user?.role || "Journalist";

  const dashboardTarget = getDashboardPathForRole(effectiveRole);

  return (
    <div className="flex h-full flex-col bg-[#0B132B] text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <Link to="/" onClick={onClose}>
          <BrandLogo dark />
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {DASHBOARD_NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (!item.roles) return true;
            if (item.id === "users") return item.roles.includes(user?.role);
            return item.roles.includes(effectiveRole);
          });

          if (visibleItems.length === 0) return null;

          return (
            <div key={group.group}>
              <p className="px-3 text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                {group.group}
              </p>
              <ul className="mt-2 space-y-1">
                {visibleItems.map((item) => {
                  const Icon = ICON_MAP[item.icon] || LayoutDashboard;
                  const targetTo =
                    item.id === "dashboard" ? dashboardTarget : item.to;

                  return (
                    <li key={item.id}>
                      <NavLink
                        to={targetTo}
                        end={item.id === "dashboard"}
                        onClick={onClose}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                            isActive
                              ? "bg-blue-600 text-white shadow-xs"
                              : "text-slate-300 hover:bg-[#132043] hover:text-white"
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 px-4 py-3.5 text-xs text-slate-400">
        <p className="font-medium text-slate-200">{user?.fullName}</p>
        <p className="mt-0.5 truncate text-[11px] text-blue-400">
          {effectiveRole} Workspace
        </p>
      </div>
    </div>
  );
};

const DashboardSidebar = ({ mobileOpen, onCloseMobile }) => (
  <>
    <aside className="hidden w-64 shrink-0 border-r border-slate-800 lg:block">
      <div className="sticky top-0 h-screen">
        <SidebarContent />
      </div>
    </aside>

    {mobileOpen && (
      <div className="fixed inset-0 z-50 flex lg:hidden">
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
        <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-slate-800 shadow-2xl">
          <SidebarContent onClose={onCloseMobile} />
        </aside>
      </div>
    )}
  </>
);

export default DashboardSidebar;
