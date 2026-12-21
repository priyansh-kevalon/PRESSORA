import {
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileEdit,
  FileText,
  Layers,
  MessageSquareWarning,
  Newspaper,
  Send,
  Users,
} from "lucide-react";

const findStageCount = (workflowStages = [], stageName) => {
  const match = (workflowStages || []).find((s) => s?.stage === stageName);
  return match?.count ?? 0;
};

const OverviewStatCards = ({
  stats,
  personalStats,
  newspaperStats,
  editionStats,
  workflowStages = [],
  memberCount = 0,
  roleSummaryHint = "",
  role,
}) => {
  const activeEditionsCount =
    (editionStats?.draftEditions ?? 0) +
    (editionStats?.readyForReviewEditions ?? 0) +
    (editionStats?.scheduledEditions ?? 0) +
    (editionStats?.publishedEditions ?? 0);

  const submittedCount = findStageCount(workflowStages, "Submitted");
  const underReviewCount = findStageCount(workflowStages, "Under Review");
  const changesRequestedStageCount = findStageCount(
    workflowStages,
    "Changes Requested"
  );
  const approvedStageCount = findStageCount(workflowStages, "Approved");
  const draftStageCount = findStageCount(workflowStages, "Draft");
  const publishedStageCount = findStageCount(workflowStages, "Published");
  const totalStageCount = (workflowStages || []).reduce(
    (sum, item) => sum + (item?.count || 0),
    0
  );

  const cards =
    role === "Admin"
      ? [
          {
            label: "Total Organization Members",
            value: memberCount ?? 0,
            hint: roleSummaryHint || "Active org members",
            icon: Users,
            accent: "text-blue-700 bg-blue-50 ring-1 ring-blue-100",
          },
          {
            label: "Total Articles",
            value: stats?.totalArticles ?? 0,
            hint: `${stats?.draftArticles ?? 0} drafts in desk`,
            icon: FileText,
            accent: "text-[#0B132B] bg-slate-100 ring-1 ring-slate-200",
          },
          {
            label: "Published Articles",
            value: stats?.publishedArticles ?? 0,
            hint: `${stats?.approvedArticles ?? 0} approved ready`,
            icon: CheckCircle2,
            accent: "text-emerald-700 bg-emerald-50 ring-1 ring-emerald-100",
          },
          {
            label: "Pending Reviews",
            value: stats?.pendingReview ?? 0,
            hint:
              (stats?.changesRequestedArticles ?? 0) > 0
                ? `${stats.changesRequestedArticles} changes requested`
                : "Submitted & under review",
            icon: Clock,
            accent: "text-amber-700 bg-amber-50 ring-1 ring-amber-100",
          },
          {
            label: "Total Newspapers",
            value: newspaperStats?.totalNewspapers ?? 0,
            hint: `${newspaperStats?.activeNewspapers ?? 0} active publications`,
            icon: Newspaper,
            accent: "text-indigo-700 bg-indigo-50 ring-1 ring-indigo-100",
          },
          {
            label: "Active Editions",
            value: activeEditionsCount,
            hint: `of ${editionStats?.totalEditions ?? 0} total editions`,
            icon: Layers,
            accent: "text-violet-700 bg-violet-50 ring-1 ring-violet-100",
          },
        ]
      : role === "Editor"
        ? [
            {
              label: "Articles Awaiting Review",
              value: submittedCount,
              hint: "Submitted for desk triage",
              icon: Clock,
              accent: "text-blue-700 bg-blue-50 ring-1 ring-blue-100",
            },
            {
              label: "Articles Under Review",
              value: underReviewCount,
              hint: "Active editorial evaluations",
              icon: Eye,
              accent: "text-amber-700 bg-amber-50 ring-1 ring-amber-100",
            },
            {
              label: "Changes Requested",
              value:
                stats?.changesRequestedArticles ?? changesRequestedStageCount,
              hint: "Awaiting reporter revision",
              icon: MessageSquareWarning,
              accent: "text-orange-700 bg-orange-50 ring-1 ring-orange-100",
            },
            {
              label: "Approved Articles",
              value: stats?.approvedArticles ?? approvedStageCount,
              hint: "Cleared for print editions",
              icon: FileCheck2,
              accent: "text-indigo-700 bg-indigo-50 ring-1 ring-indigo-100",
            },
            {
              label: "Published Articles",
              value: stats?.publishedArticles ?? publishedStageCount,
              hint: "Live in press archive",
              icon: CheckCircle2,
              accent: "text-emerald-700 bg-emerald-50 ring-1 ring-emerald-100",
            },
            {
              label: "Pending Editorial Decisions",
              value:
                stats?.pendingReview ?? submittedCount + underReviewCount,
              hint: `${stats?.totalArticles ?? totalStageCount} total desk stories`,
              icon: FileText,
              accent: "text-[#0B132B] bg-slate-100 ring-1 ring-slate-200",
            },
          ]
        : [
            {
              label: "My Total Articles",
              value: personalStats?.myArticles ?? totalStageCount,
              hint: "Authored total",
              icon: FileText,
              accent: "text-[#0B132B] bg-slate-100 ring-1 ring-slate-200",
              stripe: "border-t-[#0B132B]",
            },
            {
              label: "My Draft Articles",
              value: personalStats?.myDrafts ?? draftStageCount,
              hint: "Ready to edit",
              icon: FileEdit,
              accent: "text-slate-700 bg-slate-100 ring-1 ring-slate-200",
              stripe: "border-t-slate-400",
            },
            {
              label: "My Submitted Articles",
              value: submittedCount || (personalStats?.mySubmitted ?? 0),
              hint: "Awaiting desk",
              icon: Send,
              accent: "text-blue-700 bg-blue-50 ring-1 ring-blue-100",
              stripe: "border-t-blue-600",
            },
            {
              label: "My Articles Under Review",
              value: underReviewCount,
              hint: "Active review",
              icon: Eye,
              accent: "text-amber-700 bg-amber-50 ring-1 ring-amber-100",
              stripe: "border-t-amber-500",
            },
            {
              label: "My Changes Requested",
              value:
                personalStats?.myChangesRequested ??
                changesRequestedStageCount,
              hint: "Revisions due",
              icon: MessageSquareWarning,
              accent: "text-orange-700 bg-orange-50 ring-1 ring-orange-100",
              stripe: "border-t-orange-500",
            },
            {
              label: "My Approved Articles",
              value: approvedStageCount,
              hint: "Print ready",
              icon: FileCheck2,
              accent: "text-indigo-700 bg-indigo-50 ring-1 ring-indigo-100",
              stripe: "border-t-indigo-600",
            },
            {
              label: "My Published Articles",
              value: personalStats?.myPublished ?? publishedStageCount,
              hint: "Published live",
              icon: CheckCircle2,
              accent: "text-emerald-700 bg-emerald-50 ring-1 ring-emerald-100",
              stripe: "border-t-emerald-600",
            },
          ];

  // Reporter uses the same personal stats cards as Journalist (own-article scope enforced server-side).
  const isSevenCardGrid = cards.length === 7;
  const gridColsClass = isSevenCardGrid
    ? "grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7"
    : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6";

  return (
    <section aria-label="Dashboard statistics" className={gridColsClass}>
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white shadow-2xs transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm ${
              isSevenCardGrid ? `border-t-2 p-4 ${card.stripe || ""}` : "p-5"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium leading-snug text-slate-600">
                {card.label}
              </p>
              <span
                className={`flex shrink-0 items-center justify-center rounded-lg ${
                  isSevenCardGrid ? "h-7 w-7" : "h-8 w-8"
                } ${card.accent}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3">
              <p className="font-serif text-3xl font-semibold tabular-nums text-[#0B132B]">
                {card.value}
              </p>
              {card.hint && (
                <p className="mt-1 truncate text-[11px] font-medium text-slate-500">
                  {card.hint}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
};

export default OverviewStatCards;
