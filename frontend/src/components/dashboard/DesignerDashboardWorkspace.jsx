import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock3, FileText, Layers, LayoutTemplate, Palette, Printer } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { fetchEditions } from "../../services/editionService.js";
import { fetchEditionProductionStatus } from "../../services/newspaperPageService.js";
import { fetchNewspaperTemplates } from "../../services/newspaperTemplateService.js";
import { fetchMyScopedAssignments } from "../../services/scopedAssignmentService.js";
import { useOrganization } from "../../hooks/useOrganization.js";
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
const isDone = (status) => ["Ready for Review", "Approved", "Scheduled", "Published", "Archived"].includes(status);

function scopeLabel(assignment) {
  if (assignment.scopeType === "state") return `State: ${assignment.scopeKey || assignment.resource?.key || "Unspecified"}`;
  if (assignment.scopeType === "publication") return `Publication: ${assignment.resource?.label || "Assigned"}`;
  if (assignment.scopeType === "edition") return `Edition: ${assignment.resource?.label || "Assigned"}`;
  return `${assignment.scopeType}: ${assignment.resource?.label || assignment.scopeKey || "Assigned"}`;
}

export default function DesignerDashboardWorkspace({ hasOrganization }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [editions, setEditions] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [productionReports, setProductionReports] = useState({});
  const { activeOrganization } = useOrganization();

  useEffect(() => {
    let mounted = true;
    if (!hasOrganization) {
      setLoading(false);
      return undefined;
    }
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [aRes, eRes, tRes] = await Promise.all([
          fetchMyScopedAssignments(activeOrganization?.id),
          fetchEditions({ limit: 100 }),
          fetchNewspaperTemplates({ status: "All", sort: "builtInFirst" }),
        ]);
        if (!mounted) return;
        setAssignments(Array.isArray(aRes?.data?.assignments) ? aRes.data.assignments : []);
        const editionList = Array.isArray(eRes?.data?.editions) ? eRes.data.editions : [];
        setEditions(editionList);
        setTemplates(Array.isArray(tRes) ? tRes : []);
        const reportEntries = await Promise.all(
          editionList.slice(0, 8).map(async (edition) => {
            const response = await fetchEditionProductionStatus(edition.id);
            return [edition.id, response?.data?.report || null];
          })
        );
        if (mounted) setProductionReports(Object.fromEntries(reportEntries));
      } catch (e) {
        if (mounted) setError(e?.response?.data?.message || e?.message || "Failed to load designer workspace.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [activeOrganization?.id, hasOrganization]);

  const stats = useMemo(() => {
    const pending = editions.filter((e) => !isDone(e.status)).length;
    const completed = editions.filter((e) => isDone(e.status)).length;
    const withPages = editions.filter((e) => Number(e.pageCount || 0) > 0).length;
    return { pending, completed, withPages, templates: templates.length, assigned: assignments.length };
  }, [editions, templates, assignments]);

  const recent = useMemo(() => editions.slice(0, 8), [editions]);

  if (!hasOrganization) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Select or create an organization to use the designer workspace.</div>;
  }
  if (loading) return <LoadingSpinner label="Loading design workspace..." />;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">Designer</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900">Design workspace</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-600">Work on assigned edition/page designs using approved templates. Access is limited to your organization and scoped assignments. Save layouts in the page designer and use print preview before handoff.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/dashboard/templates" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><LayoutTemplate className="h-4 w-4" />Templates</Link>
            <Link to="/dashboard/editions" className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-3 py-2 text-sm font-semibold text-white hover:bg-[#16224a]"><Layers className="h-4 w-4" />Assigned editions</Link>
          </div>
        </div>
        {error ? <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Assigned scopes", stats.assigned, Palette],
          ["Pending design", stats.pending, Clock3],
          ["Completed/ready", stats.completed, CheckCircle2],
          ["Editions with pages", stats.withPages, FileText],
          ["Available templates", stats.templates, LayoutTemplate],
        ].map(([label, value, Icon]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><Icon className="h-4 w-4 text-slate-400" /></div>
            <p className="mt-3 text-2xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Assigned design tasks</h3>
            <p className="mt-1 text-sm text-slate-500">Editions/pages in your scope. Save layouts in the page designer and use print preview for checks.</p>
          </div>
          <div className="mt-4 space-y-3">
            {recent.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-500">No assigned editions found. Ask an Admin to assign a publication/state/edition scope.</p> : recent.map((e) => (
              <div key={e.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900">{e.name || e.editionCode || "Edition"}</p>
                    <p className="mt-1 text-xs text-slate-500">{e.newspaper?.name || "Publication"} • {formatEditionCoverageDisplay(e)} • {e.language || "—"}</p>
                  </div>
                  <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badge(e.status)}`}>{e.status || "Draft"}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{Number(e.pageCount || 0)} pages</span>
                  <span>•</span>
                  <span>{isDone(e.status) ? "Design completed/handed off" : "Design pending"}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link to={`/dashboard/editions/${e.id}/pages`} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#16224a]"><Palette className="h-3.5 w-3.5" />Open designer</Link>
                  <Link to={`/dashboard/editions/${e.id}/print`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-3.5 w-3.5" />Print preview</Link>
                </div>
                {productionReports[e.id]?.issueReports?.length ? (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-semibold text-amber-900">Prepress feedback</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-amber-900">
                      {productionReports[e.id].issueReports.slice(-3).map((item) => (
                        <li key={item.id}>{item.description}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">Assigned scope</h3>
            <p className="mt-1 text-sm text-slate-500">Only these assignments are accessible.</p>
            <div className="mt-4 space-y-2">
              {assignments.length === 0 ? <p className="text-sm text-slate-500">No active assignments.</p> : assignments.slice(0, 8).map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                  <p className="font-medium text-slate-800">{scopeLabel(a)}</p>
                  <p className="mt-0.5 text-xs text-slate-500 capitalize">{String(a.scopeType || "").replace("_", " ")}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-semibold text-slate-900">Templates available</h3>
            <p className="mt-1 text-sm text-slate-500">Built-in and organization templates (read-only for this role).</p>
            <div className="mt-4 space-y-2">
              {templates.slice(0, 6).map((t) => (
                <div key={t._id || t.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2">
                  <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800">{t.name}</p><p className="text-xs text-slate-500">{t.category || "Template"} • {t.pageSize || "A4"} • {t.orientation || "portrait"}</p></div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${t.isBuiltIn ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-700"}`}>{t.isBuiltIn ? "Built-in" : "Org"}</span>
                </div>
              ))}
              {templates.length === 0 ? <p className="text-sm text-slate-500">No templates available.</p> : null}
            </div>
            <Link to="/dashboard/templates" className="mt-4 inline-flex text-xs font-semibold text-blue-700 hover:underline">View all templates</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
