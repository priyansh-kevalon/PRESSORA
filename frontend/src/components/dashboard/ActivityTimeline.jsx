import { Link } from "react-router-dom";
import { Activity, ArrowUpRight, Clock } from "lucide-react";

const ACTION_BADGE_MAP = {
  article_created: { label: "Created", cls: "bg-slate-100 text-slate-700" },
  article_updated: { label: "Updated", cls: "bg-slate-100 text-slate-700" },
  article_submitted: { label: "Submitted", cls: "bg-blue-50 text-blue-700" },
  article_under_review: { label: "Review", cls: "bg-amber-50 text-amber-800" },
  article_assigned: { label: "Assigned", cls: "bg-indigo-50 text-indigo-700" },
  article_changes_requested: {
    label: "Changes",
    cls: "bg-orange-50 text-orange-800",
  },
  article_approved: { label: "Approved", cls: "bg-indigo-50 text-indigo-800" },
  article_rejected: { label: "Rejected", cls: "bg-rose-50 text-rose-700" },
  article_published: {
    label: "Published",
    cls: "bg-emerald-50 text-emerald-700",
  },
  article_withdrawn: { label: "Withdrawn", cls: "bg-slate-100 text-slate-600" },
  article_reopened_draft: { label: "Reopened", cls: "bg-slate-100 text-slate-700" },
};

const formatRelativeTime = (isoDate) => {
  if (!isoDate) return "";
  const timeMs = new Date(isoDate).getTime();
  if (Number.isNaN(timeMs)) return "";
  const diffSec = Math.max(Math.floor((Date.now() - timeMs) / 1000), 0);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(isoDate).toLocaleDateString();
};

const resolveActionBadge = (action = "") => {
  if (ACTION_BADGE_MAP[action]) return ACTION_BADGE_MAP[action];
  const readable = String(action || "activity")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { label: readable.slice(0, 18), cls: "bg-slate-100 text-slate-700" };
};

const ActivityTimeline = ({
  activities = [],
  title = "Recent Activity",
  subtitle = "Auditable editorial & team events across the organization",
  emptyDescription = "Editorial transitions, member updates, and story submissions will appear here automatically.",
}) => (
  <section
    aria-label="Recent Activity"
    className="flex h-[420px] flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
  >
    <div className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-100 pb-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
          {title}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
      </div>
      {activities.length > 0 && (
        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
          Latest {activities.length}
        </span>
      )}
    </div>

    {activities.length === 0 ? (
      <div className="mt-4 flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
          <Activity className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="mt-3 text-sm font-semibold text-[#0B132B]">
          No activity recorded yet
        </p>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
          {emptyDescription}
        </p>
      </div>
    ) : (
      <div
        data-testid="recent-activity-scroll"
        className="pressora-scrollbar mt-4 min-h-0 flex-1 overflow-y-auto pr-2 pl-2.5"
      >
        <ol className="space-y-4 border-l border-slate-200 py-0.5 pl-4">
        {activities.map((item) => {
          const badge = resolveActionBadge(item.action);
          const fullTimestamp = item.createdAt
            ? new Date(item.createdAt).toLocaleString()
            : "";
          const relTime = formatRelativeTime(item.createdAt);

          return (
            <li key={item.id} className="relative">
              <span
                className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600"
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                >
                  {badge.label}
                </span>
                <time
                  dateTime={item.createdAt || undefined}
                  title={fullTimestamp}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>{relTime}</span>
                </time>
              </div>
              <p className="mt-1 text-xs font-medium leading-relaxed text-[#0B132B]">
                {item.summary}
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {item.actor?.fullName || "System"}
                  {fullTimestamp ? ` · ${fullTimestamp}` : ""}
                </span>
                {item.article?.id && (
                  <Link
                    to={`/dashboard/articles/${item.article.id}`}
                    className="inline-flex items-center gap-0.5 font-semibold text-blue-700 hover:underline"
                  >
                    <span>Open article</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
        </ol>
      </div>
    )}
  </section>
);

export default ActivityTimeline;
