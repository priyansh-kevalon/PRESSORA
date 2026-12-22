import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Globe,
  Layers,
  LayoutTemplate,
  MapPin,
  Printer,
  ShieldCheck,
  Users,
} from "lucide-react";
import OverviewStatCards from "./OverviewStatCards.jsx";
import QuickActionsBar from "./QuickActionsBar.jsx";
import EditorialWorkflowPanel from "./EditorialWorkflowPanel.jsx";
import EditorPendingReviewsPanel from "./EditorPendingReviewsPanel.jsx";
import ArticleStatusBadge from "./ArticleStatusBadge.jsx";
import ArticleActivityChart from "./ArticleActivityChart.jsx";
import ActivityTimeline from "./ActivityTimeline.jsx";
import RecentArticlesTable from "./RecentArticlesTable.jsx";
import BharatFilterBar from "./BharatFilterBar.jsx";
import useBharatMetaFilters from "../../hooks/useBharatMetaFilters.js";
import {
  buildEditorialBharatBreakdown,
  buildNewspapersByIdMap,
  filterArticlesByBharatMeta,
} from "../../utils/bharatMeta.js";

const DECISION_STATUSES = new Set([
  "Approved",
  "Rejected",
  "Changes Requested",
  "Published",
]);

const UPCOMING_PRIORITY = {
  "Ready for Review": 0,
  Scheduled: 1,
  Draft: 2,
  Published: 3,
};

