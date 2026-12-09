import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CheckCircle2,
  FileText,
  MessageSquareWarning,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Undo2,
  UserCheck,
  XCircle,
} from "lucide-react";
import ArticleStatusBadge from "./ArticleStatusBadge.jsx";
import { computeAvailableWorkflowActions } from "../../utils/articleWorkflowHelpers.js";
import { deriveArticleGeoContext, resolveLanguageSelection } from "../../utils/bharatMeta.js";

const RecentArticlesTable = ({
  articles = [],
  role,
  currentUserId = "",
  newspapersById = {},
  onWorkflowAction,
  onCreateClick,
  hasOrganization,
  busyArticleId = "",
  title = "Recent Articles",
  subtitle = "Latest newsroom stories scoped to your active organization",
  emptyTitle = "No articles found",
  emptyDescription = "",
}) => {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>

      {articles.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B132B]/5 text-[#0B132B] ring-1 ring-slate-200">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3.5 text-sm font-semibold text-[#0B132B]">
            {emptyTitle}
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            {emptyDescription ||
              (hasOrganization
                ? "Start by creating your first draft article for editorial review."
                : "Create a newsroom organization first to start authoring articles.")}
          </p>
          {hasOrganization && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {onCreateClick && (
                <button
                  type="button"
                  onClick={onCreateClick}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#132043]"
                >
                  <span>Create First Article</span>
                </button>
              )}
              {role === "Journalist" && (
                <Link
                  to="/dashboard/ai-newsroom"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Open AI Assistant</span>
                </Link>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 pr-4">Headline</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 pr-4">Author / Reviewer</th>
                <th className="py-3 pr-4">Last Updated</th>
                <th className="py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {articles.map((article) => {
                const actions = computeAvailableWorkflowActions({
                  article,
                  role,
                  currentUserId,
                });
                const isBusy = busyArticleId === article.id;

                return (
                  <tr key={article.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4 align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/dashboard/articles/${article.id}`}
                          className="font-medium text-[#0B132B] transition hover:text-blue-700 hover:underline"
                        >
                          {article.title}
                        </Link>
                        {article.aiMetadata?.isAiGenerated && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              article.aiMetadata?.humanVerifiedAt
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-amber-50 text-amber-900"
                            }`}
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            {article.aiMetadata?.humanVerifiedAt
                              ? "AI Verified"
                              : "AI · Review Needed"}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{article.section}</span>
                        <span>&middot; Rev v{article.revisionNumber ?? 1}</span>
                        <span>
                          &middot; {resolveLanguageSelection(article.language).language}
                          {resolveLanguageSelection(article.language).languageCode
                            ? ` (${resolveLanguageSelection(article.language).languageCode})`
                            : ""}
                        </span>
                        {deriveArticleGeoContext(article, newspapersById).hasNewspaper && (
                          <span>
                            &middot; {deriveArticleGeoContext(article, newspapersById).summary}
                          </span>
                        )}
                        {article.translationsCount > 0 && (
                          <span>
                            &middot; {article.translationsCount} translation(s)
                          </span>
                        )}
                        {actions.canEdit && (
                          <Link
                            to={`/dashboard/ai-newsroom?articleId=${article.id}`}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            Edit in AI Newsroom
                          </Link>
                        )}
                      </div>

                      {article.latestEditorialFeedback?.comment &&
                        ["Changes Requested", "Rejected"].includes(
                          article.status
                        ) && (
                          <p className="mt-1.5 line-clamp-2 max-w-md rounded-md border border-amber-200 bg-amber-50/70 px-2 py-1 text-[11px] text-amber-900">
                            <span className="font-semibold">
                              {article.latestEditorialFeedback.decision ||
                                "Feedback"}
                              :
                            </span>{" "}
                            {article.latestEditorialFeedback.comment}
                          </p>
                        )}
                    </td>

                    <td className="py-3.5 pr-4 align-top">
                      <ArticleStatusBadge status={article.status} />
                    </td>

                    <td className="py-3.5 pr-4 align-top text-xs text-slate-600">
                      <p className="font-medium text-[#0B132B]">
                        {article.author?.fullName || "Unknown"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {article.assignedReviewer?.fullName
                          ? `Reviewer: ${article.assignedReviewer.fullName}`
                          : "Unassigned"}
                      </p>
                    </td>

                    <td className="py-3.5 pr-4 align-top font-mono text-xs text-slate-500">
                      {new Date(article.updatedAt).toLocaleDateString()}
                    </td>

                    <td className="py-3.5 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/dashboard/articles/${article.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
                        >
                          <span>Open</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>

                        {onWorkflowAction && (
                          <>
                            {actions.canSubmit && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onWorkflowAction("submit", article)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 transition hover:bg-blue-100 disabled:opacity-50"
                              >
                                <Send className="h-3 w-3" />
                                <span>Submit</span>
                              </button>
                            )}

                            {actions.canWithdraw && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  onWorkflowAction("withdraw", article)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                              >
                                <Undo2 className="h-3 w-3" />
                                <span>Withdraw</span>
                              </button>
                            )}

                            {actions.canAssignReviewer && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onWorkflowAction("assign", article)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                              >
                                <UserCheck className="h-3 w-3" />
                                <span>Assign</span>
                              </button>
                            )}

                            {actions.canStartReview && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  onWorkflowAction("start-review", article)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                              >
                                <Play className="h-3 w-3" />
                                <span>Start Review</span>
                              </button>
                            )}

                            {actions.canRequestChanges && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  onWorkflowAction("request-changes", article)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-800 transition hover:bg-orange-100 disabled:opacity-50"
                              >
                                <MessageSquareWarning className="h-3 w-3" />
                                <span>Request Changes</span>
                              </button>
                            )}

                            {actions.canApprove && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onWorkflowAction("approve", article)}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Approve</span>
                              </button>
                            )}

                            {actions.canReject && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onWorkflowAction("reject", article)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-50"
                              >
                                <XCircle className="h-3 w-3" />
                                <span>Reject</span>
                              </button>
                            )}

                            {actions.canPublish && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onWorkflowAction("publish", article)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Publish</span>
                              </button>
                            )}

                            {actions.canReopenDraft && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  onWorkflowAction("reopen-draft", article)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50 disabled:opacity-50"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Reopen Draft</span>
                              </button>
                            )}
                          </>
                        )}

                        {actions.isSelfAuthored &&
                          ["Admin", "Editor"].includes(role) &&
                          ["Submitted", "Under Review"].includes(
                            article.status
                          ) && (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Self-authored
                            </span>
                          )}

                        {actions.assignedToOtherEditor &&
                          ["Submitted", "Under Review"].includes(
                            article.status
                          ) && (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Assigned to {article.assignedReviewer?.fullName}
                            </span>
                          )}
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
  );
};

export default RecentArticlesTable;
