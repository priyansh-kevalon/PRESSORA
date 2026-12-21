import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import {
  assignVerificationReport,
  listAssignableVerificationOfficers,
  listVerificationReports,
} from "../../services/verificationService.js";

const reportId = (report) => String(report?.id || report?._id || "");

export default function VerificationSupervisorWorkspace() {
  const [reports, setReports] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [selected, setSelected] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [reportResponse, officerResponse] = await Promise.all([
        listVerificationReports({ page: 1, limit: 50 }),
        listAssignableVerificationOfficers(),
      ]);
      setReports(reportResponse?.data?.reports || []);
      setOfficers(officerResponse?.data?.officers || []);
    } catch (requestError) {
      setError(requestError?.message || "Unable to load supervisor workload.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const workload = useMemo(() => {
    const counts = new Map(officers.map((officer) => [officer.id, 0]));
    for (const report of reports) {
      const assignedId = String(report.assignedOfficer?.id || report.assignedOfficer?._id || "");
      if (counts.has(assignedId)) counts.set(assignedId, counts.get(assignedId) + 1);
    }
    return counts;
  }, [officers, reports]);

  const assign = async (report) => {
    const id = reportId(report);
    const officerId = selected[id];
    if (!officerId) return;
    setError("");
    setNotice("");
    try {
      await assignVerificationReport(id, officerId, report.assignmentVersion || 0);
      setNotice("Verification report assigned.");
      await load();
    } catch (requestError) {
      setError(requestError?.message || "Unable to assign report.");
    }
  };

  if (loading) return <LoadingSpinner label="Loading verification supervisor workspace..." />;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Verification Supervisor</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Verification workload and oversight</h1>
        <p className="mt-2 text-sm text-slate-600">Assign organization verification reports to active Verification Officers, monitor workload, and review the existing evidence and fact-check workflow. This role cannot approve or publish articles.</p>
        {error ? <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div> : null}
        {notice ? <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
      </header>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><ShieldCheck className="h-4 w-4" />Officer workload</h2>
        {officers.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{officers.map((officer) => <div key={officer.id} className="rounded-xl border bg-slate-50 p-4"><p className="font-medium">{officer.fullName}</p><p className="mt-2 text-2xl font-semibold">{workload.get(officer.id) || 0}</p><p className="text-xs text-slate-500">assigned report(s)</p></div>)}</div> : <p className="mt-3 text-sm text-slate-500">No active Verification Officers are members of this organization.</p>}
      </section>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="font-semibold text-slate-900">Organization verification queue</h2>
        {reports.length ? <div className="mt-4 divide-y">{reports.map((report) => {
          const id = reportId(report);
          const assigned = report.assignedOfficer?.fullName || "Unassigned";
          return <article key={id} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="font-medium text-slate-900">{report.article?.title || "Verification report"}</p>
              <p className="mt-1 text-xs capitalize text-slate-500">{report.jobStatus} · {report.reviewStatus?.replaceAll("_", " ")} · Risk: {report.riskLevel}</p>
              <p className="mt-1 text-xs text-slate-600">Assigned: {assigned}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/dashboard/verification/reports/${id}`} className="rounded-md border px-3 py-1.5 text-xs font-semibold">Review report</Link>
              <select aria-label={`Assign report ${id}`} value={selected[id] || report.assignedOfficer?.id || report.assignedOfficer?._id || ""} onChange={(event) => setSelected({ ...selected, [id]: event.target.value })} className="rounded-md border p-1.5 text-xs">
                <option value="">Select officer</option>
                {officers.map((officer) => <option key={officer.id} value={officer.id}>{officer.fullName}</option>)}
              </select>
              <button type="button" onClick={() => assign(report)} disabled={!officers.length || !selected[id]} className="rounded-md bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Assign</button>
            </div>
          </article>;
        })}</div> : <p className="mt-3 text-sm text-slate-500">No verification reports are available for this organization.</p>}
      </section>
    </div>
  );
}
