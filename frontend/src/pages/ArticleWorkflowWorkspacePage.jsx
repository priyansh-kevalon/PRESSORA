import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  History,
  Layers,
  Loader2,
  MessageSquare,
  MessageSquareWarning,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Undo2,
  UserCheck,
  XCircle,
} from "lucide-react";
import ArticleStatusBadge from "../components/dashboard/ArticleStatusBadge.jsx";
import EditorialActionModal from "../components/dashboard/EditorialActionModal.jsx";
import WorkflowAlertBanner from "../components/dashboard/WorkflowAlertBanner.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import { useEditorialWorkflowActions } from "../hooks/useEditorialWorkflowActions.js";
import {
  addArticleComment,
  fetchArticleComments,
  fetchArticleDetail,
  fetchArticleHistory,
  updateWorkflowArticle,
} from "../services/articleWorkflowService.js";
import { fetchNewspaperDetails } from "../services/newspaperService.js";
import { fetchLanguages } from "../services/metaService.js";
import { fetchOrganizationMembers } from "../services/organizationService.js";
import {
  FALLBACK_LANGUAGES,
  buildArticleUpdatePayload,
  deriveArticleGeoContext,
  languageLabel,
  resolveLanguageSelection,
} from "../utils/bharatMeta.js";
import {
  EDITORIAL_REVIEWER_ROLES,
  WORKFLOW_STATUSES,
  computeAvailableWorkflowActions,
  formatConflictRecoveryMessage,
  isWorkflowConflictError,
} from "../utils/articleWorkflowHelpers.js";

const COMMENT_TYPE_LABELS = {
  feedback: "Feedback",
  changes_requested: "Changes Requested",
  approval_note: "Approval Note",
  rejection_reason: "Rejection Reason",
  resubmission_note: "Resubmission Note",
};

