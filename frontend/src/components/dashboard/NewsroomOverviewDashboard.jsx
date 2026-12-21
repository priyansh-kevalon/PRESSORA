import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  FilePlus2,
  MailWarning,
  PenLine,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import AdminDashboardWorkspace from "./AdminDashboardWorkspace.jsx";
import EditorDashboardWorkspace from "./EditorDashboardWorkspace.jsx";
import JournalistDashboardWorkspace from "./JournalistDashboardWorkspace.jsx";
import ReporterDashboardWorkspace from "./ReporterDashboardWorkspace.jsx";
import ChiefEditorDashboardWorkspace from "./ChiefEditorDashboardWorkspace.jsx";
import DesignerDashboardWorkspace from "./DesignerDashboardWorkspace.jsx";
import PrepressDashboardWorkspace from "./PrepressDashboardWorkspace.jsx";
import CreateArticleModal from "./CreateArticleModal.jsx";
import EditorialActionModal from "./EditorialActionModal.jsx";
import WorkflowAlertBanner from "./WorkflowAlertBanner.jsx";
import DashboardOverviewSkeleton from "./DashboardOverviewSkeleton.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { useOrganization } from "../../hooks/useOrganization.js";
import { useEditorialWorkflowActions } from "../../hooks/useEditorialWorkflowActions.js";
import { resendVerificationEmail } from "../../services/authService.js";
import { fetchWorkflowArticles } from "../../services/articleWorkflowService.js";
import {
  fetchDashboardActivity,
  fetchDashboardOverview,
  fetchDashboardWorkflow,
  fetchRecentArticles,
} from "../../services/dashboardService.js";
import { getMediaAssets } from "../../services/mediaService.js";
import { fetchNewspapers } from "../../services/newspaperService.js";
import {
  fetchOrganizationInvitations,
  fetchOrganizationMembers,
} from "../../services/organizationService.js";

