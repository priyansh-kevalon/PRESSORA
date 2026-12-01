import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import StatusBadge from "../components/common/StatusBadge.jsx";
import { useSystemHealth } from "../hooks/useSystemHealth.js";

const getApiBadge = (loading, error, health) => {
  if (loading) return { variant: "neutral", label: "Checking" };
  if (error) return { variant: "error", label: "Unreachable" };
  if (health) return { variant: "success", label: "Connected" };
  return { variant: "neutral", label: "Unknown" };
};

const getDatabaseBadge = (loading, error, health) => {
  if (loading) return { variant: "neutral", label: "Checking" };
  if (error || !health?.database) return { variant: "neutral", label: "Unavailable" };
  if (health.database.connected) return { variant: "success", label: "Connected" };
  return { variant: "warning", label: health.database.status || "Disconnected" };
};

const SystemStatusPage = () => {
  const { health, message, loading, error, refresh } = useSystemHealth();

  const apiBadge = getApiBadge(loading, error, health);
  const dbBadge = getDatabaseBadge(loading, error, health);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 transition hover:text-[#111315]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to PRESSORA Home</span>
      </Link>

      <section className="mt-6 border-b border-stone-200 pb-6">
        <p className="text-xs font-semibold tracking-widest text-rose-800 uppercase">
          Infrastructure Diagnostics
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#111315] sm:text-4xl">
          Live System Connectivity
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-stone-600">
          Real-time status reported by <code className="font-mono">GET /api/v1/health</code>{" "}
          for the Express backend and MongoDB instance.
        </p>
      </section>

      <section className="mt-8 rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 border-b border-stone-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-[#111315]">
              API &amp; Database Health
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Live probe without mocked telemetry
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center justify-center rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-800 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Checking..." : "Refresh Status"}
          </button>
        </div>

        {loading && (
          <div className="py-6">
            <LoadingSpinner label="Querying backend health endpoint..." />
          </div>
        )}

        {!loading && error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <p className="font-medium">Backend connection failed</p>
            <p className="mt-1 text-xs text-rose-700">{error}</p>
          </div>
        )}

        {!loading && (
          <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-stone-100 bg-stone-50 p-4">
              <dt className="text-xs font-medium text-stone-500">Backend API</dt>
              <dd className="mt-2">
                <StatusBadge variant={apiBadge.variant} label={apiBadge.label} />
              </dd>
            </div>

            <div className="rounded-lg border border-stone-100 bg-stone-50 p-4">
              <dt className="text-xs font-medium text-stone-500">MongoDB</dt>
              <dd className="mt-2">
                <StatusBadge variant={dbBadge.variant} label={dbBadge.label} />
              </dd>
            </div>

            <div className="rounded-lg border border-stone-100 bg-stone-50 p-4">
              <dt className="text-xs font-medium text-stone-500">Environment</dt>
              <dd className="mt-2 text-sm font-semibold text-[#111315]">
                {health?.environment || "—"}
              </dd>
            </div>

            <div className="rounded-lg border border-stone-100 bg-stone-50 p-4">
              <dt className="text-xs font-medium text-stone-500">API Uptime</dt>
              <dd className="mt-2 text-sm font-semibold text-[#111315]">
                {typeof health?.uptimeSeconds === "number"
                  ? `${health.uptimeSeconds}s`
                  : "—"}
              </dd>
            </div>
          </dl>
        )}

        {!loading && message && (
          <p className="mt-4 text-xs text-stone-500">
            Server message: <span className="text-stone-700">{message}</span>
          </p>
        )}
      </section>
    </div>
  );
};

export default SystemStatusPage;
