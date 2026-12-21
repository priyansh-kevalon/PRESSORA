import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FileEdit,
  Globe,
  MapPin,
  MessageSquareText,
  PenLine,
  Sparkles,
} from "lucide-react";
import OverviewStatCards from "./OverviewStatCards.jsx";
import QuickActionsBar from "./QuickActionsBar.jsx";
import ArticleStatusBadge from "./ArticleStatusBadge.jsx";
import ArticleActivityChart from "./ArticleActivityChart.jsx";
import ActivityTimeline from "./ActivityTimeline.jsx";
import RecentArticlesTable from "./RecentArticlesTable.jsx";
import BharatFilterBar from "./BharatFilterBar.jsx";
import useBharatMetaFilters from "../../hooks/useBharatMetaFilters.js";
import {
  buildJournalistBharatInsights,
  buildNewspapersByIdMap,
  filterArticlesByBharatMeta,
} from "../../utils/bharatMeta.js";

const STAGE_STYLE_META = {
  Draft: { card: "border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300", dot: "bg-slate-500", bar: "bg-slate-500" },
  Submitted: { card: "border-blue-200 bg-blue-50/60 text-blue-900 hover:border-blue-300", dot: "bg-blue-600", bar: "bg-blue-600" },
  "Under Review": { card: "border-amber-200 bg-amber-50/60 text-amber-900 hover:border-amber-300", dot: "bg-amber-500", bar: "bg-amber-500" },
  "Changes Requested": { card: "border-orange-200 bg-orange-50/60 text-orange-900 hover:border-orange-300", dot: "bg-orange-600", bar: "bg-orange-600" },
  Approved: { card: "border-indigo-200 bg-indigo-50/60 text-indigo-900 hover:border-indigo-300", dot: "bg-indigo-600", bar: "bg-indigo-600" },
  Rejected: { card: "border-rose-200 bg-rose-50/60 text-rose-900 hover:border-rose-300", dot: "bg-rose-600", bar: "bg-rose-600" },
  Published: { card: "border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-300", dot: "bg-emerald-600", bar: "bg-emerald-600" },
};

const buildStageBreakdown = (workflowStages = [], articles = []) => {
  const countsByStage = (workflowStages || []).reduce((acc, item) => { acc[item.stage] = item.count ?? 0; return acc; }, {});
  const totalFromWorkflow = (workflowStages || []).reduce((sum, item) => sum + (item.count ?? 0), 0);
  const fallbackTotal = articles.length;
  const total = Math.max(totalFromWorkflow, fallbackTotal, 1);
  const normalizedStages = Object.keys(STAGE_STYLE_META).map((stage) => {
    const count = countsByStage[stage] ?? 0;
    const pct = Math.round((count / total) * 100);
    return { stage, count, pct, widthPct: (count / total) * 100, ...STAGE_STYLE_META[stage] };
  });
  return { stages: normalizedStages, total: Math.max(totalFromWorkflow, fallbackTotal, 0) };
};

const relativeTimeLabel = (isoDate) => {
  if (!isoDate) return "recently";
  const now = new Date();
  const then = new Date(isoDate);
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return then.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

const formatDateLabel = (isoDate) => {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
};

const MetricPill = ({ label, value, className }) => (
  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${className}`}>
    <span>{label}</span>
    <span className="tabular-nums">{value}</span>
  </span>
);

const BharatInsightRow = ({ icon: Icon, label, value, tone = "slate" }) => {
  const toneClass = tone === "amber" ? "bg-amber-50 text-amber-800 ring-amber-100" : tone === "blue" ? "bg-blue-50 text-blue-800 ring-blue-100" : tone === "emerald" ? "bg-emerald-50 text-emerald-800 ring-emerald-100" : "bg-slate-100 text-slate-700 ring-slate-200";
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1 ${toneClass}`}><Icon className="h-3.5 w-3.5" /></span>
        <span className="truncate text-[11px] font-medium text-slate-600">{label}</span>
      </div>
      <span className="max-w-[55%] truncate text-right text-xs font-semibold text-[#0B132B]">{value}</span>
    </div>
  );
};

