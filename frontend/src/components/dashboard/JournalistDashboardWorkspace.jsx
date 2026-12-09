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
  Draft: {
    card: "border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300",
    dot: "bg-slate-500",
    bar: "bg-slate-500",
  },
  Submitted: {
    card: "border-blue-200 bg-blue-50/60 text-blue-900 hover:border-blue-300",
    dot: "bg-blue-600",
    bar: "bg-blue-600",
  },
  "Under Review": {
    card: "border-amber-200 bg-amber-50/60 text-amber-900 hover:border-amber-300",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
  },
  "Changes Requested": {
    card: "border-orange-200 bg-orange-50/70 text-orange-900 hover:border-orange-300",
    dot: "bg-orange-500",
    bar: "bg-orange-500",
  },
  Approved: {
    card: "border-indigo-200 bg-indigo-50/60 text-indigo-900 hover:border-indigo-300",
    dot: "bg-indigo-600",
    bar: "bg-indigo-600",
  },
  Rejected: {
    card: "border-rose-200 bg-rose-50/60 text-rose-900 hover:border-rose-300",
    dot: "bg-rose-600",
    bar: "bg-rose-500",
  },
  Published: {
    card: "border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:border-emerald-300",
    dot: "bg-emerald-600",
    bar: "bg-emerald-600",
  },
};

const FEEDBACK_STATUSES = new Set([
  "Changes Requested",
  "Rejected",
  "Approved",
]);

const formatDateLabel = (isoDate) => {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString();
};

