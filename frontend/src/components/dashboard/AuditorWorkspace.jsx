import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ClipboardCheck } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { useOrganization } from "../../hooks/useOrganization.js";
import {
  fetchAuditHistory,
  fetchAuditReport,
} from "../../services/operationsService.js";

export default function AuditorWorkspace() {
  const { activeOrganization } = useOrganization();
  const [records, setRecords] = useState([]);
  const [report, setReport] = useState(null);
  const [filters, setFilters] = useState({ from: "", to: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [historyResponse, reportResponse] = await Promise.all([
        fetchAuditHistory({ ...filters, limit: 50 }),
        fetchAuditReport(filters),
      ]);
      setRecords(historyResponse?.data?.records || []);
      setReport(reportResponse?.data?.report || null);
    } catch (requestError) {
      setError(requestError?.message || "Unable to load audit history.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (activeOrganization?.id) load();
  }, [activeOrganization?.id, load]);

  if (!activeOrganization?.id) return <p className="rounded-xl border bg-white p-5 text-sm text-slate-600">Select an organization to review its audit history.</p>;
  if (loading) return <LoadingSpinner label="Loading organization audit history..." />;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Auditor</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Read-only activity and audit history</h1>
        <p className="mt-2 text-sm text-slate-600">Review append-only editorial and verification activity for {activeOrganization.name}. Audit records cannot be changed from this workspace.</p>
        {error ? <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div> : null}
      </header>

      <form onSubmit={(event) => { event.preventDefault(); load(); }} className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
        <label className="text-xs font-semibold text-slate-700">From<input type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} className="mt-1 block rounded-md border p-2 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-700">To<input type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} className="mt-1 block rounded-md border p-2 text-sm" /></label>
        <button className="rounded-md bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white">Apply period</button>
      </form>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4"><p className="text-xs uppercase text-slate-500">Records in report</p><p className="mt-2 text-2xl font-semibold">{report?.totalRecords || 0}</p></div>
        <div className="rounded-xl border bg-white p-4"><p className="text-xs uppercase text-slate-500">Action types</p><p className="mt-2 text-2xl font-semibold">{report?.actions?.length || 0}</p></div>
        <div className="rounded-xl border bg-white p-4"><p className="text-xs uppercase text-slate-500">Generated</p><p className="mt-2 text-sm font-medium">{report?.generatedAt ? new Date(report.generatedAt).toLocaleString() : "—"}</p></div>
      </section>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><ClipboardCheck className="h-4 w-4" />Recent immutable activity</h2>
        {records.length ? <div className="mt-4 divide-y">{records.map((record) => <article key={`${record.recordType}-${record._id}`} className="py-3">
          <div className="flex flex-wrap justify-between gap-2"><p className="font-medium text-slate-900">{record.summary}</p><time className="text-xs text-slate-500">{new Date(record.createdAt).toLocaleString()}</time></div>
          <p className="mt-1 text-xs capitalize text-slate-500">{record.recordType} · {record.action} · {record.actor?.fullName || "System"}</p>
        </article>)}</div> : <p className="mt-3 text-sm text-slate-500">No audit activity for this period.</p>}
      </section>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="font-semibold text-slate-900">Activity report by action</h2>
        {report?.actions?.length ? <ul className="mt-3 divide-y">{report.actions.map((entry) => <li key={entry.action} className="flex justify-between py-2 text-sm"><span>{entry.action}</span><span className="font-semibold">{entry.count}</span></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No activity totals available.</p>}
      </section>
    </div>
  );
}