const BharatContextPanel = ({ insights, activeFilterCount, onClearFilters, hasOrganization }) => {
  if (!hasOrganization) return <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs leading-5 text-slate-500">Create a newsroom to view your Bharat edition context, assigned coverage, and language mix.</div>;
  const topStates = insights.topStates.slice(0, 3);
  const topLanguages = insights.topLanguages.slice(0, 3);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <MetricPill label="Assigned" value={insights.assignedNewspapers} className="border-slate-200 bg-slate-100 text-slate-700" />
        <MetricPill label="States" value={insights.assignedStates} className="border-blue-100 bg-blue-50 text-blue-700" />
        <MetricPill label="Languages" value={insights.assignedLanguages} className="border-indigo-100 bg-indigo-50 text-indigo-700" />
        {insights.untaggedArticles > 0 && <MetricPill label="Untagged" value={insights.untaggedArticles} className="border-amber-200 bg-amber-50 text-amber-700" />}
      </div>
      <div className="space-y-2">
        <BharatInsightRow icon={MapPin} label="Primary coverage" value={insights.primaryState || "No state assigned"} tone="blue" />
        <BharatInsightRow icon={Globe} label="Primary language" value={insights.primaryLanguage || "No language assigned"} tone="emerald" />
        <BharatInsightRow icon={FileEdit} label="Untagged drafts / stories" value={insights.untaggedArticles > 0 ? `${insights.untaggedArticles} need Bharat metadata` : "All visible stories tagged"} tone={insights.untaggedArticles > 0 ? "amber" : "slate"} />
      </div>
      {topStates.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">State coverage</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{topStates.map((item) => (<span key={item.value} className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">{item.label} <span className="ml-1 tabular-nums text-slate-400">{item.count}</span></span>))}</div>
        </div>
      )}
      {topLanguages.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Language mix</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{topLanguages.map((item) => (<span key={item.value} className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">{item.label} <span className="ml-1 tabular-nums text-slate-400">{item.count}</span></span>))}</div>
        </div>
      )}
      {activeFilterCount > 0 && (
        <div className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-blue-800">{activeFilterCount} Bharat filter{activeFilterCount === 1 ? "" : "s"} active on your workspace view.</p>
            <button type="button" onClick={onClearFilters} className="text-[11px] font-semibold text-blue-700 transition hover:text-blue-900">Clear</button>
          </div>
        </div>
      )}
    </div>
  );
};

