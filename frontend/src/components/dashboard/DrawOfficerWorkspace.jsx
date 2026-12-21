import { useEffect, useState } from "react";
import { AlertCircle, Layers } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { fetchDrawAssignments } from "../../services/operationsService.js";

export default function DrawOfficerWorkspace() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetchDrawAssignments()
      .then((response) => {
        if (active) {
          setAssignments(Array.isArray(response?.data?.assignments)
            ? response.data.assignments
            : []);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError?.message || "Unable to load assigned operational scopes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reloadKey]);

  if (loading) return <LoadingSpinner label="Loading draw officer workspace..." />;
  return (
    <div className="space-y-6">
      <header className="rounded-2xl border bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Draw Officer</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Operational assignments</h1>
        <p className="mt-2 text-sm text-slate-600">No draw-specific business domain or operating rules are defined in this project. This safe workspace exposes only your assigned scopes and does not invent lottery, prize, financial, or draw workflows.</p>
        {error ? (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p>{error}</p>
              <button
                type="button"
                onClick={() => setReloadKey((current) => current + 1)}
                className="mt-2 font-semibold underline"
              >
                Retry
              </button>
            </div>
          </div>
        ) : null}
      </header>
      <section className="rounded-2xl border bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Layers className="h-4 w-4" />Assigned scopes</h2>
        {assignments.length ? <ul className="mt-4 divide-y">{assignments.map((item) => <li key={item._id} className="py-3 text-sm"><p className="font-medium capitalize">{item.scopeType.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-slate-500">{item.scopeKey || item.scopeRef?.toString() || "Assigned"}</p><p className="text-xs text-slate-500">{item.notes || "No operational instructions supplied."}</p></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No operational assignments are currently available.</p>}
      </section>
    </div>
  );
}
