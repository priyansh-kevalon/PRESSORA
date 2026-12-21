import { useCallback, useEffect, useState } from "react";
import { Activity, Building2, ShieldCheck, Users } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { fetchPlatformDashboard } from "../services/platformSuperAdminService.js";

const STAT_CARDS = [
  {
    key: "organizations",
    label: "Organizations",
    icon: Building2,
    value: (data) => data.organizations.total,
    detail: (data) => `${data.organizations.active} active · ${data.organizations.suspended} suspended`,
  },
  {
    key: "accounts",
    label: "Accounts",
    icon: Users,
    value: (data) => data.accounts.total,
    detail: (data) => `${data.accounts.active} active · ${data.accounts.verified} verified`,
  },
  {
    key: "administrators",
    label: "Platform administrators",
    icon: ShieldCheck,
    value: (data) => data.activePlatformAdmins,
    detail: () => "Explicit platform-level access",
  },
];

const PlatformSuperAdminDashboardPage = () => {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchPlatformDashboard();
      setDashboard(response.data);
    } catch (loadError) {
      setError(loadError.message || "Unable to load platform overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <section>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Platform operations
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold">Super Admin overview</h1>
          <p className="mt-2 text-sm text-slate-600">
            Operational account and organization metadata. Newsroom content is not available here.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-100"
        >
          Refresh
        </button>
      </header>

      {loading && (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading platform overview..." />
        </div>
      )}
      {!loading && error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5">
          <p role="alert" className="text-sm text-rose-800">{error}</p>
          <button type="button" onClick={loadDashboard} className="mt-3 text-sm font-semibold text-rose-900 underline">
            Try again
          </button>
        </div>
      )}
      {!loading && !error && dashboard && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {STAT_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <article key={card.key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-600">{card.label}</span>
                    <Icon className="h-5 w-5 text-blue-700" aria-hidden="true" />
                  </div>
                  <p className="mt-4 text-3xl font-semibold">{card.value(dashboard)}</p>
                  <p className="mt-1 text-xs text-slate-500">{card.detail(dashboard)}</p>
                </article>
              );
            })}
          </div>

          <article className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h2 className="font-serif text-xl font-semibold">Recent platform activity</h2>
            </div>
            {dashboard.recentActivity.length === 0 ? (
              <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                No platform-level actions have been recorded yet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {dashboard.recentActivity.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-semibold">{entry.action.replaceAll(".", " ")}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {entry.actor?.fullName || (entry.source === "bootstrap" ? "CLI bootstrap" : "Unknown account")} · {entry.targetType}
                        {entry.details?.organizationName ? ` · ${entry.details.organizationName}` : ""}
                        {entry.details?.email ? ` · ${entry.details.email}` : ""}
                      </p>
                    </div>
                    <span className={`self-start rounded-full px-2.5 py-1 text-xs font-semibold ${
                      entry.status === "completed" ? "bg-emerald-50 text-emerald-800" :
                        entry.status === "failed" ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-800"
                    }`}>
                      {entry.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </>
      )}
    </section>
  );
};

export default PlatformSuperAdminDashboardPage;