const ReporterDashboardWorkspace = ({
  overview,
  workflow,
  articles,
  personalArticlesPool = [],
  newspapers = [],
  activities = [],
  currentUserId = "",
  hasOrganization = false,
  onCreateArticle,
  onWorkflowAction,
  busyArticleId = "",
}) => {
  const { filters, updateFilter, clearFilters, activeFilterCount } = useBharatMetaFilters();
  const scopedArticles = useMemo(() => (Array.isArray(personalArticlesPool) && personalArticlesPool.length > 0 ? personalArticlesPool : articles || []), [articles, personalArticlesPool]);
  const newspapersById = useMemo(() => buildNewspapersByIdMap(newspapers), [newspapers]);
  const bharatInsights = useMemo(() => buildJournalistBharatInsights(scopedArticles, newspapers), [newspapers, scopedArticles]);
  const filteredArticles = useMemo(() => filterArticlesByBharatMeta(scopedArticles, { ...filters, organizationId: "" }, newspapersById), [filters, newspapersById, scopedArticles]);
  const filteredWorkflowArticles = useMemo(() => filterArticlesByBharatMeta(scopedArticles, { ...filters, organizationId: "" }, newspapersById), [filters, newspapersById, scopedArticles]);
  const hasActiveFilters = activeFilterCount > 0;
  const articlesForUi = hasActiveFilters ? filteredArticles : (articles || []);
  const workflowSourceArticles = hasActiveFilters ? filteredWorkflowArticles : scopedArticles;
  const { stages, total } = useMemo(() => buildStageBreakdown(workflow?.stages || [], workflowSourceArticles), [workflow?.stages, workflowSourceArticles]);
  const maxCount = Math.max(1, ...stages.map((s) => s.count));

  const recentArticles = useMemo(() => [...(articlesForUi || [])].sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)).slice(0, 8), [articlesForUi]);
  const drafts = useMemo(() => (articlesForUi || []).filter((a) => a.status === "Draft").sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)), [articlesForUi]);
  const submittedArticles = useMemo(() => (articlesForUi || []).filter((a) => a.status === "Submitted").sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)), [articlesForUi]);
  const inReviewArticles = useMemo(() => (articlesForUi || []).filter((a) => a.status === "Under Review").sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)), [articlesForUi]);
  const approvedArticles = useMemo(() => (articlesForUi || []).filter((a) => a.status === "Approved").sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)), [articlesForUi]);
  const changesRequested = useMemo(() => (articlesForUi || []).filter((a) => a.status === "Changes Requested").sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)), [articlesForUi]);
  const publishedArticles = useMemo(() => (articlesForUi || []).filter((a) => a.status === "Published").sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)), [articlesForUi]);
  const awaitingReview = useMemo(() => [...submittedArticles, ...inReviewArticles].slice(0, 6), [submittedArticles, inReviewArticles]);

  const latestDraft = drafts[0] || null;
  const nextDraftAction = changesRequested[0] || drafts[0] || null;
  const heroUpdatedAt = latestDraft?.updatedAt || latestDraft?.createdAt || recentArticles[0]?.updatedAt || recentArticles[0]?.createdAt || null;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(30,58,138,0.10),_transparent_42%),linear-gradient(135deg,_#f8fafc_0%,_#ffffff_45%,_#eff6ff_100%)]" aria-hidden="true" />
        <div className="relative grid gap-5 p-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.95fr)] lg:p-7">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-600">
                <PenLine className="h-3 w-3 text-blue-700" />Reporter Workspace
              </span>
              {overview?.organization?.name && <span className="inline-flex items-center rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700">{overview.organization.name}</span>}
            </div>
            <h2 className="mt-4 max-w-3xl font-serif text-2xl font-semibold leading-tight text-[#0B132B] sm:text-3xl">
              {hasOrganization ? "Report, submit, and track your own stories through editorial review." : "Create your newsroom to start reporting."}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Your own drafts, submissions, reviewer feedback, and approval outcomes in one place. Editorial decisions remain with authorized reviewers.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <button type="button" onClick={onCreateArticle} disabled={!hasOrganization} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#132043] disabled:cursor-not-allowed disabled:opacity-50">
                <PenLine className="h-3.5 w-3.5 text-blue-200" />Create New Article
              </button>
              {nextDraftAction ? (
                <Link to={`/dashboard/articles/${nextDraftAction._id || nextDraftAction.id}`} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white/90 px-4 py-2.5 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50">
                  <FileEdit className="h-3.5 w-3.5 text-blue-700" />
                  {nextDraftAction.status === "Changes Requested" ? "Revise Requested Changes" : "Continue Editing Draft"}
                </Link>
              ) : (
                <Link to="/dashboard/articles?mine=true" className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white/90 px-4 py-2.5 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50">
                  <ArrowRight className="h-3.5 w-3.5 text-blue-700" />View My Articles
                </Link>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/85 px-2.5 py-1 font-medium text-slate-600"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />{drafts.length} draft{drafts.length === 1 ? "" : "s"}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/85 px-2.5 py-1 font-medium text-slate-600"><span className="h-1.5 w-1.5 rounded-full bg-orange-500" />{changesRequested.length} need changes</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/85 px-2.5 py-1 font-medium text-slate-600"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" />{submittedArticles.length + inReviewArticles.length} awaiting review</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/85 px-2.5 py-1 font-medium text-slate-600"><span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />{approvedArticles.length + publishedArticles.length} approved/published</span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white/90 p-4 shadow-2xs backdrop-blur-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Current draft focus</p>
                <p className="mt-1 text-xs text-slate-500">Pick up where you left off.</p>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{latestDraft ? "Draft" : "Workspace"}</span>
            </div>
            {latestDraft ? (
              <div className="mt-4">
                <p className="line-clamp-2 font-serif text-lg font-semibold leading-snug text-[#0B132B]">{latestDraft.title}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500"><span>{latestDraft.section || "General"}</span><span className="text-slate-300">•</span><span>Updated {relativeTimeLabel(latestDraft.updatedAt || latestDraft.createdAt)}</span></div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <ArticleStatusBadge status={latestDraft.status} />
                  <Link to={`/dashboard/articles/${latestDraft._id || latestDraft.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 transition hover:text-blue-900">Open draft <ArrowRight className="h-3.5 w-3.5" /></Link>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/80 p-4">
                <p className="text-sm font-medium text-slate-700">No active draft right now.</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">Start a new article and it will appear here for quick access.</p>
              </div>
            )}
            <div className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              {heroUpdatedAt ? <span>Last newsroom update {formatDateLabel(heroUpdatedAt)}</span> : <span>Your writing activity will appear here.</span>}
            </div>
          </div>
        </div>
      </section>

      <OverviewStatCards stats={overview?.stats} personalStats={overview?.personalStats} newspaperStats={overview?.newspaperStats} editionStats={overview?.editionStats} workflowStages={workflow?.stages || []} memberCount={0} roleSummaryHint={hasActiveFilters ? `Bharat filters active across ${articlesForUi.length} visible article${articlesForUi.length === 1 ? "" : "s"}.` : ""} role="Journalist" />

      <QuickActionsBar onCreateArticle={onCreateArticle} hasOrganization={hasOrganization} role="Journalist" />

      <BharatFilterBar filters={filters} onChange={updateFilter} onClear={clearFilters} activeFilterCount={activeFilterCount} searchPlaceholder="Search my articles by title or summary..." showOrganization={false} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-4">
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="font-serif text-lg font-semibold text-[#0B132B]">My Article Workflow Status</h2><p className="mt-0.5 text-xs text-slate-500">Your own stories by editorial stage.</p></div>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold tabular-nums text-slate-600">{total} total</span>
            </div>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              {stages.map((item) => (
                <button key={item.stage} type="button" onClick={() => updateFilter("status", filters.status === item.stage ? "" : item.stage)} className={`rounded-lg border px-3 py-2.5 text-left transition ${item.card} ${filters.status === item.stage ? "ring-2 ring-blue-200 ring-offset-1" : ""}`} title={`${item.stage}: ${item.count}`}>
                  <div className="flex items-center justify-between gap-2"><span className="inline-flex items-center gap-1.5 text-[11px] font-medium"><span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />{item.stage}</span></div>
                  <div className="mt-1 flex items-baseline gap-1.5"><span className="text-lg font-semibold tabular-nums">{item.count}</span><span className="text-[10px] opacity-70">{item.pct}%</span></div>
                </button>
              ))}
            </div>
            <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
              {stages.map((item) => (
                <div key={`${item.stage}-bar`} className="grid grid-cols-[112px_1fr_36px] items-center gap-2 text-[11px]">
                  <span className="truncate text-slate-600">{item.stage}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${item.bar}`} style={{ width: `${Math.max(item.count > 0 ? 6 : 0, (item.count / maxCount) * 100)}%` }} /></div>
                  <span className="text-right font-medium tabular-nums text-slate-500">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="lg:col-span-8"><ArticleActivityChart points={overview?.activitySeries || []} rangeLabel="My reporting activity (14 days)" /></div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-1">
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex items-center justify-between gap-3"><h2 className="font-serif text-lg font-semibold text-[#0B132B]">Recent Article Activity</h2><span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">My feed</span></div>
            <p className="mt-0.5 text-xs text-slate-500">Editorial actions and updates on your own stories.</p>
          </div>
          <div className="flex-1 p-5"><ActivityTimeline activities={activities} /></div>
        </section>

        <div className="lg:col-span-2">
          <section className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div><h2 className="font-serif text-lg font-semibold text-[#0B132B]">My Recent Articles</h2><p className="mt-0.5 text-xs text-slate-500">Track your own drafts, submissions, review outcomes, and published work.</p></div>
                <Link to="/dashboard/articles?mine=true" className="inline-flex items-center gap-1 self-start text-xs font-semibold text-blue-700 transition hover:text-blue-900">Open my articles <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
            </div>
            <div className="flex-1">
              <RecentArticlesTable
                articles={recentArticles}
                currentUserId={currentUserId}
                currentUserRole="Reporter"
                busyArticleId={busyArticleId}
                onWorkflowAction={onWorkflowAction}
                onCreateArticle={onCreateArticle}
                emptyTitle="No reporter articles yet"
                emptyDescription="Start your first story. You can save drafts, submit for editorial review, and respond to requested changes here."
              />
            </div>
            {recentArticles.length > 0 && (
              <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-[11px] text-slate-500">
                Only your own articles are shown here. Editorial review/approval/publishing actions are restricted to authorized roles.
              </div>
            )}
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 ring-1 ring-blue-100"><FileEdit className="h-4 w-4" /></span>
                <div><h2 className="font-serif text-base font-semibold text-[#0B132B]">Drafts / Changes Requested</h2><p className="text-[11px] text-slate-500">Continue writing or address reviewer feedback.</p></div>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold tabular-nums text-slate-600">{drafts.length + changesRequested.length}</span>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {[...changesRequested, ...drafts].length === 0 ? (
              <div className="px-5 py-8 text-sm text-slate-500">No drafts or change requests. Your editable stories will appear here.</div>
            ) : (
              [...changesRequested, ...drafts].slice(0, 6).map((article) => (
                <div key={article._id || article.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-semibold text-[#0B132B]">{article.title}</p><ArticleStatusBadge status={article.status} /></div>
                    <p className="mt-1 text-[11px] text-slate-500">{article.section || "General"} • Updated {relativeTimeLabel(article.updatedAt || article.createdAt)}{article.workflow?.lastActionNote ? ` • ${article.workflow.lastActionNote}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link to={`/dashboard/articles/${article._id || article.id}`} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50">Open</Link>
                    {article.status === "Draft" && (
                      <button type="button" onClick={() => onWorkflowAction?.("submit", article)} disabled={busyArticleId === (article._id || article.id)} className="inline-flex items-center gap-1 rounded-md bg-[#0B132B] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#132043] disabled:opacity-60">Submit</button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700 ring-1 ring-amber-100"><MessageSquareText className="h-4 w-4" /></span>
                <div><h2 className="font-serif text-base font-semibold text-[#0B132B]">Awaiting Review & Feedback</h2><p className="text-[11px] text-slate-500">Submitted/under-review stories and reviewer feedback.</p></div>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold tabular-nums text-slate-600">{awaitingReview.length + changesRequested.length}</span>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {awaitingReview.length === 0 && changesRequested.length === 0 ? (
              <div className="px-5 py-8 text-sm text-slate-500">No stories awaiting review and no feedback right now.</div>
            ) : (
              [...awaitingReview, ...changesRequested.filter((a) => a.workflow?.lastActionNote)].slice(0, 6).map((article) => (
                <div key={`fb-${article._id || article.id}`} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-semibold text-[#0B132B]">{article.title}</p><ArticleStatusBadge status={article.status} /></div>
                  <p className="mt-1 text-[11px] text-slate-500">{article.status === "Changes Requested" ? "Reviewer requested changes" : "Awaiting editorial decision"} • {relativeTimeLabel(article.updatedAt || article.createdAt)}</p>
                  {article.workflow?.lastActionNote && <p className="mt-2 rounded-md border border-amber-100 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">{article.workflow.lastActionNote}</p>}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"><CheckCircle2 className="h-4 w-4" /></span>
              <div><h2 className="font-serif text-base font-semibold text-[#0B132B]">Approved & Published</h2><p className="text-[11px] text-slate-500">Stories cleared by editorial review or already published.</p></div>
            </div>
            <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold tabular-nums text-slate-600">{approvedArticles.length + publishedArticles.length}</span>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {[...approvedArticles, ...publishedArticles].length === 0 ? (
            <div className="px-5 py-8 text-sm text-slate-500">No approved or published stories yet.</div>
          ) : (
            [...approvedArticles, ...publishedArticles].slice(0, 6).map((article) => (
              <div key={`ap-${article._id || article.id}`} className="flex items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#0B132B]">{article.title}</p><p className="mt-1 text-[11px] text-slate-500">{article.section || "General"} • {formatDateLabel(article.updatedAt || article.createdAt)}</p></div>
                <ArticleStatusBadge status={article.status} />
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

export default ReporterDashboardWorkspace;
