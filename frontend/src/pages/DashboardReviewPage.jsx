import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import RecentArticlesTable from "../components/dashboard/RecentArticlesTable.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchRecentArticles,
  updateDashboardArticleStatus,
} from "../services/dashboardService.js";

const DashboardReviewPage = () => {
  const { activeOrganization, activeRole } = useOrganization();
  const [statusTab, setStatusTab] = useState("Submitted");
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRecentArticles({
        organizationId: activeOrganization?.id || "",
        status: statusTab,
        limit: 40,
      });
      setArticles(res?.data?.articles || []);
    } catch (err) {
      setFeedback(err.message || "Failed to load editorial review queue.");
    } finally {
      setLoading(false);
    }
  }, [activeOrganization?.id, statusTab]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleStatusChange = async (articleId, nextStatus) => {
    setFeedback("");
    try {
      await updateDashboardArticleStatus(articleId, nextStatus);
      setFeedback(`Article moved to ${nextStatus}.`);
      await loadQueue();
    } catch (err) {
      setFeedback(err.message || "Permission denied or update failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
          <ClipboardCheck className="h-4 w-4" />
          <span>Editorial Review Queue</span>
        </div>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
          Submissions &amp; Desk Approvals
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review submitted drafts, approve copy for press, or track rejected
          revisions. Editors and Admins hold approval permissions.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {["Submitted", "Under Review", "Approved", "Rejected", "Published"].map(
            (stage) => (
              <button
                key={stage}
                type="button"
                onClick={() => setStatusTab(stage)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  statusTab === stage
                    ? "bg-[#0B132B] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {stage}
              </button>
            )
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading review queue..." />
        </div>
      ) : (
        <RecentArticlesTable
          articles={articles}
          role={activeRole}
          hasOrganization={Boolean(activeOrganization)}
          onStatusChange={handleStatusChange}
        />
      )}
    </div>
  );
};

export default DashboardReviewPage;
