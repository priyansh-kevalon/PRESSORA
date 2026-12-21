import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, CheckCircle2, Clock3, Layers, Printer, ShieldCheck } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import {
  fetchEditionProductionStatus,
  reportEditionProductionIssue,
  runEditionProductionCheck,
} from "../../services/newspaperPageService.js";
import { fetchEditions } from "../../services/editionService.js";
import { fetchMyScopedAssignments } from "../../services/scopedAssignmentService.js";
import { formatEditionCoverageDisplay } from "../../utils/bharatMeta.js";

const STATUS_STYLE = {
  Draft: "border-slate-200 bg-slate-50 text-slate-700",
  "In Progress": "border-sky-200 bg-sky-50 text-sky-800",
  "Ready for Review": "border-amber-200 bg-amber-50 text-amber-800",
  Approved: "border-indigo-200 bg-indigo-50 text-indigo-800",
  Scheduled: "border-purple-200 bg-purple-50 text-purple-800",
  Published: "border-emerald-200 bg-emerald-50 text-emerald-800",
  Archived: "border-slate-200 bg-slate-100 text-slate-600",
};

const badge = (status) => STATUS_STYLE[status] || STATUS_STYLE.Draft;

function scopeLabel(assignment) {
  if (assignment.scopeType === "state") return `State: ${assignment.scopeKey || assignment.resource?.key || "Unspecified"}`;
  if (assignment.scopeType === "publication") return `Publication: ${assignment.resource?.label || "Assigned"}`;
  if (assignment.scopeType === "edition") return `Edition: ${assignment.resource?.label || "Assigned"}`;
  return `${assignment.scopeType}: ${assignment.resource?.label || assignment.scopeKey || "Assigned"}`;
}