const ArticleWorkflowWorkspacePage = () => {
  const { articleId } = useParams();
  const { user } = useAuth();
  const { activeOrganization, activeRole } = useOrganization();

  const [article, setArticle] = useState(null);
  const [linkedNewspaperDetails, setLinkedNewspaperDetails] = useState(null);
  const [languagesMeta, setLanguagesMeta] = useState([]);
  const [backendActions, setBackendActions] = useState(null);
  const [comments, setComments] = useState([]);
  const [history, setHistory] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Inline author / desk copy editing state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSection, setEditSection] = useState("");
  const [editLanguage, setEditLanguage] = useState("English");
  const [editSummary, setEditSummary] = useState("");
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  // Comment composer state
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState("");
  const loadSeqRef = useRef(0);

  const loadWorkspace = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (!articleId || !activeOrganization?.id) {
      setArticle(null);
      setBackendActions(null);
      setComments([]);
      setHistory([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");
    try {
      const [detailRes, commentsRes, historyRes] = await Promise.all([
        fetchArticleDetail(articleId),
        fetchArticleComments(articleId),
        fetchArticleHistory(articleId),
      ]);
      if (seq !== loadSeqRef.current) return;

      const nextArticle = detailRes?.data?.article || null;
      setArticle(nextArticle);
      setBackendActions(detailRes?.data?.availableActions || null);
      setComments(commentsRes?.data?.comments || []);
      setHistory(historyRes?.data?.history || []);

      if (nextArticle) {
        setEditTitle(nextArticle.title || "");
        setEditSection(nextArticle.section || "General");
        setEditLanguage(nextArticle.language || "English");
        setEditSummary(nextArticle.summary || "");
        setEditContent(nextArticle.content || "");
        const npId =
          typeof nextArticle.newspaper === "object"
            ? nextArticle.newspaper?.id
            : nextArticle.newspaper;
        if (npId) {
          fetchNewspaperDetails(npId)
            .then((npRes) => {
              if (seq === loadSeqRef.current) {
                setLinkedNewspaperDetails(npRes?.data?.newspaper || null);
              }
            })
            .catch(() => {
              if (seq === loadSeqRef.current) setLinkedNewspaperDetails(null);
            });
        } else {
          setLinkedNewspaperDetails(null);
        }
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setArticle(null);
      setBackendActions(null);
      setComments([]);
      setHistory([]);
      setLoadError(
        err.message || "Unable to load article editorial workspace."
      );
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeOrganization?.id, articleId]);

  useEffect(() => {
    setEditing(false);
    setEditError("");
    setCommentText("");
    setCommentError("");
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    fetchLanguages()
      .then((res) => setLanguagesMeta(res?.data?.languages || []))
      .catch(() => setLanguagesMeta([]));
  }, []);

  useEffect(() => {
    if (
      !activeOrganization?.id ||
      !EDITORIAL_REVIEWER_ROLES.has(activeRole)
    ) {
      setMembers([]);
      return;
    }
    let active = true;
    fetchOrganizationMembers(activeOrganization.id)
      .then((res) => {
        if (active) setMembers(res?.data?.members || []);
      })
      .catch(() => {
        if (active) setMembers([]);
      });
    return () => {
      active = false;
    };
  }, [activeOrganization?.id, activeRole]);

  const {
    submitting,
    feedbackBanner,
    setFeedbackBanner,
    clearFeedbackBanner,
    triggerWorkflowAction,
    modalProps,
  } = useEditorialWorkflowActions({
    onRefresh: loadWorkspace,
    members,
  });

  const actions = computeAvailableWorkflowActions({
    article,
    role: activeRole,
    currentUserId: user?.id || "",
    backendAvailableActions: backendActions,
  });

  const handleSaveContentEdit = async (event) => {
    event.preventDefault();
    if (!article?.id || savingEdit) return;
    setEditError("");

    if (editTitle.trim().length < 3) {
      setEditError("Article title must be at least 3 characters.");
      return;
    }

    setSavingEdit(true);
    try {
      const { language: resolvedLang, languageCode: resolvedLangCode } =
        resolveLanguageSelection(
          editLanguage,
          languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES
        );
      const res = await updateWorkflowArticle(
        article.id,
        buildArticleUpdatePayload({
          title: editTitle,
          section: editSection,
          language: resolvedLang,
          languageCode: resolvedLangCode,
          summary: editSummary,
          content: editContent,
          expectedVersion: article.workflowVersion,
        })
      );
      setEditing(false);
      setFeedbackBanner({
        tone: "success",
        text: res?.message || "Article draft updated.",
      });
      await loadWorkspace();
    } catch (err) {
      if (isWorkflowConflictError(err)) {
        setEditing(false);
        setFeedbackBanner({
          tone: "warning",
          text: formatConflictRecoveryMessage(err),
        });
        await loadWorkspace();
      } else {
        setEditError(err.message || "Failed to update article.");
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePostComment = async (event) => {
    event.preventDefault();
    if (!article?.id || postingComment) return;
    setCommentError("");
    const trimmed = commentText.trim();
    if (trimmed.length < 2) {
      setCommentError("Enter at least 2 characters for an editorial comment.");
      return;
    }

    setPostingComment(true);
    try {
      const res = await addArticleComment(article.id, {
        comment: trimmed,
        type: "feedback",
      });
      const created = res?.data?.comment;
      if (created) {
        setComments((prev) => [...prev, created]);
      } else {
        const refreshed = await fetchArticleComments(article.id);
        setComments(refreshed?.data?.comments || []);
      }
      setCommentText("");
      const histRes = await fetchArticleHistory(article.id);
      setHistory(histRes?.data?.history || []);
    } catch (err) {
      setCommentError(err.message || "Unable to post comment.");
    } finally {
      setPostingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <LoadingSpinner label="Loading article editorial workspace..." />
      </div>
    );
  }

  if (loadError || !article) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8">
        <div className="flex items-start gap-3 text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <h1 className="font-serif text-xl font-semibold text-[#0B132B]">
              Unable to Open Article Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {loadError || "Article not found in active organization."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/dashboard/articles"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Articles</span>
              </Link>
              {EDITORIAL_REVIEWER_ROLES.has(activeRole) && (
                <Link
                  to="/dashboard/review"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
                >
                  <span>Open Review Queue</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Permitted Actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              to={
                EDITORIAL_REVIEWER_ROLES.has(activeRole)
                  ? "/dashboard/review"
                  : "/dashboard/articles"
              }
              className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[#0B132B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>
                {EDITORIAL_REVIEWER_ROLES.has(activeRole)
                  ? "Review Queue"
                  : "Articles Directory"}
              </span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="font-mono text-slate-500">
              Rev v{article.revisionNumber ?? 1} &middot; Workflow v
              {article.workflowVersion ?? 0}
            </span>
          </div>

          <button
            type="button"
            onClick={loadWorkspace}
            disabled={loading || submitting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh State</span>
          </button>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <ArticleStatusBadge status={article.status} />
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {article.section}
              </span>
              {article.language && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {article.language}
                  {(article.languageCode ||
                    resolveLanguageSelection(article.language, languagesMeta).languageCode) && (
                    <span className="ml-1 font-mono uppercase text-slate-500">
                      (
                      {article.languageCode ||
                        resolveLanguageSelection(article.language, languagesMeta).languageCode}
                      )
                    </span>
                  )}
                </span>
              )}
              {article.newspaper?.name && (
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                  {article.newspaper.name}
                  {article.category?.name ? ` · ${article.category.name}` : ""}
                  {deriveArticleGeoContext(article, linkedNewspaperDetails ? { [linkedNewspaperDetails.id]: linkedNewspaperDetails } : {}).state
                    ? ` · ${deriveArticleGeoContext(article, linkedNewspaperDetails ? { [linkedNewspaperDetails.id]: linkedNewspaperDetails } : {}).summary}`
                    : ""}
                </span>
              )}
            </div>

            <h1 className="mt-3 font-serif text-2xl font-semibold text-[#0B132B] sm:text-3xl">
              {article.title}
            </h1>
            {article.summary && (
              <p className="mt-2 max-w-3xl text-sm text-slate-600">
                {article.summary}
              </p>
            )}
          </div>

          {/* Workflow Action Bar */}
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {actions.canEdit && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{editing ? "Close Editor" : "Edit Copy"}</span>
              </button>
            )}

            {actions.canSubmit && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("submit", article)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {article.status === "Changes Requested"
                    ? "Resubmit for Review"
                    : "Submit Article"}
                </span>
              </button>
            )}

            {actions.canWithdraw && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("withdraw", article)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Withdraw to Draft</span>
              </button>
            )}

            {actions.canAssignReviewer && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("assign", article)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50 disabled:opacity-50"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Assign Reviewer</span>
              </button>
            )}

            {actions.canStartReview && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("start-review", article)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Start Review</span>
              </button>
            )}

            {actions.canRequestChanges && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("request-changes", article)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-900 hover:bg-orange-100 disabled:opacity-50"
              >
                <MessageSquareWarning className="h-3.5 w-3.5" />
                <span>Request Changes</span>
              </button>
            )}

            {actions.canApprove && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("approve", article)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approve</span>
              </button>
            )}

            {actions.canReject && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("reject", article)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>Reject</span>
              </button>
            )}

            {actions.canPublish && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("publish", article)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Publish</span>
              </button>
            )}

            {actions.canReopenDraft && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => triggerWorkflowAction("reopen-draft", article)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reopen Draft</span>
              </button>
            )}
          </div>
        </div>

        {/* Self-review & Assignment Guardrails Notice */}
        {(actions.isSelfAuthored &&
          EDITORIAL_REVIEWER_ROLES.has(activeRole) &&
          ["Submitted", "Under Review", "Approved"].includes(article.status)) && (
          <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
            Self-review, self-approval, and self-publication are disabled for
            your own article. Another Editor or Admin must complete desk review.
          </p>
        )}

        {actions.assignedToOtherEditor && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
            This submission is currently assigned to{" "}
            <span className="font-semibold">
              {article.assignedReviewer?.fullName || "another reviewer"}
            </span>
            . Editorial decision actions are locked to the assigned reviewer or an
            Admin.
          </p>
        )}

        {/* Workflow Progress Timeline */}
        <div className="mt-6 border-t border-slate-100 pt-4">
          <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Workflow Timeline
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {WORKFLOW_STATUSES.map((stage) => {
              const isCurrent = article.status === stage;
              return (
                <span
                  key={stage}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    isCurrent
                      ? "border-[#0B132B] bg-[#0B132B] text-white"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  {stage}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <WorkflowAlertBanner
        banner={feedbackBanner}
        onDismiss={clearFeedbackBanner}
      />

      {article.latestEditorialFeedback?.comment && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 text-xs text-amber-950">
          <p className="font-semibold tracking-wide uppercase">
            Latest Editorial Decision Feedback:{" "}
            {article.latestEditorialFeedback.decision || article.status}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed">
            {article.latestEditorialFeedback.comment}
          </p>
          <p className="mt-1.5 text-[11px] text-amber-800">
            By {article.latestEditorialFeedback.actor?.fullName || "Desk Editor"}
            {article.latestEditorialFeedback.createdAt
              ? ` · ${new Date(article.latestEditorialFeedback.createdAt).toLocaleString()}`
              : ""}
          </p>
        </div>
      )}

      {/* Main Content & Metadata Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Article Copy or Inline Revision Editor */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-700" />
                <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                  {editing ? "Edit Article Revision" : "Story Copy"}
                </h2>
              </div>
              {actions.canEdit && !editing && (
                <Link
                  to={`/dashboard/ai-newsroom?articleId=${article.id}`}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Open in AI Newsroom
                </Link>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSaveContentEdit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="workspace-edit-title"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Headline *
                  </label>
                  <input
                    id="workspace-edit-title"
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    disabled={savingEdit}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="workspace-edit-section"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Section
                    </label>
                    <input
                      id="workspace-edit-section"
                      type="text"
                      value={editSection}
                      onChange={(e) => setEditSection(e.target.value)}
                      disabled={savingEdit}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="workspace-edit-language"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Primary Language
                    </label>
                    <select
                      id="workspace-edit-language"
                      value={editLanguage}
                      onChange={(e) => setEditLanguage(e.target.value)}
                      disabled={savingEdit}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0B132B]"
                    >
                      {!(languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES).some(
                        (l) => l.name.toLowerCase() === String(editLanguage || "").toLowerCase()
                      ) && editLanguage ? (
                        <option value={editLanguage}>{editLanguage}</option>
                      ) : null}
                      {(languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES).map((lang) => (
                        <option key={lang.code || lang.name} value={lang.name}>
                          {languageLabel(lang) || lang.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="workspace-edit-summary"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Summary / Deck
                  </label>
                  <input
                    id="workspace-edit-summary"
                    type="text"
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    disabled={savingEdit}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="workspace-edit-content"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Article Body
                  </label>
                  <textarea
                    id="workspace-edit-content"
                    rows={10}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    disabled={savingEdit}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B]"
                  />
                </div>

                {editError && (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {editError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => {
                      setEditing(false);
                      setEditError("");
                    }}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-60"
                  >
                    {savingEdit && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>{savingEdit ? "Saving..." : "Save Copy"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 space-y-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {article.content?.trim() ? (
                  article.content
                ) : (
                  <p className="italic text-slate-400">
                    No article body copy added yet.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Editorial Review Comments Thread */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <MessageSquare className="h-4 w-4 text-blue-700" />
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Editorial Review Comments ({comments.length})
              </h2>
            </div>

            {comments.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No editorial review comments or decision feedback recorded yet.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#0B132B]">
                          {c.author?.fullName || "User"}
                        </span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          {c.actorRole}
                        </span>
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                          {COMMENT_TYPE_LABELS[c.type] || c.type}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          Rev v{c.revisionNumber}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {c.createdAt
                          ? new Date(c.createdAt).toLocaleString()
                          : ""}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-700">{c.comment}</p>
                    {c.fromStatus && c.toStatus && c.fromStatus !== c.toStatus && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Transition: {c.fromStatus} &rarr; {c.toStatus}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handlePostComment} className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
              <label
                htmlFor="article-comment-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Add Editorial Comment / Note
              </label>
              <textarea
                id="article-comment-input"
                rows={3}
                value={commentText}
                onChange={(e) => {
                  setCommentText(e.target.value);
                  if (commentError) setCommentError("");
                }}
                disabled={postingComment}
                placeholder="Share review observations or author response..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              />
              {commentError && (
                <p className="text-xs font-medium text-rose-700">
                  {commentError}
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={postingComment}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
                >
                  {postingComment && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>{postingComment ? "Posting..." : "Post Comment"}</span>
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Right Column: Metadata, Verification & Audit History */}
        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
              Workflow Metadata
            </h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Primary Language</dt>
                <dd className="text-right font-semibold text-[#0B132B]">
                  {article.language || "English"}
                  {(article.languageCode ||
                    resolveLanguageSelection(article.language, languagesMeta).languageCode) && (
                    <span className="ml-1 font-mono text-[11px] font-normal uppercase text-slate-500">
                      (
                      {article.languageCode ||
                        resolveLanguageSelection(article.language, languagesMeta).languageCode}
                      )
                    </span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Geographic Context</dt>
                <dd className="text-right font-semibold text-[#0B132B]">
                  {(() => {
                    const geo = deriveArticleGeoContext(
                      article,
                      linkedNewspaperDetails ? { [linkedNewspaperDetails.id]: linkedNewspaperDetails } : {}
                    );
                    if (geo.state || geo.district || geo.city) {
                      return [geo.city, geo.district, geo.state].filter(Boolean).join(", ");
                    }
                    return geo.newspaperName ? `${geo.newspaperName} (All Regions)` : "Not specified";
                  })()}
                </dd>
              </div>
              {Array.isArray(article.translations) && article.translations.length > 0 && (
                <div className="border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Available Translations</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {article.translations.map((tr, idx) => (
                      <span
                        key={`${tr.language}-${idx}`}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#0B132B]"
                      >
                        {tr.language} ({tr.status || "draft"})
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Author</dt>
                <dd className="text-right font-semibold text-[#0B132B]">
                  {article.author?.fullName || "Unknown"}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Assigned Reviewer</dt>
                <dd className="text-right font-semibold text-[#0B132B]">
                  {article.assignedReviewer?.fullName || "Unassigned"}
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Revision / Submissions</dt>
                <dd className="text-right font-mono text-slate-700">
                  Rev v{article.revisionNumber ?? 1} ({article.submissionCount ?? 0}{" "}
                  submits)
                </dd>
              </div>
              {article.submittedAt && (
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Last Submitted</dt>
                  <dd className="text-right text-slate-700">
                    {new Date(article.submittedAt).toLocaleString()}
                  </dd>
                </div>
              )}
              {article.approvedBy?.fullName && (
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Approved By</dt>
                  <dd className="text-right font-semibold text-emerald-800">
                    {article.approvedBy.fullName}
                  </dd>
                </div>
              )}
              {article.rejectedBy?.fullName && (
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Rejected By</dt>
                  <dd className="text-right font-semibold text-rose-800">
                    {article.rejectedBy.fullName}
                  </dd>
                </div>
              )}
              {article.publishedBy?.fullName && (
                <div className="flex justify-between gap-2 pb-1">
                  <dt className="text-slate-500">Published By</dt>
                  <dd className="text-right font-semibold text-emerald-800">
                    {article.publishedBy.fullName}
                  </dd>
                </div>
              )}
            </dl>

            {/* Phase 10 Verification Quick Status */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#0B132B]">
                <ShieldCheck className="h-4 w-4 text-blue-700" />
                <span>Fact Verification Status</span>
              </div>
              <p className="mt-1 text-slate-600">
                {article.verificationSummary?.latestReport
                  ? `Status: ${article.verificationSummary.reviewStatus || article.verificationSummary.verdict || "Report Ready"}`
                  : "No verification report generated yet."}
              </p>
              <Link
                to={
                  article.verificationSummary?.latestReport
                    ? `/dashboard/verification/reports/${article.verificationSummary.latestReport}`
                    : "/dashboard/verification"
                }
                className="mt-2 inline-block font-semibold text-blue-700 hover:underline"
              >
                {article.verificationSummary?.latestReport
                  ? "Inspect Verification Report"
                  : "Open Verification Workbench"}
              </Link>
            </div>

            {article.linkedEditions?.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0B132B]">
                  <Layers className="h-3.5 w-3.5 text-blue-700" />
                  <span>Linked Print Editions</span>
                </p>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {article.linkedEditions.map((ed) => (
                    <li key={ed.id}>
                      <Link
                        to={`/dashboard/editions/${ed.id}`}
                        className="text-blue-700 hover:underline"
                      >
                        {ed.name} ({ed.status})
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Editorial Audit History */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <History className="h-4 w-4 text-blue-700" />
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                Editorial Activity History
              </h2>
            </div>

            {history.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No editorial workflow activity recorded yet.
              </p>
            ) : (
              <ul className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
                {history.map((act) => (
                  <li
                    key={act.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <p className="font-medium text-[#0B132B]">{act.summary}</p>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>
                        {act.actor?.fullName || "System"} &middot;{" "}
                        {act.createdAt
                          ? new Date(act.createdAt).toLocaleString()
                          : ""}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <EditorialActionModal {...modalProps} />
    </div>
  );
};

export default ArticleWorkflowWorkspacePage;
