import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bell,
  Building2,
  ChevronDown,
  HelpCircle,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  User,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth.js";
import { useOrganization } from "../../hooks/useOrganization.js";
import { fetchDashboardActivity } from "../../services/dashboardService.js";

const DashboardTopbar = ({ onOpenMobileSidebar, onOpenCreateOrg }) => {
  const { user, logout } = useAuth();
  const {
    organizations,
    activeOrganization,
    activeRole,
    switchOrganization,
  } = useOrganization();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState("");
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const topbarRef = useRef(null);

  useEffect(() => {
    const handleOutside = (event) => {
      if (topbarRef.current && !topbarRef.current.contains(event.target)) {
        setOrgMenuOpen(false);
        setNotifOpen(false);
        setHelpOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!activeOrganization?.id) {
      setNotifications([]);
      return;
    }
    let active = true;
    fetchDashboardActivity({ organizationId: activeOrganization.id, limit: 5 })
      .then((res) => {
        if (active) setNotifications(res?.data?.activities || []);
      })
      .catch(() => {
        if (active) setNotifications([]);
      });
    return () => {
      active = false;
    };
  }, [activeOrganization?.id]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    navigate(
      trimmed
        ? `/dashboard/articles?search=${encodeURIComponent(trimmed)}`
        : "/dashboard/articles"
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <header
      ref={topbarRef}
      className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open dashboard menu"
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          {/* Organization Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setOrgMenuOpen((p) => !p);
                setNotifOpen(false);
                setHelpOpen(false);
                setProfileOpen(false);
              }}
              aria-expanded={orgMenuOpen}
              aria-label="Switch organization"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-[#0B132B] transition hover:border-blue-300 hover:bg-white"
            >
              <Building2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <span className="max-w-[140px] truncate sm:max-w-[200px]">
                {activeOrganization ? activeOrganization.name : "No Organization"}
              </span>
              {activeOrganization && (
                <span className="hidden rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800 sm:inline">
                  {activeRole}
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
            </button>

            {orgMenuOpen && (
              <div className="absolute left-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Your Organizations ({organizations.length})
                </p>
                <div className="max-h-56 space-y-1 overflow-y-auto">
                  {organizations.length === 0 ? (
                    <p className="px-2.5 py-2 text-xs text-slate-500">
                      No newsroom organizations yet.
                    </p>
                  ) : (
                    organizations.map((org) => {
                      const selected = org.id === activeOrganization?.id;
                      return (
                        <button
                          key={org.id}
                          type="button"
                          onClick={() => {
                            switchOrganization(org.id);
                            setOrgMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            selected
                              ? "bg-blue-50 font-semibold text-blue-800"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <span className="truncate">{org.name}</span>
                          <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {org.membershipRole}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOrgMenuOpen(false);
                      onOpenCreateOrg();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create New Organization</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Global Search */}
        <form
          onSubmit={handleSearchSubmit}
          className="order-3 w-full md:order-2 md:max-w-xs lg:max-w-sm"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles, sections..."
              aria-label="Global article search"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-[#0B132B] placeholder-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </form>

        {/* Right Utility Controls */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((p) => !p);
                setOrgMenuOpen(false);
                setHelpOpen(false);
                setProfileOpen(false);
              }}
              aria-label="Notifications"
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-[#0B132B]"
            >
              <Bell className="h-4 w-4" />
              {notifications.length > 0 && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-blue-600" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                <p className="border-b border-slate-100 pb-2 text-xs font-semibold text-[#0B132B]">
                  Recent Newsroom Activity
                </p>
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    No activity recorded for this organization yet.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-60 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.map((item) => (
                      <li key={item.id} className="py-2 text-xs">
                        <p className="font-medium text-[#0B132B]">{item.summary}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {item.actor?.fullName || "System"} &bull;{" "}
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Help */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setHelpOpen((p) => !p);
                setOrgMenuOpen(false);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              aria-label="Help and resources"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-[#0B132B]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            {helpOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                <p className="text-xs font-semibold text-[#0B132B]">
                  Newsroom Help &amp; Diagnostics
                </p>
                <div className="mt-2 space-y-1 text-xs">
                  <Link
                    to="/system-status"
                    onClick={() => setHelpOpen(false)}
                    className="block rounded-lg px-2.5 py-2 text-slate-700 hover:bg-slate-100"
                  >
                    Live API &amp; MongoDB Status
                  </Link>
                  <Link
                    to="/contact"
                    onClick={() => setHelpOpen(false)}
                    className="block rounded-lg px-2.5 py-2 text-slate-700 hover:bg-slate-100"
                  >
                    Contact Editorial Support
                  </Link>
                  <Link
                    to="/features"
                    onClick={() => setHelpOpen(false)}
                    className="block rounded-lg px-2.5 py-2 text-slate-700 hover:bg-slate-100"
                  >
                    Platform Documentation
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((p) => !p);
                setOrgMenuOpen(false);
                setNotifOpen(false);
                setHelpOpen(false);
              }}
              aria-label="User profile menu"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B132B] transition hover:bg-slate-50"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0B132B] text-white">
                <User className="h-3.5 w-3.5" />
              </span>
              <span className="hidden max-w-[110px] truncate sm:inline">
                {user?.fullName}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <div className="border-b border-slate-100 px-2.5 py-2">
                  <p className="text-xs font-semibold text-[#0B132B]">
                    {user?.fullName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {user?.email}
                  </p>
                </div>
                <div className="mt-1 space-y-1 text-xs">
                  <Link
                    to="/dashboard/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-slate-700 hover:bg-slate-100"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>My Profile</span>
                  </Link>
                  <Link
                    to="/dashboard/settings/organization"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-slate-700 hover:bg-slate-100"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Organization Settings</span>
                  </Link>
                  <Link
                    to="/"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-lg px-2.5 py-2 text-slate-700 hover:bg-slate-100"
                  >
                    Public Website
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="hidden items-center gap-1.5 rounded-lg bg-[#0B132B] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#132043] sm:inline-flex"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default DashboardTopbar;
