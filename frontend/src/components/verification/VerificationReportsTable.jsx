import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, FileSearch, Filter } from "lucide-react";
import {
  AiStatusBadge,
  JobStatusBadge,
  ReviewStatusBadge,
  RiskLevelBadge,
} from "./VerificationBadges.jsx";
import { formatDateTime, getIdString } from "../../utils/verificationHelpers.js";
import { VerificationEmptyState } from "./VerificationFeedbackUI.jsx";

const VerificationReportsTable = ({
  reports = [],
  pagination = { page: 1, limit: 20, total: 0, totalPages: 1 },
  filters = { status: "", riskLevel: "", reviewStatus: "" },
  onFilterChange,
  onPageChange,
  showFilters = true,
  title = "Verification Reports",
  subtitle = "Scoped verification runs and human editorial review status",
}) => {
  const displayedReports = filters.reviewStatus
    ? reports.filter((r) => (r.reviewStatus || "not_started") === filters.reviewStatus)
    : reports;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
        <span className="font-mono text-xs text-slate-500">
          {pagination.total} total report{pagination.total === 1 ? "" : "s"}
        </span>
      </div>

      {showFilters && onFilterChange && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters:</span>
          </div>

          <label className="sr-only" htmlFor="filter-job-status">
            Job Status
          </label>
          <select
            id="filter-job-status"
            value={filters.status}
            onChange={(e) => onFilterChange({ ...filters, status: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
          >
            <option value="">All Job States</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="completed">Completed</option>
            <option value="partial">Partial</option>
            <option value="unavailable">AI Unavailable</option>
            <option value="failed">Failed</option>
          </select>

          <label className="sr-only" htmlFor="filter-risk-level">
            Risk Level
          </label>
          <select
            id="filter-risk-level"
            value={filters.riskLevel}
            onChange={(e) =>
              onFilterChange({ ...filters, riskLevel: e.target.value })
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
          >
            <option value="">All Risk Levels</option>
            <option value="low">Low Risk</option>
            <option value="medium">Medium Risk</option>
            <option value="high">High Risk</option>
            <option value="critical">Critical Risk</option>
          </select>

          <label className="sr-only" htmlFor="filter-review-status">
            Human Review State (current page)
          </label>
          <select
            id="filter-review-status"
            value={filters.reviewStatus || ""}
            onChange={(e) =>
              onFilterChange({ ...filters, reviewStatus: e.target.value })
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
          >
            <option value="">All Human Review States (loaded page)</option>
            <option value="not_started">Not Started</option>
            <option value="in_review">In Review</option>
            <option value="additional_evidence_requested">
              Additional Evidence Requested
            </option>
            <option value="ready_for_signoff">Ready for Sign-off</option>
            <option value="signed_off">Signed Off</option>
            <option value="signoff_invalidated">Sign-off Invalidated</option>
          </select>

          {(filters.status || filters.riskLevel || filters.reviewStatus) && (
            <button
              type="button"
              onClick={() =>
                onFilterChange({ status: "", riskLevel: "", reviewStatus: "" })
              }
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {displayedReports.length === 0 ? (
        <div className="mt-4">
          <VerificationEmptyState
            icon={FileSearch}
            title="No verification reports match this view"
            description="Adjust your filters or run verification on an organization article to create a verifiable audit record."
          />
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Table */}
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-3 pr-4">Article</th>
                  <th className="py-3 pr-4">Job &amp; AI State</th>
                  <th className="py-3 pr-4">Human Review</th>
                  <th className="py-3 pr-4">Risk</th>
                  <th className="py-3 pr-4">Claims</th>
                  <th className="py-3 pr-4">Updated</th>
                  <th className="py-3 text-right">Workbench</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedReports.map((report) => {
                  const reportId = getIdString(report);
                  const counts = report.claimCounts || {};
                  return (
                    <tr key={reportId} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-[#0B132B]">
                          {report.article?.title || "Untitled Article"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {report.article?.section || "General"}
                          {report.triggeredBy?.fullName
                            ? ` · Triggered by ${report.triggeredBy.fullName}`
                            : ""}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex flex-wrap gap-1.5">
                          <JobStatusBadge status={report.jobStatus} />
                          <AiStatusBadge status={report.aiStatus} />
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <ReviewStatusBadge status={report.reviewStatus} />
                      </td>
                      <td className="py-3.5 pr-4">
                        <RiskLevelBadge riskLevel={report.riskLevel} />
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-[11px] text-slate-700">
                        <span>{counts.verified || 0}V</span>{" "}
                        <span className="text-slate-400">/</span>{" "}
                        <span className="text-rose-700">
                          {counts.contradicted || 0}C
                        </span>{" "}
                        <span className="text-slate-400">/</span>{" "}
                        <span>{counts.total || 0}T</span>
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-[11px] text-slate-500">
                        {formatDateTime(report.completedAt || report.createdAt)}
                      </td>
                      <td className="py-3.5 text-right">
                        <Link
                          to={`/dashboard/verification/reports/${reportId}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#132043]"
                        >
                          <span>Open</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="mt-4 space-y-3 md:hidden">
            {displayedReports.map((report) => {
              const reportId = getIdString(report);
              const counts = report.claimCounts || {};
              return (
                <article
                  key={reportId}
                  className="rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0B132B]">
                      {report.article?.title || "Untitled Article"}
                    </h3>
                    <RiskLevelBadge riskLevel={report.riskLevel} />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {report.article?.section || "General"} &bull;{" "}
                    {formatDateTime(report.completedAt || report.createdAt)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <JobStatusBadge status={report.jobStatus} />
                    <ReviewStatusBadge status={report.reviewStatus} />
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                    <span className="font-mono text-[11px] text-slate-600">
                      Claims: {counts.verified || 0}V / {counts.contradicted || 0}C /{" "}
                      {counts.total || 0}T
                    </span>
                    <Link
                      to={`/dashboard/verification/reports/${reportId}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {onPageChange && pagination.totalPages > 1 && (
        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default VerificationReportsTable;
