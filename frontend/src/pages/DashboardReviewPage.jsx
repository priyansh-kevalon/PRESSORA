import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardCheck, RefreshCw } from "lucide-react";
import RecentArticlesTable from "../components/dashboard/RecentArticlesTable.jsx";
import EditorialActionModal from "../components/dashboard/EditorialActionModal.jsx";
import WorkflowAlertBanner from "../components/dashboard/WorkflowAlertBanner.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import { useEditorialWorkflowActions } from "../hooks/useEditorialWorkflowActions.js";
import { fetchWorkflowArticles } from "../services/articleWorkflowService.js";
import { fetchOrganizationMembers } from "../services/organizationService.js";
import { REVIEW_QUEUE_TABS } from "../utils/articleWorkflowHelpers.js";

const QUEUE_SCOPES = [
  { id: "all", label: "All Organization Desk" },
  { id: "me", label: "Assigned to Me" },
  { id: "unassigned", label: "Unassigned Only" },
];

const DashboardReviewPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { activeOrganization, activeRole } = useOrganization();

  const queryStatus = searchParams.get("status") || "";
  const initialStatus = REVIEW_QUEUE_TABS.includes(queryStatus)
    ? queryStatus
    : "Submitted";

  const [statusTab, setStatusTab] = useState(initialStatus);
  const [queueScope, setQueueScope] = useState("all");

  useEffect(() => {
    const nextQueryStatus = searchParams.get("status") || "";
    if (REVIEW_QUEUE_TABS.includes(nextQueryStatus)) {
      setStatusTab(nextQueryStatus);
    }
  }, [searchParams]);
  const [articles, setArticles] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadQueue = useCallback(async () => {
    if (!activeOrganization?.id) {
      setArticles([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");
    try {
      const res = await fetchWorkflowArticles({
        status: statusTab,
        ...(queueScope === "me" && { assignedReviewer: "me" }),
        ...(queueScope === "unassigned" && { unassignedOnly: true }),
        limit: 50,
      });
      setArticles(res?.data?.articles || []);
    } catch (err) {
      setLoadError(err.message || "Failed to load editorial review queue.");
    } finally {
      setLoading(false);
    }
  }, [activeOrganization?.id, queueScope, statusTab]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!activeOrganization?.id) {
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
  }, [activeOrganization?.id]);

  const {
    submittingArticleId,
    feedbackBanner,
    clearFeedbackBanner,
    triggerWorkflowAction,
    modalProps,
  } = useEditorialWorkflowActions({
    onRefresh: loadQueue,
    members,
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
              <ClipboardCheck className="h-4 w-4" />
              <span>Editorial Review Queue</span>
            </div>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
              Submissions &amp; Desk Approvals
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Assign reviewers, start editorial review, request author revisions,
              or approve copy for publication. Self-review and self-approval are
              enforced as blocked on the server.
            </p>
          </div>

          <button
            type="button"
            onClick={loadQueue}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh Queue</span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {REVIEW_QUEUE_TABS.map((stage) => (
            <button
              key={stage}
              type="button"
              onClick={() => {
                setStatusTab(stage);
                setSearchParams(stage === "Submitted" ? {} : { status: stage });
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                statusTab === stage
                  ? "bg-[#0B132B] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {stage}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">
            Reviewer Filter:
          </span>
          {QUEUE_SCOPES.map((scope) => (
            <button
              key={scope.id}
              type="button"
              onClick={() => setQueueScope(scope.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                queueScope === scope.id
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {scope.label}
            </button>
          ))}
        </div>
      </div>

      {loadError && (
        <WorkflowAlertBanner
          banner={{ tone: "error", text: loadError }}
          onDismiss={() => setLoadError("")}
        />
      )}

      <WorkflowAlertBanner
        banner={feedbackBanner}
        onDismiss={clearFeedbackBanner}
      />

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading review queue..." />
        </div>
      ) : (
        <RecentArticlesTable
          articles={articles}
          role={activeRole}
          currentUserId={user?.id || ""}
          hasOrganization={Boolean(activeOrganization)}
          onWorkflowAction={triggerWorkflowAction}
          busyArticleId={submittingArticleId}
        />
      )}

      <EditorialActionModal {...modalProps} />
    </div>
  );
};

export default DashboardReviewPage;
