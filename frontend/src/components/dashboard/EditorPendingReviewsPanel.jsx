import { Link } from "react-router-dom";
import { ArrowUpRight, Calendar, ClipboardCheck, User } from "lucide-react";
import ArticleStatusBadge from "./ArticleStatusBadge.jsx";

const EditorPendingReviewsPanel = ({
  articles = [],
  totalPending = 0,
}) => {
  return (
    <section
      aria-label="Pending Reviews"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
              Pending Reviews
            </h2>
            {totalPending > 0 && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                {totalPending} awaiting decision
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Submitted and in-progress stories requiring editorial desk review
          </p>
        </div>

        <Link
          to="/dashboard/review?status=Submitted"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50/50"
        >
          <ClipboardCheck className="h-3.5 w-3.5 text-blue-700" />
          <span>Open Full Queue</span>
        </Link>
      </div>

      {articles.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <ClipboardCheck
            className="h-8 w-8 text-slate-300"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-medium text-[#0B132B]">
            No articles awaiting editorial review
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            When reporters submit drafts or resubmit revised stories, they will
            appear here for triage and approval.
          </p>
          <Link
            to="/dashboard/review"
            className="mt-4 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
          >
            Inspect All Review Tabs
          </Link>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {articles.map((article) => {
            const submissionDate = article.submittedAt || article.updatedAt;
            const dateLabel = submissionDate
              ? new Date(submissionDate).toLocaleDateString()
              : "";

            return (
              <li
                key={article.id}
                className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/dashboard/articles/${article.id}`}
                      className="truncate text-sm font-semibold text-[#0B132B] hover:text-blue-700 hover:underline"
                    >
                      {article.title}
                    </Link>
                    <ArticleStatusBadge status={article.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3 w-3 text-slate-400" />
                      <span>{article.author?.fullName || "Unknown"}</span>
                    </span>
                    {dateLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-slate-400" />
                        <span>Submitted {dateLabel}</span>
                      </span>
                    )}
                    {article.assignedReviewer?.fullName && (
                      <span className="text-[11px] font-medium text-blue-700">
                        Reviewer: {article.assignedReviewer.fullName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    to={`/dashboard/articles/${article.id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
                  >
                    <span>Review</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default EditorPendingReviewsPanel;