const JournalistDashboardWorkspace = ({
  overview,
  workflow,
  articles = [],
  personalArticlesPool = [],
  newspapers = [],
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

  const rawPool = personalArticlesPool.length > 0 ? personalArticlesPool : articles;
  const myPool = useMemo(
    () =>
      (rawPool || []).filter((art) => {
        if (!currentUserId || !art?.author) return true;
        const authorId = art.author.id || art.author._id;
        return !authorId || String(authorId) === String(currentUserId);
      }),
    [rawPool, currentUserId]
  );

  const filteredMyPool = useMemo(
    () =>
      filterArticlesByBharatMeta(myPool, {
        ...bharatFilters,
        newspapersById,
      }),
    [myPool, bharatFilters, newspapersById]
  );

  const filteredMyRecentArticles = useMemo(() => {
    const ownRecent = (articles || []).filter((art) => {
      if (!currentUserId || !art?.author) return true;
      const authorId = art.author.id || art.author._id;
      return !authorId || String(authorId) === String(currentUserId);
    });
    return filterArticlesByBharatMeta(ownRecent, {
      ...bharatFilters,
      newspapersById,
    });
  }, [articles, currentUserId, bharatFilters, newspapersById]);

  const personalBharat = useMemo(
    () => buildJournalistBharatInsights(filteredMyPool, newspapers, languages),
    [filteredMyPool, newspapers, languages]
  );

  const feedbackItems = [...filteredMyPool]
    .filter(
      (art) =>
        Boolean(art?.latestEditorialFeedback?.decision) ||
        FEEDBACK_STATUSES.has(art?.status)
    )
    .sort((a, b) => {
      const aNeedsRevision = a.status === "Changes Requested" ? 0 : 1;
      const bNeedsRevision = b.status === "Changes Requested" ? 0 : 1;
      if (aNeedsRevision !== bNeedsRevision) {
        return aNeedsRevision - bNeedsRevision;
      }
      return (
        new Date(
          b.latestEditorialFeedback?.createdAt || b.reviewedAt || b.updatedAt
        ).getTime() -
        new Date(
          a.latestEditorialFeedback?.createdAt || a.reviewedAt || a.updatedAt
        ).getTime()
      );
    })
    .slice(0, 5);

  const personalStages = workflow?.stages || [];
  const totalPipelineStories = personalStages.reduce(
    (sum, item) => sum + (item?.count || 0),
    0
  );
  const prePublishStages = personalStages.filter(
    (item) => item?.stage !== "Published"
  );
  const publishedStage = personalStages.find(
    (item) => item?.stage === "Published"
  );

  return (
    <div className="space-y-6">
      <OverviewStatCards
        personalStats={overview?.personalStats}
        workflowStages={personalStages}
        role="Journalist"
      />

      <QuickActionsBar
        hasOrganization={hasOrganization}
        role="Journalist"
        onCreateArticle={onCreateArticle}
      />

      {/* Editor Feedback & Personal Story Pipeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-label="Editor Feedback & Review Comments"
          className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Editor Feedback &amp; Review Comments
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Editorial guidance, requested revisions, and decisions on your
                articles
              </p>
            </div>
            <Link
              to="/dashboard/articles?status=Changes+Requested"
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Filter Revision Needed
            </Link>
          </div>

          {feedbackItems.length === 0 ? (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B132B]/5 text-[#0B132B] ring-1 ring-slate-200">
                <MessageSquareText className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3.5 text-sm font-semibold text-[#0B132B]">
                No editorial feedback yet
              </p>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Submit a draft to the editorial desk to receive inline review
                comments, revision requests, and approval updates here.
              </p>
              {hasOrganization && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  {onCreateArticle && (
                    <button
                      type="button"
                      onClick={onCreateArticle}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#132043]"
                    >
                      <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Create New Article</span>
                    </button>
                  )}
                  <Link
                    to="/dashboard/articles?status=Draft"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
                  >
                    <FileEdit className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Browse My Drafts</span>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {feedbackItems.map((art) => {
                const feedback = art.latestEditorialFeedback;
                const reviewerName =
                  feedback?.actor?.fullName ||
                  art.reviewedBy?.fullName ||
                  "Editorial Desk";
                const needsRevision =
                  art.status === "Changes Requested" ||
                  art.status === "Rejected";

                return (
                  <li
                    key={art.id}
                    className={`rounded-xl border p-4 text-xs transition hover:shadow-2xs ${
                      art.status === "Changes Requested"
                        ? "border-orange-200 bg-orange-50/45"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/dashboard/articles/${art.id}`}
                            className="font-semibold text-[#0B132B] hover:text-blue-700 hover:underline"
                          >
                            {art.title}
                          </Link>
                          <ArticleStatusBadge status={art.status} />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Reviewer: {reviewerName}
                          {feedback?.createdAt
                            ? ` · ${formatDateLabel(feedback.createdAt)}`
                            : ""}
                        </p>
                      </div>

                      <Link
                        to={`/dashboard/articles/${art.id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#132043]"
                      >
                        <span>
                          {needsRevision ? "Revise Story" : "View Feedback"}
                        </span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>

                    {feedback?.comment ? (
                      <p className="mt-2.5 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs leading-relaxed text-slate-700">
                        &ldquo;{feedback.comment}&rdquo;
                      </p>
                    ) : (
                      <p className="mt-2 text-[11px] text-slate-500">
                        Status updated to {art.status}. Open story workspace to
                        view full revision history.
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-label="My Story Pipeline"
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-5"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                  My Story Pipeline
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Only stories authored by you are shown
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {totalPipelineStories} tracked
                </span>
                <Link
                  to="/dashboard/articles"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  All My Articles
                </Link>
              </div>
            </div>

            {/* Proportional real distribution bar */}
            <div className="mt-4">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                {totalPipelineStories > 0 &&
                  personalStages.map((item) => {
                    if (!item?.count) return null;
                    const pct = Math.max(
                      (item.count / totalPipelineStories) * 100,
                      4
                    );
                    const meta =
                      STAGE_STYLE_META[item.stage] || STAGE_STYLE_META.Draft;
                    return (
                      <div
                        key={item.stage}
                        title={`${item.stage}: ${item.count}`}
                        className={`${meta.bar} h-full border-r border-white last:border-r-0`}
                        style={{ width: `${pct}%` }}
                      />
                    );
                  })}
              </div>
            </div>

            {/* Balanced 2x3 Stage Grid + Full-width Published Milestone */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              {prePublishStages.map((item) => {
                const meta =
                  STAGE_STYLE_META[item.stage] || STAGE_STYLE_META.Draft;
                return (
                  <Link
                    key={item.stage}
                    to={`/dashboard/articles?status=${encodeURIComponent(item.stage)}`}
                    className={`group flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition hover:shadow-2xs ${meta.card}`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`}
                        aria-hidden="true"
                      />
                      <span className="truncate font-semibold">
                        {item.stage}
                      </span>
                    </div>
                    <span className="ml-2 font-serif text-lg font-bold tabular-nums">
                      {item.count ?? 0}
                    </span>
                  </Link>
                );
              })}

              {publishedStage && (
                <Link
                  to="/dashboard/articles?status=Published"
                  className={`group flex items-center justify-between rounded-xl border px-4 py-3 transition hover:shadow-2xs sm:col-span-2 ${STAGE_STYLE_META.Published.card}`}
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold text-emerald-950">
                        Published
                      </p>
                      <p className="text-[11px] text-emerald-800/80">
                        Live archived stories authored by you
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-xl font-bold tabular-nums text-emerald-950">
                      {publishedStage.count ?? 0}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-emerald-700 transition group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              )}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[#0B132B]/15 bg-gradient-to-r from-[#0B132B] to-[#172854] p-4 text-white">
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-blue-300 ring-1 ring-white/15">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white">
                  AI Article Assistant
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                  Draft structured outlines, tighten ledes, and check SEO readiness
                  before submitting for review.
                </p>
                <Link
                  to="/dashboard/ai-newsroom"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-300 hover:text-white hover:underline"
                >
                  <span>Open AI Article Assistant</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* My Multilingual & Geographic Coverage Insights */}
      <div className="space-y-4">
        <BharatFilterBar
          title="Filter My Stories by Language & Region"
          subtitle="Scope your personal story pipeline and articles by language, state, or district"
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
          aria-label="My Languages & Geographic Coverage"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                    My Articles by Language
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Your authored stories grouped by primary language
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {personalBharat.totalArticles} mine
              </span>
            </div>

            {personalBharat.byLanguage.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                {hasBharatFilters
                  ? "No stories authored by you matched the selected filters."
                  : "Write or draft stories in your regional languages to see personal language insights."}
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {personalBharat.byLanguage.map((row) => (
                  <li
                    key={row.language}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#0B132B]">
                      {row.label}
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                      {row.drafts > 0 && (
                        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-slate-700">
                          {row.drafts} draft
                        </span>
                      )}
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">
                        {row.published} published
                      </span>
                      <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-slate-700">
                        {row.total} total
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {personalBharat.supportedWritingLanguages.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  My Supported Writing Languages
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {personalBharat.supportedWritingLanguages.map((lang) => (
                    <span
                      key={lang.code || lang.name}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      {lang.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                    My Articles by State / UT
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    My geographic coverage ({personalBharat.coveredDistrictsCount} districts covered)
                  </p>
                </div>
              </div>
              <Link
                to="/dashboard/articles"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                My Beat Stories
              </Link>
            </div>

            {personalBharat.byState.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                Link your drafts to regional newspapers to track your personal beat coverage.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {personalBharat.byState.slice(0, 6).map((row) => (
                  <li
                    key={row.state}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs"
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

      {/* Personal Publishing Activity & Timeline */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ArticleActivityChart
            data={workflow?.chartSeries || []}
            stages={personalStages}
            trendTitle="Personal Publishing Activity"
            trendSubtitle="7-day trend of articles drafted and published by you"
            stagesTitle="My Workflow Distribution"
            stagesSubtitle="Distribution of your own authored stories across workflow stages"
            emptyDescription="Create or submit your articles to track personal writing and publishing trends."
          />
        </div>
        <div className="xl:col-span-5">
          <ActivityTimeline
            activities={activities}
            title="My Recent Activity"
            subtitle="Submissions, revisions, and feedback events on your stories"
            emptyDescription="Draft edits, submissions, and editorial feedback updates on your articles appear here."
          />
        </div>
      </div>

      <RecentArticlesTable
        articles={filteredMyRecentArticles}
        role="Journalist"
        currentUserId={currentUserId}
        newspapersById={newspapersById}
        hasOrganization={hasOrganization}
        onWorkflowAction={onWorkflowAction}
        busyArticleId={busyArticleId}
        onCreateClick={onCreateArticle}
        title="My Recent Articles"
        subtitle="Your authored drafts, submissions, revisions, and published articles"
        emptyTitle="You have not authored any articles yet"
        emptyDescription="Draft your first story using Create Article or jumpstart a briefing in the AI Article Assistant."
      />
    </div>
  );
};

export default JournalistDashboardWorkspace;
