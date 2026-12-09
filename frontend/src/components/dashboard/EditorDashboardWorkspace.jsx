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
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString();
};

const buildJournalistSummary = (members = [], articles = []) => {
  const byId = new Map();

  for (const m of members || []) {
    if (
      String(m?.status || "active").toLowerCase() !== "active" ||
      m?.role !== "Journalist"
    ) {
      continue;
    }
    const uid = m?.user?.id || m?.user?._id;
    if (!uid) continue;
    byId.set(String(uid), {
      id: String(uid),
      fullName: m.user.fullName || "Journalist",
      total: 0,
      awaitingReview: 0,
      changesRequested: 0,
      published: 0,
    });
  }

  for (const art of articles || []) {
    const uid = art?.author?.id || art?.author?._id;
    if (!uid) continue;
    const key = String(uid);
    const existing = byId.get(key) || {
      id: key,
      fullName: art.author?.fullName || "Contributor",
      total: 0,
      awaitingReview: 0,
      changesRequested: 0,
      published: 0,
    };
    existing.total += 1;
    if (art.status === "Submitted" || art.status === "Under Review") {
      existing.awaitingReview += 1;
    } else if (art.status === "Changes Requested") {
      existing.changesRequested += 1;
    } else if (art.status === "Published") {
      existing.published += 1;
    }
    byId.set(key, existing);
  }

  return Array.from(byId.values())
    .sort((a, b) => b.awaitingReview - a.awaitingReview || b.total - a.total)
    .slice(0, 6);
};

