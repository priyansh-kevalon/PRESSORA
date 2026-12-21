import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Building2,
  ClipboardCheck,
  FileSearch,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import RunVerificationModal from "../components/verification/RunVerificationModal.jsx";
import VerificationOverviewSection from "../components/verification/VerificationOverviewSection.jsx";
import VerificationReportsTable from "../components/verification/VerificationReportsTable.jsx";
import {
  VerificationAdvisoryNotice,
  VerificationEmptyState,
  VerificationErrorState,
  VerificationToast,
  WorkbenchSkeleton,
} from "../components/verification/VerificationFeedbackUI.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  listReportActivities,
  listReportClaims,
  listVerificationReports,
} from "../services/verificationService.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";
import {
  buildOverviewMetrics,
  getIdString,
} from "../utils/verificationHelpers.js";

const OVERVIEW_INSPECT_LIMIT = 15;

const VerificationWorkbenchPage = ({ initialTab = "overview" }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const articleIdFilter = searchParams.get("articleId") || "";

  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const canRun = hasRolePermission(activeRole, PERMISSIONS.VERIFICATION_RUN);
  const canReview = hasRolePermission(activeRole, PERMISSIONS.VERIFICATION_REVIEW);
  const isJournalist = activeRole === "Journalist";

  const [reports, setReports] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [filters, setFilters] = useState({
    status: "",
    riskLevel: "",
    reviewStatus: "",
    articleId: articleIdFilter,
    page: 1,
  });

  const [sampledClaimsByReportId, setSampledClaimsByReportId] = useState(
    () => new Map()
  );
  const [recentActivities, setRecentActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [runModalOpen, setRunModalOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const latestLoadSeqRef = useRef(0);

  useEffect(() => {
    setReports([]);
    setPagination({ total: 0, page: 1, limit: 20, totalPages: 1 });
    setSampledClaimsByReportId(new Map());
    setRecentActivities([]);
    setFilters({
      status: "",
      riskLevel: "",
      reviewStatus: "",
      articleId: articleIdFilter,
      page: 1,
    });
    setError("");
    setToast(null);
  }, [orgId, articleIdFilter]);

  const loadData = useCallback(async () => {
    const requestSeq = ++latestLoadSeqRef.current;

    if (!orgId) {
      setReports([]);
      setSampledClaimsByReportId(new Map());
      setRecentActivities([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const isOverview = initialTab === "overview";
      const listRes = await listVerificationReports({
        status: isOverview ? "" : filters.status,
        riskLevel: isOverview ? "" : filters.riskLevel,
        articleId: filters.articleId,
        page: isOverview ? 1 : filters.page,
        limit: isOverview ? 50 : 15,
      });

      if (requestSeq !== latestLoadSeqRef.current) return;

      const fetchedReports = listRes?.data?.reports || [];
      const fetchedPagination = listRes?.data?.pagination || {
        total: fetchedReports.length,
        page: 1,
        limit: isOverview ? 50 : 15,
        totalPages: 1,
      };

      setReports(fetchedReports);
      setPagination(fetchedPagination);

      if (isOverview) {
        const toInspect = fetchedReports.slice(0, OVERVIEW_INSPECT_LIMIT);
        const [claimResults, activityResults] = await Promise.all([
          Promise.allSettled(
            toInspect.map((rep) => listReportClaims(getIdString(rep)))
          ),
          Promise.allSettled(
            toInspect
              .slice(0, 8)
              .map((rep) => listReportActivities(getIdString(rep), { limit: 15 }))
          ),
        ]);

        if (requestSeq !== latestLoadSeqRef.current) return;

        const claimsMap = new Map();
        toInspect.forEach((rep, idx) => {
          const outcome = claimResults[idx];
          if (outcome?.status === "fulfilled") {
            claimsMap.set(getIdString(rep), outcome.value?.data?.claims || []);
          }
        });
        setSampledClaimsByReportId(claimsMap);

        const mergedActivities = [];
        for (const outcome of activityResults) {
          if (outcome?.status === "fulfilled") {
            mergedActivities.push(...(outcome.value?.data?.activities || []));
          }
        }
        mergedActivities.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setRecentActivities(mergedActivities.slice(0, 20));
      } else {
        setSampledClaimsByReportId(new Map());
        setRecentActivities([]);
      }
    } catch (err) {
      if (requestSeq !== latestLoadSeqRef.current) return;
      setError(err?.message || "Failed to load verification workbench.");
    } finally {
      if (requestSeq === latestLoadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [orgId, initialTab, filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(
    () =>
      buildOverviewMetrics({
        reports,
        totalReportsFromPagination: pagination.total,
        sampledClaimsByReportId,
      }),
    [reports, pagination.total, sampledClaimsByReportId]
  );

  const latestReportId = reports[0] ? getIdString(reports[0]) : "";

  if (!orgId) {
    return (
      <VerificationEmptyState
        icon={Building2}
        title="No active newsroom organization selected"
        description="Select or create a newsroom organization in the top bar to access Human Verification reports and editorial workflows."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Workbench Header */}
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Human Verification Workbench</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-[#0B132B] normal-case">
                {activeRole} {!canReview ? "(Read-Only Reviews)" : ""}
              </span>
            </div>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
              {initialTab === "reports"
                ? "Verification Reports Directory"
                : "Editorial Fact-Checking & Verification Overview"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {activeRole === "VerificationOfficer"
                ? `Review only reports assigned to you in ${activeOrganization.name}. You can review claims and evidence but cannot sign off or publish articles.`
                : isJournalist
                ? `Inspect verification reports and evidence status for your own articles in ${activeOrganization.name}.`
                : `Verify extracted claims, inspect grounded evidence, resolve AI-human disagreements, and complete authoritative editorial sign-offs for ${activeOrganization.name}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            {canRun && (
              <button
                type="button"
                onClick={() => setRunModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#132043]"
              >
                <Play className="h-3.5 w-3.5 text-blue-400" />
                <span>Run Verification</span>
              </button>
            )}
          </div>
        </div>

        {/* Section Tabs */}
        <nav
          aria-label="Verification workspace sections"
          className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"
        >
          <Link
            to="/dashboard/verification"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              initialTab === "overview"
                ? "bg-[#0B132B] text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Verification Overview</span>
          </Link>

          <Link
            to="/dashboard/verification/reports"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              initialTab === "reports"
                ? "bg-[#0B132B] text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" />
            <span>Verification Reports</span>
          </Link>

          {latestReportId && (
            <>
              <span className="hidden text-slate-300 sm:inline">|</span>
              <Link
                to={`/dashboard/verification/reports/${latestReportId}/claims`}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Latest Claims Review
              </Link>
              <Link
                to={`/dashboard/verification/reports/${latestReportId}/evidence`}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Evidence Review
              </Link>
              <Link
                to={`/dashboard/verification/reports/${latestReportId}/disagreements`}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                AI vs Human Disagreements
              </Link>
              <Link
                to={`/dashboard/verification/reports/${latestReportId}/editorial-review`}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Editorial Sign-off
              </Link>
            </>
          )}
        </nav>
      </header>

      <VerificationAdvisoryNotice compact />

      <VerificationToast toast={toast} onDismiss={() => setToast(null)} />

      {loading ? (
        <WorkbenchSkeleton />
      ) : error ? (
        <VerificationErrorState message={error} onRetry={loadData} />
      ) : initialTab === "reports" ? (
        <VerificationReportsTable
          reports={reports}
          pagination={pagination}
          filters={filters}
          onFilterChange={(next) =>
            setFilters({ ...next, articleId: filters.articleId, page: 1 })
          }
          onPageChange={(nextPage) =>
            setFilters((prev) => ({ ...prev, page: nextPage }))
          }
        />
      ) : (
        <div className="space-y-6">
          <VerificationOverviewSection
            metrics={metrics}
            reports={reports}
            activities={recentActivities}
            isJournalist={isJournalist}
          />
          <VerificationReportsTable
            reports={reports.slice(0, 10)}
            pagination={{
              ...pagination,
              totalPages: 1,
            }}
            showFilters={false}
            title="Recent Verification Reports"
            subtitle="Open a verification dossier for claim-by-claim review, evidence verification, and editorial sign-off"
          />
        </div>
      )}

      <RunVerificationModal
        open={runModalOpen}
        onClose={() => setRunModalOpen(false)}
        organizationId={orgId}
        onCompleted={async (result, msg) => {
          setToast({
            type: "success",
            title: result?.queued
              ? "Verification job queued"
              : "Verification run completed",
            message: msg || "Verification dossier is ready for inspection.",
          });
          const newReportId = getIdString(result?.report);
          if (newReportId && !result?.queued) {
            navigate(`/dashboard/verification/reports/${newReportId}`);
          } else {
            await loadData();
          }
        }}
      />
    </div>
  );
};

export default VerificationWorkbenchPage;