const formatDateLabel = (isoDate) => {
  if (!isoDate) return "No publish date";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "No publish date";
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const buildJournalistSummary = (members, articles) => {
  const journalistMembers = members.filter((m) => m.role === "Journalist");
  const byAuthor = new Map();

  for (const article of articles) {
    const authorId = article?.author?.id;
    if (!authorId) continue;
    const existing = byAuthor.get(authorId) || {
      authorId,
      name: article.author?.fullName || "Unknown",
      submitted: 0,
      underReview: 0,
      approved: 0,
      published: 0,
    };
    if (article.status === "Submitted" || article.status === "Under Review") {
      existing.submitted += 1;
    }
    if (article.status === "Under Review") existing.underReview += 1;
    if (article.status === "Approved") existing.approved += 1;
    if (article.status === "Published") existing.published += 1;
    byAuthor.set(authorId, existing);
  }

  const rows = journalistMembers.map((m) => {
    const stats = byAuthor.get(m.user?.id) || {
      authorId: m.user?.id,
      name: m.user?.fullName || "Unknown",
      submitted: 0,
      underReview: 0,
      approved: 0,
      published: 0,
    };
    return { ...stats, email: m.user?.email || "" };
  });

  for (const [authorId, stats] of byAuthor.entries()) {
    if (!rows.some((r) => r.authorId === authorId)) {
      rows.push({ ...stats, email: "" });
    }
  }

  return rows
    .sort(
      (a, b) =>
        b.submitted + b.approved + b.published - (a.submitted + a.approved + a.published)
    )
    .slice(0, 6);
};

const ChiefEditorDashboardWorkspace = ({
  overview,
  workflow,
  pendingReviewArticles = [],
  articles = [],
  decisionPool = [],
  newspapers = [],
  members = [],
  activities = [],
  hasOrganization,
  onCreateArticle,
  onWorkflowAction,
  busyArticleId = "",
}) => {
  const {
    filters: bharatFilters,
    states,
    districts,
    languages,
    hasActiveFilters: hasBharatFilters,
    setLanguage: setBharatLanguage,
    setState: setBharatState,
    setDistrict: setBharatDistrict,
    resetFilters: resetBharatFilters,
  } = useBharatMetaFilters();

  const newspapersById = useMemo(
    () => buildNewspapersByIdMap(newspapers),
    [newspapers]
  );

  const sourcePool = decisionPool.length > 0 ? decisionPool : articles;

  const filteredPool = useMemo(
    () =>
      filterArticlesByBharatMeta(sourcePool, {
        ...bharatFilters,
        newspapersById,
      }),
    [sourcePool, bharatFilters, newspapersById]
  );

  const filteredPendingReview = useMemo(
    () =>
      filterArticlesByBharatMeta(pendingReviewArticles, {
        ...bharatFilters,
        newspapersById,
      }),
    [pendingReviewArticles, bharatFilters, newspapersById]
  );

  const filteredRecentArticles = useMemo(
    () =>
      filterArticlesByBharatMeta(articles, {
        ...bharatFilters,
        newspapersById,
      }),
    [articles, bharatFilters, newspapersById]
  );

  const editorialBharat = useMemo(
    () => buildEditorialBharatBreakdown(filteredPool, newspapers, languages),
    [filteredPool, newspapers, languages]
  );

  const recentDecisions = [...filteredPool]
    .filter(
      (art) =>
        DECISION_STATUSES.has(art?.status) ||
        Boolean(art?.latestEditorialFeedback?.decision)
    )
    .sort(
      (a, b) =>
        new Date(
          b.reviewedAt || b.approvedAt || b.rejectedAt || b.publishedAt || b.updatedAt
        ).getTime() -
        new Date(
          a.reviewedAt || a.approvedAt || a.rejectedAt || a.publishedAt || a.updatedAt
        ).getTime()
    )
    .slice(0, 5);

  const awaitingFinalDecision = [...filteredPool]
    .filter((art) => ["Submitted", "Under Review", "Approved"].includes(art?.status))
    .sort(
      (a, b) =>
        new Date(b.submittedAt || b.updatedAt || 0).getTime() -
        new Date(a.submittedAt || a.updatedAt || 0).getTime()
    )
    .slice(0, 6);

  const journalistSubmissions = buildJournalistSummary(members, filteredPool);

  const sortedEditions = [...(overview?.recentEditions || [])].sort(
    (a, b) =>
      (UPCOMING_PRIORITY[a?.status] ?? 9) - (UPCOMING_PRIORITY[b?.status] ?? 9)
  );
  const recentEditionId = overview?.recentEditions?.[0]?.id || "";

  return (
    <div className="space-y-6">
      <OverviewStatCards
        stats={overview?.stats}
        workflowStages={workflow?.stages || []}
        role="Chief Editor"
      />

      <QuickActionsBar
        hasOrganization={hasOrganization}
        recentEditionId={recentEditionId}
        role="Chief Editor"
        onCreateArticle={onCreateArticle}
      />

      <EditorialWorkflowPanel
        stages={workflow?.stages || []}
        role="Chief Editor"
      />

      <EditorPendingReviewsPanel
        articles={filteredPendingReview}
        totalPending={
          hasBharatFilters
            ? filteredPendingReview.length
            : (overview?.stats?.pendingReview ?? 0)
        }
      />

      <section
        aria-label="Articles awaiting final editorial decision"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                Awaiting Final Editorial Decision
              </h2>
              <p className="text-[11px] text-slate-500">
                Submitted, in-review, and approved stories that still need senior editorial action.
              </p>
            </div>
          </div>
          <Link to="/dashboard/review" className="text-xs font-semibold text-blue-700 hover:underline">
            Open review queue
          </Link>
        </div>

        {awaitingFinalDecision.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            No articles are currently awaiting a final editorial decision.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2 font-semibold">Article</th>
                  <th className="px-2 py-2 font-semibold">Status</th>
                  <th className="px-2 py-2 font-semibold">Reviewer</th>
                  <th className="px-2 py-2 font-semibold">Updated</th>
                </tr>
              </thead>
              <tbody>
                {awaitingFinalDecision.map((article) => (
                  <tr key={article.id} className="border-b border-slate-50 text-slate-700">
                    <td className="px-2 py-2.5">
                      <Link to={`/dashboard/articles/${article.id}`} className="font-medium text-[#0B132B] hover:underline">
                        {article.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">{article.author?.fullName || "Unknown author"}</p>
                    </td>
                    <td className="px-2 py-2.5"><ArticleStatusBadge status={article.status} /></td>
                    <td className="px-2 py-2.5">{article.assignedReviewer?.fullName || "Unassigned"}</td>
                    <td className="px-2 py-2.5">{formatDateLabel(article.updatedAt || article.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="space-y-4">
        <BharatFilterBar
          title="Editorial Language & Regional Filter"
          subtitle="Filter review queues, workload distribution, and desk articles by language, state, or district"
          filters={bharatFilters}
          states={states}
          districts={districts}
          languages={languages}
          onLanguageChange={setBharatLanguage}
          onStateChange={setBharatState}
          onDistrictChange={setBharatDistrict}
          onReset={resetBharatFilters}
          hasActiveFilters={hasBharatFilters}
        />
        <section aria-label="Editorial Geographic Coverage & Language Workload" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">Articles by Language</h2>
                  <p className="text-[11px] text-slate-500">Language-wise editorial workload across active stories</p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">{editorialBharat.totalArticles} stories</span>
            </div>
            {editorialBharat.byLanguage.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">No editorial articles matched the selected language or regional filters.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {editorialBharat.byLanguage.map((row) => (
                  <li key={row.language} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[#0B132B]">{row.label}</span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      {row.awaitingReview > 0 && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-800">{row.awaitingReview} review</span>}
                      {row.approved > 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-800">{row.approved} approved</span>}
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">{row.published} published</span>
                      <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-700">{row.total} total</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">Articles by State / UT</h2>
                  <p className="text-[11px] text-slate-500">Geographic coverage of editorial content ({editorialBharat.coveredDistrictsCount} districts)</p>
                </div>
              </div>
              <Link to="/dashboard/articles" className="text-xs font-semibold text-blue-700 hover:underline">Explore All</Link>
            </div>
            {editorialBharat.byState.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">Link articles to regional newspapers to track State and District coverage.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {editorialBharat.byState.slice(0, 6).map((row) => (
                  <li key={row.state} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#0B132B]">{row.state}</span>
                        {row.stateCode && <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">{row.stateCode}</span>}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{row.districtsCount} district{row.districtsCount === 1 ? "" : "s"} • {row.newspapers} newspaper{row.newspapers === 1 ? "" : "s"}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      {row.awaitingReview > 0 && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-800">{row.awaitingReview} review</span>}
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">{row.published} published</span>
                      <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-700">{row.total} total</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section aria-label="Recent Editorial Decisions" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
          <CheckCircle2 className="h-4 w-4 text-blue-700" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">Recent Editorial Decisions</h2>
            <p className="text-[11px] text-slate-500">Latest approval, rejection, and change-request actions from the team</p>
          </div>
        </div>
        {recentDecisions.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">No editorial decisions recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2 font-semibold">Article</th>
                  <th className="px-2 py-2 font-semibold">Decision</th>
                  <th className="px-2 py-2 font-semibold">By</th>
                  <th className="px-2 py-2 font-semibold">When</th>
                  <th className="px-2 py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {recentDecisions.map((article) => {
                  const feedback = article.latestEditorialFeedback;
                  const decision = feedback?.decision || article.status;
                  const actor = feedback?.actor?.fullName || article.reviewedBy?.fullName || article.approvedBy?.fullName || article.rejectedBy?.fullName || article.publishedBy?.fullName || "—";
                  const when = feedback?.actedAt || article.reviewedAt || article.approvedAt || article.rejectedAt || article.publishedAt || article.updatedAt;
                  return (
                    <tr key={article.id} className="border-b border-slate-50 text-slate-700">
                      <td className="px-2 py-2.5">
                        <Link to={`/dashboard/articles/${article.id}`} className="font-medium text-[#0B132B] hover:underline">{article.title}</Link>
                        <p className="mt-0.5 text-[11px] text-slate-500">{article.author?.fullName || "Unknown author"}</p>
                      </td>
                      <td className="px-2 py-2.5"><ArticleStatusBadge status={decision} /></td>
                      <td className="px-2 py-2.5">{actor}</td>
                      <td className="px-2 py-2.5">{formatDateLabel(when)}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {["Submitted", "Under Review"].includes(article.status) && (
                            <button type="button" disabled={busyArticleId === article.id} onClick={() => onWorkflowAction?.("approve", article)} className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60">Approve</button>
                          )}
                          {article.status === "Under Review" && (
                            <button type="button" disabled={busyArticleId === article.id} onClick={() => onWorkflowAction?.("request-changes", article)} className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60">Request changes</button>
                          )}
                          <Link to={`/dashboard/articles/${article.id}`} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50">Open</Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-label="Recent Activity and Publication Pipeline" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <ArticleActivityChart title="Article Activity (Last 7 Days)" subtitle="Created vs published articles across the newsroom" role="Editor" />
          <RecentArticlesTable articles={filteredRecentArticles} />
        </div>
        <div className="lg:col-span-4">
          <ActivityTimeline activities={activities} />
        </div>
      </section>

      <section aria-label="Journalist Submissions and Upcoming Editions" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
            <Users className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">Journalist Workload</h2>
              <p className="text-[11px] text-slate-500">Submission, review, approval, and publication counts by journalist</p>
            </div>
          </div>
          {journalistSubmissions.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">No journalist members or submissions found for this organization yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-500">
                    <th className="px-2 py-2 font-semibold">Journalist</th>
                    <th className="px-2 py-2 font-semibold">In Pipeline</th>
                    <th className="px-2 py-2 font-semibold">Under Review</th>
                    <th className="px-2 py-2 font-semibold">Approved</th>
                    <th className="px-2 py-2 font-semibold">Published</th>
                  </tr>
                </thead>
                <tbody>
                  {journalistSubmissions.map((row) => (
                    <tr key={row.authorId || row.email || row.name} className="border-b border-slate-50 text-slate-700">
                      <td className="px-2 py-2.5">
                        <p className="font-medium text-[#0B132B]">{row.name}</p>
                        {row.email && <p className="text-[11px] text-slate-500">{row.email}</p>}
                      </td>
                      <td className="px-2 py-2.5 font-semibold">{row.submitted}</td>
                      <td className="px-2 py-2.5">{row.underReview}</td>
                      <td className="px-2 py-2.5">{row.approved}</td>
                      <td className="px-2 py-2.5">{row.published}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#0B132B]">Upcoming Editions</h2>
                <p className="text-[11px] text-slate-500">Next publication windows and readiness</p>
              </div>
            </div>
            <Link to="/dashboard/editions" className="text-xs font-semibold text-blue-700 hover:underline">View all</Link>
          </div>
          {sortedEditions.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">No editions scheduled yet. Create an edition to plan upcoming publication.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {sortedEditions.slice(0, 5).map((edition) => (
                <li key={edition.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0B132B]">{edition.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{edition.newspaper?.name || "Unknown newspaper"} • {formatDateLabel(edition.publishDate)}</p>
                    </div>
                    <ArticleStatusBadge status={edition.status} />
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">{edition.articleCount || 0} articles assigned</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-label="Print Production Tools" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">Print Production Tools</h2>
              <p className="mt-0.5 text-xs text-slate-500">Templates, page design, and print previews for approved editorial content.</p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600">Production desk</span>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Link to="/dashboard/templates" className="group rounded-2xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-blue-200 hover:bg-blue-50/40">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm ring-1 ring-slate-200"><LayoutTemplate className="h-5 w-5" aria-hidden="true" /></span>
              <div><p className="text-sm font-semibold text-[#0B132B]">Page Templates</p><p className="text-[11px] text-slate-500">Reusable print layouts</p></div>
            </div>
          </Link>
          <Link to={recentEditionId ? `/dashboard/editions/${recentEditionId}/pages` : "/dashboard/editions"} className="group rounded-2xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-blue-200 hover:bg-blue-50/40">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm ring-1 ring-slate-200"><Layers className="h-5 w-5" aria-hidden="true" /></span>
              <div><p className="text-sm font-semibold text-[#0B132B]">Page Designer</p><p className="text-[11px] text-slate-500">{recentEditionId ? "Open latest edition layout" : "Select an edition layout"}</p></div>
            </div>
          </Link>
          <Link to={recentEditionId ? `/dashboard/editions/${recentEditionId}/print` : "/dashboard/editions"} className="group rounded-2xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-blue-200 hover:bg-blue-50/40">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm ring-1 ring-slate-200"><Printer className="h-5 w-5" aria-hidden="true" /></span>
              <div><p className="text-sm font-semibold text-[#0B132B]">Print Preview</p><p className="text-[11px] text-slate-500">{recentEditionId ? "Open latest edition preview" : "Pick an edition to preview"}</p></div>
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
};

export default ChiefEditorDashboardWorkspace;
