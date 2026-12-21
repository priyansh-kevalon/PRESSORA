import { Link, NavLink } from "react-router-dom";
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  Crown,
  FileText,
  Image,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Megaphone,
  Palette,
  MapPin,
  Newspaper,
  Rss,
  Settings,
  Printer,
  ShieldCheck,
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
  ShieldCheck,
  Newspaper,
  Layers,
  LayoutTemplate,
  Megaphone,
  MapPin,
  Palette,
  Printer,
  Image,
  BarChart3,
  Users,
  Settings,
  Crown,
};

const SidebarContent = ({ onClose }) => {
  const { user, getDashboardPathForRole } = useAuth();
  const { activeOrganization, activeRole } = useOrganization();
  const effectiveRole = activeRole || user?.role || "Journalist";

  const dashboardTarget = getDashboardPathForRole(effectiveRole);

  return (
    <div className="flex h-full flex-col bg-[#0B132B] text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
        <Link to="/" onClick={onClose} aria-label="PRESSORA Home">
          <BrandLogo size="md" />
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B132B] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {DASHBOARD_NAV_GROUPS.map((group, idx) => {
          const visibleItems = group.items.filter((item) =>
            (!item.roles || item.roles.includes(effectiveRole)) &&
              (!item.ownerOnly || activeOrganization?.isOwner)
          );

          if (visibleItems.length === 0) return null;

          return (
            <div
              key={group.group}
              className={idx > 0 ? "border-t border-slate-800/80 pt-4" : ""}
            >
              <p className="px-3 text-[10px] font-semibold tracking-[0.16em] text-slate-400/90 uppercase">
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
                          `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:outline-none ${
                            isActive
                              ? "bg-blue-600 text-white shadow-xs ring-1 ring-blue-400/30"
                              : "text-slate-300 hover:bg-white/10 hover:text-white"
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive
                                  ? "text-white"
                                  : "text-slate-400 group-hover:text-white"
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 bg-[#080F24] px-4 py-3.5 text-xs text-slate-400">
        <p className="truncate font-semibold text-slate-100">{user?.fullName}</p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-medium text-blue-400">
            {effectiveRole} Workspace
          </span>
          {activeOrganization?.name && (
            <span className="max-w-[110px] truncate rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
              {activeOrganization.name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

const DashboardSidebar = ({ mobileOpen, onCloseMobile }) => (
  <>
    <aside className="hidden w-64 shrink-0 border-r border-slate-800 lg:block print:hidden">
      <div className="sticky top-0 h-screen">
        <SidebarContent />
      </div>
    </aside>

    {mobileOpen && (
      <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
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