const NewsroomOverviewDashboard = ({ dashboardRole }) => {
  const { user } = useAuth();
  const { activeOrganization, activeRole } = useOrganization();
  const outletContext = useOutletContext() || {};
  const openCreateOrgModal = outletContext.openCreateOrgModal;

  const rawRole = dashboardRole || activeRole || user?.role || "Journalist";
  const effectiveRole =
    activeRole === "Journalist" ? "Journalist" : rawRole;
  const isEditorialManager =
    effectiveRole === "Editor" || effectiveRole === "ChiefEditor";
  const orgId = activeOrganization?.id || "";

  const [overview, setOverview] = useState(null);
  const [articles, setArticles] = useState([]);
  const [pendingReviewArticles, setPendingReviewArticles] = useState([]);
  const [roleArticlesPool, setRoleArticlesPool] = useState([]);
  const [activities, setActivities] = useState([]);
  const [workflow, setWorkflow] = useState({ stages: [], chartSeries: [] });
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [newspapers, setNewspapers] = useState([]);
  const [mediaSummary, setMediaSummary] = useState({ total: 0, assets: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createArticleOpen, setCreateArticleOpen] = useState(false);

  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const baseRequests = [
        fetchDashboardOverview(orgId),
        fetchRecentArticles({ organizationId: orgId, limit: 8 }),
        fetchDashboardActivity({ organizationId: orgId, limit: 10 }),
        fetchDashboardWorkflow(orgId),
      ];

      const [ovRes, artRes, actRes, wfRes] = await Promise.all(baseRequests);

      setOverview(ovRes?.data || null);
      setArticles(artRes?.data?.articles || []);
      setActivities(actRes?.data?.activities || []);
      setWorkflow(wfRes?.data || { stages: [], chartSeries: [] });

      if (!orgId) {
        setPendingReviewArticles([]);
        setRoleArticlesPool([]);
        setMembers([]);
        setInvitations([]);
        setNewspapers([]);
        setMediaSummary({ total: 0, assets: [] });
        return;
      }

      const [newspapersResult] = await Promise.allSettled([
        fetchNewspapers({ limit: 100 }),
      ]);
      setNewspapers(
        newspapersResult.status === "fulfilled"
          ? newspapersResult.value?.data?.newspapers || []
          : []
      );

      if (effectiveRole === "Admin") {
        const [memResult, invResult, mediaResult] = await Promise.allSettled([
          fetchOrganizationMembers(orgId),
          fetchOrganizationInvitations(orgId),
          getMediaAssets({ limit: 4 }),
        ]);

        setMembers(
          memResult.status === "fulfilled"
            ? memResult.value?.data?.members || []
            : []
        );
        setInvitations(
          invResult.status === "fulfilled"
            ? invResult.value?.data?.invitations || []
            : []
        );
        if (mediaResult.status === "fulfilled") {
          const mData = mediaResult.value?.data || {};
          setMediaSummary({
            total: mData.pagination?.total ?? mData.assets?.length ?? 0,
            assets: mData.assets || [],
          });
        } else {
          setMediaSummary({ total: 0, assets: [] });
        }
        setPendingReviewArticles([]);
        setRoleArticlesPool([]);
      } else if (isEditorialManager) {
        const [memResult, subResult, revResult, poolResult] =
          await Promise.allSettled([
            fetchOrganizationMembers(orgId),
            fetchWorkflowArticles({ status: "Submitted", limit: 6 }),
            fetchWorkflowArticles({ status: "Under Review", limit: 6 }),
            fetchWorkflowArticles({ limit: 25 }),
          ]);

        setMembers(
          memResult.status === "fulfilled"
            ? memResult.value?.data?.members || []
            : []
        );
        const submittedList =
          subResult.status === "fulfilled"
            ? subResult.value?.data?.articles || []
            : [];
        const underReviewList =
          revResult.status === "fulfilled"
            ? revResult.value?.data?.articles || []
            : [];
        const combined = [...underReviewList, ...submittedList].sort(
          (a, b) =>
            new Date(b.submittedAt || b.updatedAt).getTime() -
            new Date(a.submittedAt || a.updatedAt).getTime()
        );
        setPendingReviewArticles(combined.slice(0, 6));
        setRoleArticlesPool(
          poolResult.status === "fulfilled"
            ? poolResult.value?.data?.articles || []
            : []
        );
        setInvitations([]);
        setMediaSummary({ total: 0, assets: [] });
      } else {
        // Journalist: strictly author-scoped endpoints only
        const [myPoolResult] = await Promise.allSettled([
          fetchWorkflowArticles({ limit: 25 }),
        ]);
        setRoleArticlesPool(
          myPoolResult.status === "fulfilled"
            ? myPoolResult.value?.data?.articles || []
            : []
        );
        setMembers([]);
        setInvitations([]);
        setMediaSummary({ total: 0, assets: [] });
        setPendingReviewArticles([]);
      }
    } catch (err) {
      setError(err.message || "Failed to load newsroom dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [effectiveRole, isEditorialManager, orgId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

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
              {activeOrganization?.isOwner && (
                <Link
                  to="/dashboard/organization-owner"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>Owner Controls</span>
                </Link>
              )}
            </>
          )}

          {isEditorialManager && (
            <>
              <button
                type="button"
                disabled={!hasOrganization}
                onClick={() => setCreateArticleOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#0B132B] transition hover:bg-slate-50 disabled:opacity-50"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-blue-700" />
                <span>Create Article</span>
              </button>
              <Link
                to="/dashboard/review"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Open Review Queue</span>
              </Link>
            </>
          )}

          {effectiveRole === "Journalist" && (
            <>
              <Link
                to="/dashboard/ai-newsroom"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-[#0B132B] transition hover:bg-slate-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                <span>AI Article Assistant</span>
              </Link>
              <button
                type="button"
                disabled={!hasOrganization}
                onClick={() => setCreateArticleOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#132043] disabled:opacity-50"
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>Create New Article</span>
              </button>
            </>
          )}
          {effectiveRole === "Reporter" && (
            <button
              type="button"
              disabled={!hasOrganization}
              onClick={() => setCreateArticleOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#132043] disabled:opacity-50"
            >
              <PenLine className="h-3.5 w-3.5" />
              <span>Create New Article</span>
            </button>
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
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboardData}
            className="shrink-0 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <DashboardOverviewSkeleton role={effectiveRole} />
      ) : effectiveRole === "Admin" ? (
        <AdminDashboardWorkspace
          overview={overview}
          workflow={workflow}
          activities={activities}
          members={members}
          invitations={invitations}
          newspapers={newspapers}
          mediaSummary={mediaSummary}
          activeOrganization={activeOrganization}
          hasOrganization={hasOrganization}
        />
      ) : isEditorialManager ? (
        effectiveRole === "ChiefEditor" ? (
          <ChiefEditorDashboardWorkspace
            overview={overview}
            workflow={workflow}
            pendingReviewArticles={pendingReviewArticles}
            articles={articles}
            decisionPool={roleArticlesPool}
            newspapers={newspapers}
            members={members}
            activities={activities}
            currentUserId={user?.id || ""}
            hasOrganization={hasOrganization}
            onCreateArticle={() => setCreateArticleOpen(true)}
            onWorkflowAction={triggerWorkflowAction}
            busyArticleId={submittingArticleId}
          />
        ) : (
          <EditorDashboardWorkspace
            overview={overview}
            workflow={workflow}
            pendingReviewArticles={pendingReviewArticles}
            articles={articles}
            decisionPool={roleArticlesPool}
            newspapers={newspapers}
            members={members}
            activities={activities}
            currentUserId={user?.id || ""}
            hasOrganization={hasOrganization}
            onCreateArticle={() => setCreateArticleOpen(true)}
            onWorkflowAction={triggerWorkflowAction}
            busyArticleId={submittingArticleId}
          />
        )
      ) : effectiveRole === "Reporter" ? (
        <ReporterDashboardWorkspace
          overview={overview}
          workflow={workflow}
          articles={articles}
          personalArticlesPool={roleArticlesPool}
          newspapers={newspapers}
          activities={activities}
          currentUserId={user?.id || ""}
          hasOrganization={hasOrganization}
          onCreateArticle={() => setCreateArticleOpen(true)}
          onWorkflowAction={triggerWorkflowAction}
          busyArticleId={submittingArticleId}
        />
      ) : effectiveRole === "Designer" ? (
        <DesignerDashboardWorkspace hasOrganization={hasOrganization} />
      ) : effectiveRole === "PrepressOperator" ? (
        <PrepressDashboardWorkspace hasOrganization={hasOrganization} />
      ) : (
        <JournalistDashboardWorkspace
          overview={overview}
          workflow={workflow}
          articles={articles}
          personalArticlesPool={roleArticlesPool}
          newspapers={newspapers}
          activities={activities}
          currentUserId={user?.id || ""}
          hasOrganization={hasOrganization}
          onCreateArticle={() => setCreateArticleOpen(true)}
          onWorkflowAction={triggerWorkflowAction}
          busyArticleId={submittingArticleId}
        />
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
