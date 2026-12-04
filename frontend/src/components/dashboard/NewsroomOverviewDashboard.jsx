import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  MailWarning,
  RefreshCw,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import OverviewStatCards from "./OverviewStatCards.jsx";
import QuickActionsBar from "./QuickActionsBar.jsx";
import EditorialWorkflowPanel from "./EditorialWorkflowPanel.jsx";
import ArticleActivityChart from "./ArticleActivityChart.jsx";
import RecentArticlesTable from "./RecentArticlesTable.jsx";
import ActivityTimeline from "./ActivityTimeline.jsx";
import CreateArticleModal from "./CreateArticleModal.jsx";
import EditorialActionModal from "./EditorialActionModal.jsx";
import WorkflowAlertBanner from "./WorkflowAlertBanner.jsx";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { useOrganization } from "../../hooks/useOrganization.js";
import { useEditorialWorkflowActions } from "../../hooks/useEditorialWorkflowActions.js";
import { resendVerificationEmail } from "../../services/authService.js";
import {
  fetchDashboardActivity,
  fetchDashboardOverview,
  fetchDashboardWorkflow,
  fetchRecentArticles,
} from "../../services/dashboardService.js";
import { fetchOrganizationMembers } from "../../services/organizationService.js";
import { EDITORIAL_REVIEWER_ROLES } from "../../utils/articleWorkflowHelpers.js";