const EditorDashboardWorkspace = ({
  overview,
  workflow,
  pendingReviewArticles = [],
  articles = [],
  decisionPool = [],
  newspapers = [],
  members = [],
  activities = [],
  currentUserId = "",
  hasOrganization,
  onCreateArticle,
  onWorkflowAction,
  busyArticleId = "",
}) => {
  const {
    states,
    districts,
    languages,
    filters: bharatFilters,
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
        role="Editor"
      />

      <QuickActionsBar
        hasOrganization={hasOrganization}
        recentEditionId={recentEditionId}
        role="Editor"
        onCreateArticle={onCreateArticle}
      />

      <EditorialWorkflowPanel
        stages={workflow?.stages || []}
        role="Editor"
      />

      {/* Editorial Review Queue */}
      <EditorPendingReviewsPanel
        articles={filteredPendingReview}
        totalPending={
          hasBharatFilters
            ? filteredPendingReview.length
            : (overview?.stats?.pendingReview ?? 0)
        }
      />

      {/* Multilingual & Geographic Editorial Breakdown */}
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

        <section
          aria-label="Editorial Geographic Coverage & Language Workload"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                    Articles by Language
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Language-wise editorial workload across active stories
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {editorialBharat.totalArticles} stories
              </span>
            </div>

            {editorialBharat.byLanguage.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No editorial articles matched the selected language or regional filters.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {editorialBharat.byLanguage.map((row) => (
                  <li
                    key={row.language}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-[#0B132B]">
                      {row.label}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      {row.awaitingReview > 0 && (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-800">
                          {row.awaitingReview} review
                        </span>
                      )}
                      {row.approved > 0 && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-800">
                          {row.approved} approved
                        </span>
                      )}
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">
                        {row.published} published
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-slate-700 border border-slate-200">
                        {row.total} total
                      </span>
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
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                    Articles by State / UT
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Geographic coverage of editorial content ({editorialBharat.coveredDistrictsCount} districts)
                  </p>
                </div>
              </div>
              <Link
                to="/dashboard/articles"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Explore All
              </Link>
            </div>

            {editorialBharat.byState.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                Link articles to regional newspapers to track State and District coverage.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {editorialBharat.byState.slice(0, 6).map((row) => (
                  <li
                    key={row.state}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#0B132B]">
                          {row.state}
                        </span>
                        {row.stateCode && (
                          <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                            {row.stateCode}
                          </span>
                        )}
                      </div>
                      {row.districts.length > 0 && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          Districts: {row.districts.slice(0, 4).join(", ")}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-800">
                      {row.count} stor{row.count === 1 ? "y" : "ies"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Recent Editorial Decisions & Journalist Submission Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-label="Recent Editorial Decisions"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Recent Editorial Decisions
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Latest approvals, change requests, rejections &amp; published
                determinations
              </p>
            </div>
            <Link
              to="/dashboard/review?status=Approved"
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Review History
            </Link>
          </div>

          {recentDecisions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <CheckCircle2
                className="h-7 w-7 text-slate-300"
                aria-hidden="true"
              />
              <p className="mt-2.5 text-sm font-medium text-[#0B132B]">
                No editorial decisions recorded yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Completed desk reviews, change requests, and approvals appear
                here.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {recentDecisions.map((art) => {
                const actorName =
                  art.latestEditorialFeedback?.actor?.fullName ||
                  art.approvedBy?.fullName ||
                  art.rejectedBy?.fullName ||
                  art.reviewedBy?.fullName ||
                  "Editorial Desk";
                const decisionAt =
                  art.latestEditorialFeedback?.createdAt ||
                  art.approvedAt ||
                  art.rejectedAt ||
                  art.reviewedAt ||
                  art.updatedAt;

                return (
                  <li
                    key={art.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/dashboard/articles/${art.id}`}
                        className="truncate font-semibold text-[#0B132B] hover:text-blue-700 hover:underline"
                      >
                        {art.title}
                      </Link>
                      <ArticleStatusBadge status={art.status} />
                    </div>
                    {art.latestEditorialFeedback?.comment && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-600">
                        &ldquo;{art.latestEditorialFeedback.comment}&rdquo;
                      </p>
                    )}
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      By {actorName} · {formatDateLabel(decisionAt)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-label="Journalist Submission Overview"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Journalist Submission Overview
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Reporter pipeline activity across recent newsroom submissions
              </p>
            </div>
            <Link
              to="/dashboard/articles"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All Desk Copy</span>
            </Link>
          </div>

          {journalistSubmissions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <ClipboardList
                className="h-7 w-7 text-slate-300"
                aria-hidden="true"
              />
              <p className="mt-2.5 text-sm font-medium text-[#0B132B]">
                No journalist submissions recorded yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Author submission breakdown updates as reporters draft and
                submit articles.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {journalistSubmissions.map((rep) => (
                <li
                  key={rep.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#0B132B]">
                      {rep.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {rep.total} tracked stor{rep.total === 1 ? "y" : "ies"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    {rep.awaitingReview > 0 && (
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-800">
                        {rep.awaitingReview} awaiting
                      </span>
                    )}
                    {rep.changesRequested > 0 && (
                      <span className="rounded-full bg-orange-50 px-2 py-0.5 text-orange-800">
                        {rep.changesRequested} revisions
                      </span>
                    )}
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">
                      {rep.published} published
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Upcoming Editions & Edition Planning */}
      <section
        aria-label="Upcoming Editions & Planning"
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                Edition Planning
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Print readiness &amp; layout shortcuts
              </p>
            </div>
            <Link
              to="/dashboard/editions/create"
              className="rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
            >
              Plan Edition
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-slate-500">Ready for Review</p>
              <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-blue-700">
                {overview?.editionStats?.readyForReviewEditions ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-slate-500">Scheduled Editions</p>
              <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-purple-700">
                {overview?.editionStats?.scheduledEditions ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-slate-500">Draft Editions</p>
              <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-amber-700">
                {overview?.editionStats?.draftEditions ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-slate-500">Published Editions</p>
              <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-emerald-700">
                {overview?.editionStats?.publishedEditions ?? 0}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            <Link
              to="/dashboard/editions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50"
            >
              <Layers className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>All Editions</span>
            </Link>
            <Link
              to={
                recentEditionId
                  ? `/dashboard/editions/${recentEditionId}/pages`
                  : "/dashboard/editions"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50"
            >
              <LayoutTemplate
                className="h-3.5 w-3.5 text-blue-700"
                aria-hidden="true"
              />
              <span>Open Page Designer</span>
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                Upcoming Editions
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Upcoming &amp; active newspaper issues sorted for production
              </p>
            </div>
            <Link
              to="/dashboard/editions/create"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create Edition</span>
            </Link>
          </div>

          {sortedEditions.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No upcoming editions scheduled yet. Plan a new edition to place
              approved articles.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {sortedEditions.map((ed) => (
                <li
                  key={ed.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/dashboard/editions/${ed.id}`}
                      className="truncate font-semibold text-[#0B132B] hover:text-blue-700"
                    >
                      {ed.name}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {ed.newspaper?.name || "Publication"} · {ed.editionCode} ·{" "}
                      {ed.articleCount ?? 0} articles ·{" "}
                      {formatDateLabel(ed.publicationDate)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      to={`/dashboard/editions/${ed.id}/pages`}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50"
                    >
                      Page Designer
                    </Link>
                    <Link
                      to={`/dashboard/editions/${ed.id}/print`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50"
                    >
                      <Printer className="h-3 w-3" aria-hidden="true" />
                      <span>Print</span>
                    </Link>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {ed.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Editorial Workflow Analytics & Recent Editorial Activities */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ArticleActivityChart
            data={workflow?.chartSeries || []}
            stages={workflow?.stages || []}
            trendTitle="Editorial Workflow Analytics"
            trendSubtitle="7-day newsroom creation vs. publishing velocity"
          />
        </div>
        <div className="xl:col-span-5">
          <ActivityTimeline
            activities={activities}
            title="Recent Editorial Activities"
            subtitle="Live editorial desk transitions, assignments & approvals"
          />
        </div>
      </div>

      <RecentArticlesTable
        articles={filteredRecentArticles}
        role="Editor"
        currentUserId={currentUserId}
        newspapersById={newspapersById}
        hasOrganization={hasOrganization}
        onWorkflowAction={onWorkflowAction}
        busyArticleId={busyArticleId}
        onCreateClick={onCreateArticle}
        title="Newsroom Desk Articles"
        subtitle="Recent organization stories with role-permitted review and publishing actions"
      />
    </div>
  );
};

export default EditorDashboardWorkspace;
