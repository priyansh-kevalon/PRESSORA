import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  GitCompare,
  History,
  Inbox,
  LayoutGrid,
  Loader2,
  Newspaper,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  User,
} from "lucide-react";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import AdditionalEvidenceRequestsSection from "../components/verification/AdditionalEvidenceRequestsSection.jsx";
import ClaimsReviewSection from "../components/verification/ClaimsReviewSection.jsx";
import DisagreementsSection from "../components/verification/DisagreementsSection.jsx";
import EditorialReviewSignOffSection from "../components/verification/EditorialReviewSignOffSection.jsx";
import EvidenceReviewSection from "../components/verification/EvidenceReviewSection.jsx";
import SignOffHistoryTimelineSection from "../components/verification/SignOffHistoryTimelineSection.jsx";
import {
  AiStatusBadge,
  JobStatusBadge,
  ReviewStatusBadge,
  RiskLevelBadge,
  TonePill,
} from "../components/verification/VerificationBadges.jsx";
import {
  VerificationAdvisoryNotice,
  VerificationErrorState,
  VerificationToast,
  WorkbenchSkeleton,
} from "../components/verification/VerificationFeedbackUI.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchRecentArticles } from "../services/dashboardService.js";
import {
  getReportReviewSummary,
  listReportActivities,
  retryVerificationReport,
} from "../services/verificationService.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";
import {
  formatDateTime,
  getIdString,
  isWorkspaceReportCurrent,
  resolveReviewerDisplayName,
} from "../utils/verificationHelpers.js";

const REPORT_SECTIONS = [
  { id: "overview", label: "Report Summary", path: "", icon: LayoutGrid },
  { id: "claims", label: "Claims Review", path: "/claims", icon: ClipboardCheck },
  { id: "evidence", label: "Evidence Review", path: "/evidence", icon: FileCheck2 },
  {
    id: "disagreements",
    label: "AI vs Human Disagreements",
    path: "/disagreements",
    icon: GitCompare,
  },
  {
    id: "requests",
    label: "Additional Evidence Requests",
    path: "/requests",
    icon: Inbox,
  },
  {
    id: "editorial-review",
    label: "Editorial Review & Sign-off",
    path: "/editorial-review",
    icon: ShieldCheck,
  },
  {
    id: "history",
    label: "Sign-off History & Audit",
    path: "/history",
    icon: History,
  },
];

const RETRYABLE_JOB_STATES = new Set(["failed", "unavailable", "partial"]);