const NewsroomOverviewDashboard = ({ dashboardRole }) => {
  const { user } = useAuth();
  const { activeOrganization, activeRole } = useOrganization();
  const outletContext = useOutletContext() || {};
  const openCreateOrgModal = outletContext.openCreateOrgModal;

  const effectiveRole = dashboardRole || activeRole || user?.role || "Journalist";
  const orgId = activeOrganization?.id || "";

  const [overview, setOverview] = useState(null);
  const [articles, setArticles] = useState([]);
  const [activities, setActivities] = useState([]);
  const [workflow, setWorkflow] = useState({ stages: [], chartSeries: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [members, setMembers] = useState([]);
  const [createArticleOpen, setCreateArticleOpen] = useState(false);

  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ovRes, artRes, actRes, wfRes] = await Promise.all([
        fetchDashboardOverview(orgId),
        fetchRecentArticles({ organizationId: orgId, limit: 8 }),
        fetchDashboardActivity({ organizationId: orgId, limit: 10 }),
        fetchDashboardWorkflow(orgId),
      ]);

      setOverview(ovRes?.data || null);
      setArticles(artRes?.data?.articles || []);
      setActivities(actRes?.data?.activities || []);
      setWorkflow(wfRes?.data || { stages: [], chartSeries: [] });
    } catch (err) {
      setError(err.message || "Failed to load newsroom dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    if (!orgId || !EDITORIAL_REVIEWER_ROLES.has(effectiveRole)) {
      setMembers([]);
      return;
    }
    let active = true;
    fetchOrganizationMembers(orgId)
      .then((res) => {
        if (active) setMembers(res?.data?.members || []);
      })
      .catch(() => {
        if (active) setMembers([]);
      });
    return () => {
      active = false;
    };
  }, [effectiveRole, orgId]);

  const {
    submittingArticleId,
    feedbackBanner,
    setFeedbackBanner,
    clearFeedbackBanner,
    triggerWorkflowAction,
    modalProps,
  } = useEditorialWorkflowActions({
    onRefresh: loadDashboardData,
    members,
  });

  const handleResendVerification = async () => {
    if (!user?.email) return;
    setResending(true);
    setResendMessage("");
    try {
      const res = await resendVerificationEmail(user.email);
      setResendMessage(
        res?.message || "Verification instructions sent if email is unverified."
      );
    } catch (err) {
      setResendMessage(err.message || "Unable to resend verification email.");
    } finally {
      setResending(false);
    }
  };

  const hasOrganization = Boolean(overview?.hasOrganization && activeOrganization);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
              <Shield className="h-3 w-3" aria-hidden="true" />
              {effectiveRole} Dashboard
            </span>
            {user?.isEmailVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-3 w-3" />
                Verified Email
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                Unverified Email
              </span>
            )}
          </div>
          <h1 className="mt-2.5 font-serif text-3xl font-semibold text-[#0B132B]">
            Welcome, {user?.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeOrganization
              ? `Active Organization: ${activeOrganization.name} (${activeOrganization.slug})`
              : "Create or join a newsroom organization to begin publishing."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboardData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          {effectiveRole === "Admin" && (
            <>
              <Link
                to="/dashboard/users"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#0B132B] transition hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5 text-blue-700" />
                <span>Manage Users</span>
              </Link>
              <Link
                to="/dashboard/settings/organization"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Organization Settings</span>
              </Link>
            </>
          )}

          {effectiveRole === "Editor" && (
            <Link
              to="/dashboard/review"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Open Review Queue</span>
            </Link>
          )}
        </div>
      </div>

      {/* Email Verification Pending Banner */}
      {!user?.isEmailVerified && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Email Verification Pending</p>
              <p className="mt-0.5 text-amber-800">
                Verify <strong>{user?.email}</strong> to complete your account
                verification.
              </p>
              {resendMessage && (
                <p className="mt-1 font-medium text-[#0B132B]">{resendMessage}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleResendVerification}
            disabled={resending}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
          >
            {resending ? "Sending..." : "Resend Verification Email"}
          </button>
        </div>
      )}

      {/* Empty Organization Onboarding Prompt */}
      {!loading && !hasOrganization && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-50/70 p-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B132B] text-white">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Create Your Newsroom Organization
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                All articles, editions, and analytics are isolated by
                organization. Create your newsroom workspace to begin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreateOrgModal}
            className="shrink-0 rounded-lg bg-[#0B132B] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
          >
            Create Organization
          </button>
        </div>
      )}

      <WorkflowAlertBanner
        banner={feedbackBanner}
        onDismiss={clearFeedbackBanner}
      />

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading live MongoDB newsroom metrics..." />
        </div>
      ) : (
        <>
          <OverviewStatCards
            stats={overview?.stats}
            personalStats={overview?.personalStats}
            role={effectiveRole}
          />

          <QuickActionsBar
            hasOrganization={hasOrganization}
            role={effectiveRole}
            onCreateArticle={() => setCreateArticleOpen(true)}
          />

          {/* Newspaper & Edition Production Metrics */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                  Publications & Editions
                </h2>
                <Link
                  to="/dashboard/newspapers"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Open Publications
                </Link>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-slate-500">Active Newspapers</p>
                  <p className="mt-1 font-serif text-2xl font-bold text-[#0B132B]">
                    {overview?.newspaperStats?.activeNewspapers ?? 0}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    of {overview?.newspaperStats?.totalNewspapers ?? 0} total
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-slate-500">Total Editions</p>
                  <p className="mt-1 font-serif text-2xl font-bold text-[#0B132B]">
                    {overview?.editionStats?.totalEditions ?? 0}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-700">
                    {overview?.editionStats?.publishedEditions ?? 0} published
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-slate-500">Draft Editions</p>
                  <p className="mt-1 font-serif text-2xl font-bold text-amber-700">
                    {overview?.editionStats?.draftEditions ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-slate-500">Scheduled Editions</p>
                  <p className="mt-1 font-serif text-2xl font-bold text-purple-700">
                    {overview?.editionStats?.scheduledEditions ?? 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                  Recent Editions
                </h2>
                <Link
                  to="/dashboard/editions"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  All Editions
                </Link>
              </div>
              {!overview?.recentEditions || overview.recentEditions.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-5 text-xs text-slate-500">
                  No newspaper editions scheduled yet for this organization.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {overview.recentEditions.map((ed) => (
                    <li
                      key={ed.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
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
                          {ed.articleCount ?? 0} articles
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {ed.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <EditorialWorkflowPanel stages={workflow.stages || []} />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <ArticleActivityChart data={workflow.chartSeries || []} />
            </div>
            <div className="xl:col-span-5">
              <ActivityTimeline activities={activities} />
            </div>
          </div>

          <RecentArticlesTable
            articles={articles}
            role={effectiveRole}
            currentUserId={user?.id || ""}
            hasOrganization={hasOrganization}
            onWorkflowAction={triggerWorkflowAction}
            busyArticleId={submittingArticleId}
            onCreateClick={() => setCreateArticleOpen(true)}
          />
        </>
      )}

      <CreateArticleModal
        open={createArticleOpen}
        onClose={() => setCreateArticleOpen(false)}
        onCreated={() => {
          setFeedbackBanner({
            tone: "success",
            text: "Article saved to MongoDB.",
          });
          loadDashboardData();
        }}
      />

      <EditorialActionModal {...modalProps} />
    </div>
  );
};

export default NewsroomOverviewDashboard;