export default function PrepressDashboardWorkspace({ hasOrganization }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [editions, setEditions] = useState([]);
  const [checks, setChecks] = useState({}); // editionId -> {loading, issues, pageCount}
  const [issueDrafts, setIssueDrafts] = useState({});
  const [issueSubmitting, setIssueSubmitting] = useState({});

  useEffect(() => {
    let mounted = true;
    if (!hasOrganization) { setLoading(false); return undefined; }
    (async () => {
      setLoading(true); setError("");
      try {
        const [aRes, eRes] = await Promise.all([
          fetchMyScopedAssignments(),
          fetchEditions({ limit: 100 }),
        ]);
        if (!mounted) return;
        const list = Array.isArray(eRes?.data?.editions) ? eRes.data.editions : [];
        setAssignments(Array.isArray(aRes?.data?.assignments) ? aRes.data.assignments : []);
        setEditions(list);
        const reportEntries = await Promise.all(
          list.slice(0, 10).map(async (edition) => {
            const response = await fetchEditionProductionStatus(edition.id);
            return [edition.id, response?.data?.report || null];
          })
        );
        if (mounted) {
          setChecks(Object.fromEntries(reportEntries.map(([id, report]) => [
            id,
            report?.latestCheck
              ? {
                  issues: report.latestCheck.issues || [],
                  pageCount: report.latestCheck.pageCount,
                  checkedAt: report.latestCheck.checkedAt,
                  status: report.latestCheck.status,
                  issueReports: report.issueReports || [],
                }
              : { issueReports: report?.issueReports || [] },
          ])));
        }
      } catch (e) {
        if (mounted) setError(e?.response?.data?.message || e?.message || "Failed to load prepress workspace.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [hasOrganization]);

  const runCheck = async (editionId) => {
    setChecks((p) => ({ ...p, [editionId]: { ...(p[editionId] || {}), loading: true, error: "" } }));
    try {
      const response = await runEditionProductionCheck(editionId);
      const report = response?.data?.report || null;
      const latestCheck = report?.latestCheck || {};
      setChecks((p) => ({
        ...p,
        [editionId]: {
          loading: false,
          issues: latestCheck.issues || [],
          pageCount: latestCheck.pageCount ?? 0,
          checkedAt: latestCheck.checkedAt || new Date().toISOString(),
          status: latestCheck.status || "needs_attention",
          issueReports: report?.issueReports || [],
        },
      }));
    } catch (e) {
      setChecks((p) => ({ ...p, [editionId]: { loading: false, issues: [], error: e?.response?.data?.message || e?.message || "Validation failed." } }));
    }
  };

  const stats = useMemo(() => {
    const pending = editions.filter((e) => checks[e.id]?.status !== "ready").length;
    const completed = editions.filter((e) => checks[e.id]?.status === "ready").length;
    const checked = Object.values(checks).filter((c) => c?.checkedAt).length;
    const issueCount = Object.values(checks).reduce((n, c) => n + (Array.isArray(c?.issues) ? c.issues.length : 0), 0);
    return { pending, completed, checked, issueCount, assigned: assignments.length };
  }, [editions, checks, assignments]);

  const submitIssue = async (editionId) => {
    const description = String(issueDrafts[editionId] || "").trim();
    if (!description) return;
    setIssueSubmitting((state) => ({ ...state, [editionId]: true }));
    try {
      const response = await reportEditionProductionIssue(editionId, description);
      const report = response?.data?.report || null;
      setChecks((state) => ({
        ...state,
        [editionId]: {
          ...(state[editionId] || {}),
          issueReports: report?.issueReports || [],
        },
      }));
      setIssueDrafts((state) => ({ ...state, [editionId]: "" }));
    } catch (e) {
      setChecks((state) => ({
        ...state,
        [editionId]: {
          ...(state[editionId] || {}),
          error: e?.response?.data?.message || e?.message || "Unable to report production issue.",
        },
      }));
    } finally {
      setIssueSubmitting((state) => ({ ...state, [editionId]: false }));
    }
  };

  if (!hasOrganization) return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Select or create an organization to use the prepress workspace.</div>;
  if (loading) return <LoadingSpinner label="Loading prepress workspace..." />;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">Prepress Operator</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900">Prepress production dashboard</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-600">Validate assigned editions/pages for print readiness. This role can preview and flag production issues but cannot approve editorial articles or publish editions.</p>
          </div>
          <Link to="/dashboard/editions" className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-3 py-2 text-sm font-semibold text-white hover:bg-[#16224a]"><Layers className="h-4 w-4" />Assigned editions</Link>
        </div>
        {error ? <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[ ["Assigned scopes", stats.assigned, ShieldCheck], ["Pending production", stats.pending, Clock3], ["Completed/closed", stats.completed, CheckCircle2], ["Checked editions", stats.checked, Printer], ["Issues found", stats.issueCount, AlertTriangle] ].map(([label, value, Icon]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><Icon className="h-4 w-4 text-slate-400" /></div>
            <p className="mt-3 text-2xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Assigned approved editions/pages</h3>
          <p className="mt-1 text-sm text-slate-500">Run print-readiness checks, open print preview, and report production issues to editorial/design roles.</p>
          <div className="mt-4 space-y-3">
            {editions.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-500">No assigned editions found.</p> : editions.slice(0, 10).map((e) => {
              const check = checks[e.id];
              const issues = Array.isArray(check?.issues) ? check.issues : [];
              return (
                <div key={e.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900">{e.name || e.editionCode || "Edition"}</p>
                      <p className="mt-1 text-xs text-slate-500">{e.newspaper?.name || "Publication"} • {formatEditionCoverageDisplay(e)} • {e.language || "—"}</p>
                    </div>
                    <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badge(e.status)}`}>{e.status || "Draft"}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => runCheck(e.id)} disabled={check?.loading} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{check?.loading ? "Checking..." : "Run readiness check"}</button>
                    <Link to={`/dashboard/editions/${e.id}/print`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#16224a]"><Printer className="h-3.5 w-3.5" />Print preview</Link>
                  </div>
                  {check?.error ? <p className="mt-3 text-xs text-rose-700">{check.error}</p> : null}
                  <div className="mt-3 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700" htmlFor={`production-issue-${e.id}`}>Report an issue to editorial/design</label>
                    <textarea
                      id={`production-issue-${e.id}`}
                      rows={2}
                      maxLength={1000}
                      value={issueDrafts[e.id] || ""}
                      onChange={(event) => setIssueDrafts((state) => ({ ...state, [e.id]: event.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                      placeholder="Describe the production issue"
                    />
                    <button
                      type="button"
                      onClick={() => submitIssue(e.id)}
                      disabled={issueSubmitting[e.id] || !String(issueDrafts[e.id] || "").trim()}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      {issueSubmitting[e.id] ? "Reporting..." : "Report issue"}
                    </button>
                  </div>
                  {check?.checkedAt ? (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-xs font-semibold text-slate-700">Checklist: {check.status === "ready" ? "Print-ready" : `${issues.length} issue(s) found`} • Pages: {check.pageCount ?? 0}</p>
                      {issues.length > 0 ? <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600">{issues.slice(0, 6).map((it, idx) => <li key={idx}>{it}</li>)}</ul> : <p className="mt-2 text-xs text-emerald-700">No missing/invalid production elements detected by automated checks.</p>}
                    </div>
                  ) : null}
                  {check?.issueReports?.length ? (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <p className="text-xs font-semibold text-amber-900">Reported production issues</p>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900">
                        {check.issueReports.slice(-5).map((item) => <li key={item.id}>{item.description}</li>)}
                      </ul>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Assigned scope & production rules</h3>
          <div className="mt-4 space-y-2">
            {assignments.length === 0 ? <p className="text-sm text-slate-500">No active assignments.</p> : assignments.slice(0, 8).map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                <p className="font-medium text-slate-800">{scopeLabel(a)}</p>
                <p className="mt-0.5 text-xs text-slate-500 capitalize">{String(a.scopeType || "").replace("_", " ")}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
            <p className="font-semibold">Prepress guardrails</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Can view assigned approved editions/pages and run print preview/validation.</li>
              <li>Cannot modify edition metadata/status or page layouts.</li>
              <li>Cannot approve editorial articles or publish editions.</li>
              <li>Cross-organization/out-of-scope access is denied server-side.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