const VerificationReportWorkspacePage = ({ section = "overview" }) => {
  const { reportId } = useParams();
  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const canReview = hasRolePermission(activeRole, PERMISSIONS.VERIFICATION_REVIEW);
  const canSignOff = hasRolePermission(
    activeRole,
    PERMISSIONS.VERIFICATION_SIGNOFF
  );
  const canRun = hasRolePermission(activeRole, PERMISSIONS.VERIFICATION_RUN);

  const [summaryData, setSummaryData] = useState(null);
  const [articleContext, setArticleContext] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const [retryConfirmOpen, setRetryConfirmOpen] = useState(false);
  const latestLoadSeqRef = useRef(0);
  const loadedReportIdRef = useRef("");

  const loadWorkspace = useCallback(async () => {
    const requestSeq = ++latestLoadSeqRef.current;

    if (!orgId || !reportId) {
      loadedReportIdRef.current = "";
      setSummaryData(null);
      setArticleContext(null);
      setActivities([]);
      setLoading(false);
      return;
    }

    const isSameReportRefresh = loadedReportIdRef.current === String(reportId);
    setLoading(true);
    setError("");
    if (!isSameReportRefresh) {
      loadedReportIdRef.current = "";
      setSummaryData(null);
      setArticleContext(null);
      setActivities([]);
    }

    try {
      const [summaryRes, activitiesRes] = await Promise.all([
        getReportReviewSummary(reportId),
        listReportActivities(reportId, { limit: 100 }).catch(() => null),
      ]);

      if (requestSeq !== latestLoadSeqRef.current) {
        return;
      }

      const data = summaryRes?.data || null;
      loadedReportIdRef.current = getIdString(data?.report);
      setSummaryData(data);
      setActivities(
        activitiesRes?.data?.activities || data?.activity || []
      );

      if (data?.article?.title) {
        fetchRecentArticles({
          organizationId: orgId,
          search: data.article.title,
          limit: 20,
        })
          .then((artRes) => {
            if (requestSeq !== latestLoadSeqRef.current) return;
            const match = (artRes?.data?.articles || []).find(
              (a) => a.id === data.article.id
            );
            setArticleContext(match || null);
          })
          .catch(() => {
            if (requestSeq === latestLoadSeqRef.current) {
              setArticleContext(null);
            }
          });
      } else {
        setArticleContext(null);
      }
    } catch (err) {
      if (requestSeq !== latestLoadSeqRef.current) {
        return;
      }
      loadedReportIdRef.current = "";
      setSummaryData(null);
      setArticleContext(null);
      setError(err?.message || "Unable to load verification report workspace.");
    } finally {
      if (requestSeq === latestLoadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [orgId, reportId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const refreshActivitiesOnly = async () => {
    if (!reportId) return;
    const res = await listReportActivities(reportId, { limit: 100 });
    setActivities(res?.data?.activities || []);
  };

  const executeRetry = async () => {
    if (!reportId) return;
    setRetrying(true);
    setRetryConfirmOpen(false);
    try {
      await retryVerificationReport(reportId, { triggerMode: "sync" });
      setToast({
        type: "success",
        title: "Verification report retried",
        message:
          "Latest claims and grounded evidence were refreshed. Any prior active sign-off has been invalidated.",
      });
      await loadWorkspace();
    } catch (err) {
      setToast({
        type: "error",
        title: "Retry Failed",
        message: err?.message || "Unable to retry verification report.",
      });
    } finally {
      setRetrying(false);
    }
  };

  const loadedMatchesRoute = isWorkspaceReportCurrent({
    summaryData,
    routeReportId: reportId,
  });

  if (loading && !loadedMatchesRoute) {
    return <WorkbenchSkeleton rows={5} />;
  }

  if (error || !loadedMatchesRoute) {
    return (
      <div className="space-y-4">
        <Link
          to="/dashboard/verification"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Verification Workbench</span>
        </Link>
        <VerificationErrorState
          message={error || "Verification report not found."}
          onRetry={loadWorkspace}
        />
      </div>
    );
  }

  const { report, article, claims = [], evidence = [], signOffEligibility } =
    summaryData;
  const counts = report.claimCounts || {};
  const openRequestsCount = (report.additionalEvidenceRequests || []).filter(
    (r) => !r.resolved
  ).length;
  const disagreementsCount = claims.filter(
    (c) => c.assessmentConflictWithHuman
  ).length;

  const canRetryReport =
    canRun &&
    RETRYABLE_JOB_STATES.has(report.jobStatus) &&
    (report.retryCount || 0) < (report.maxRetries ?? 2);

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard/verification"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Verification Workbench</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadWorkspace}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh State</span>
          </button>

          {canRetryReport && (
            <button
              type="button"
              disabled={retrying}
              onClick={() => {
                if (report.reviewStatus === "signed_off") {
                  setRetryConfirmOpen(true);
                } else {
                  executeRetry();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
            >
              {retrying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span>Retry Verification</span>
            </button>
          )}
        </div>
      </div>

      {/* Report Context Header */}
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-500">
                Report {getIdString(report)}
              </span>
              <TonePill
                label={`Article: ${article?.status || "Unknown"}`}
                tone="slate"
                showDot={false}
              />
              {signOffEligibility?.articleSnapshotStale && (
                <TonePill label="Snapshot Stale — Re-run Needed" tone="rose" />
              )}
            </div>
            <h1 className="mt-2 font-serif text-2xl font-semibold text-[#0B132B] sm:text-3xl">
              {article?.title || "Untitled Verification Report"}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Newspaper className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Newspaper:{" "}
                  <strong className="text-[#0B132B]">
                    {articleContext?.newspaper?.name || "Not linked"}
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Section:{" "}
                  <strong className="text-[#0B132B]">
                    {articleContext?.section || "Unassigned"}
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Reporter / Triggered:{" "}
                  <strong className="text-[#0B132B]">
                    {articleContext?.author?.fullName ||
                      resolveReviewerDisplayName(
                        report.triggeredBy,
                        activities,
                        "report.requested",
                        "Authorized Staff"
                      )}
                  </strong>
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 lg:max-w-sm lg:justify-end">
            <JobStatusBadge status={report.jobStatus} />
            <AiStatusBadge status={report.aiStatus} />
            <ReviewStatusBadge status={report.reviewStatus} />
            <RiskLevelBadge riskLevel={report.riskLevel} />
          </div>
        </div>

        {/* Key Telemetry Row */}
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <dt className="text-[11px] font-medium text-slate-400">
              AI Advisory Confidence
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#0B132B]">
              {report.aiConfidenceScore !== null &&
              report.aiConfidenceScore !== undefined
                ? `${report.aiConfidenceScore}% (Advisory)`
                : "N/A"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">
              Extracted Claims
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#0B132B]">
              {counts.total ?? claims.length}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">
              Verified / Contradicted
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#0B132B]">
              <span className="text-emerald-700">{counts.verified ?? 0}V</span>{" "}
              /{" "}
              <span className="text-rose-700">{counts.contradicted ?? 0}C</span>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">
              Last Verified At
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] text-slate-700">
              {formatDateTime(report.completedAt || report.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">
              Overall Verification
            </dt>
            <dd className="mt-0.5 font-semibold text-[#0B132B]">
              {report.overallStatus?.replace(/_/g, " ") || "pending review"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">
              Human Sign-off
            </dt>
            <dd className="mt-0.5 text-slate-700">
              {report.reviewStatus === "signed_off"
                ? formatDateTime(
                    report.humanReviewedAt ||
                      article?.verificationSummary?.humanSignOffAt
                  )
                : report.reviewStatus === "signoff_invalidated"
                  ? "Invalidated"
                  : "Not signed off"}
            </dd>
          </div>
        </dl>

        {/* Report Section Tabs */}
        <nav
          aria-label="Report workbench sections"
          className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4"
        >
          {REPORT_SECTIONS.map((tab) => {
            const Icon = tab.icon;
            const isActive = section === tab.id;
            const badgeCount =
              tab.id === "claims"
                ? claims.length
                : tab.id === "evidence"
                  ? evidence.length
                  : tab.id === "disagreements"
                    ? disagreementsCount
                    : tab.id === "requests"
                      ? openRequestsCount
                      : tab.id === "history"
                        ? activities.length
                        : null;

            return (
              <Link
                key={tab.id}
                to={`/dashboard/verification/reports/${reportId}${tab.path}`}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  isActive
                    ? "bg-[#0B132B] text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                {badgeCount !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-200/80 text-slate-700"
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      <VerificationAdvisoryNotice compact />

      <VerificationToast toast={toast} onDismiss={() => setToast(null)} />

      {/* Render Dedicated Workspace Section */}
      {section === "claims" && (
        <ClaimsReviewSection
          report={report}
          claims={claims}
          evidence={evidence}
          canReview={canReview}
          onMutated={loadWorkspace}
          onToast={setToast}
        />
      )}

      {section === "evidence" && (
        <EvidenceReviewSection
          report={report}
          evidence={evidence}
          canReview={canReview}
          onMutated={loadWorkspace}
          onToast={setToast}
        />
      )}

      {section === "disagreements" && (
        <DisagreementsSection
          report={report}
          claims={claims}
          evidence={evidence}
        />
      )}

      {section === "requests" && (
        <AdditionalEvidenceRequestsSection
          report={report}
          claims={claims}
          activities={activities}
          canReview={canReview}
          onMutated={loadWorkspace}
          onToast={setToast}
        />
      )}

      {section === "editorial-review" && (
        <EditorialReviewSignOffSection
          report={report}
          article={article}
          signOffEligibility={signOffEligibility}
          activities={activities}
          canReview={canReview}
          canSignOff={canSignOff}
          onMutated={loadWorkspace}
          onToast={setToast}
        />
      )}

      {section === "history" && (
        <SignOffHistoryTimelineSection
          report={report}
          activities={activities}
          onRefreshActivities={refreshActivitiesOnly}
        />
      )}

      {section === "overview" && (
        <div className="space-y-6">
          {/* Advisory Summary & Missing Information */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                AI Advisory Summary
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {report.advisorySummary ||
                  "No advisory narrative generated for this verification report."}
              </p>

              {(summaryData.missingInformation || []).length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-semibold text-amber-800 uppercase">
                    Missing Information Identified ({summaryData.missingInformation.length})
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                    {summaryData.missingInformation.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Sign-off Blockers Quick Summary */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                  Readiness &amp; Next Editorial Actions
                </h2>
                <Link
                  to={`/dashboard/verification/reports/${reportId}/editorial-review`}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Open Editorial Sign-off &rarr;
                </Link>
              </div>

              {signOffEligibility?.eligible ? (
                <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                  All human claim, evidence, and request gates are satisfied. Report
                  is eligible for editorial sign-off.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {(signOffEligibility?.blockers || []).map((b, i) => (
                    <li
                      key={`${b.code}-${i}`}
                      className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-amber-950"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span>{b.message}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/dashboard/verification/reports/${reportId}/claims`}
                  className="rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
                >
                  Review Claims ({claims.length})
                </Link>
                <Link
                  to={`/dashboard/verification/reports/${reportId}/evidence`}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Inspect Evidence ({evidence.length})
                </Link>
              </div>
            </section>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={retryConfirmOpen}
        title="Invalidate Active Sign-off & Retry Verification?"
        message="This report currently holds an active human sign-off. Retrying verification will immediately mark the previous sign-off invalid and require fresh human review."
        confirmLabel="Invalidate & Retry"
        tone="danger"
        loading={retrying}
        onConfirm={executeRetry}
        onCancel={() => setRetryConfirmOpen(false)}
      />
    </div>
  );
};

export default VerificationReportWorkspacePage;
