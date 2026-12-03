import { Link } from "react-router-dom";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck,
  GitCompare,
  HelpCircle,
  Scale,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  JobStatusBadge,
  ReviewStatusBadge,
  RiskLevelBadge,
} from "./VerificationBadges.jsx";
import {
  ACTIVITY_ACTION_LABELS,
  formatDateTime,
  getIdString,
} from "../../utils/verificationHelpers.js";

const REPORT_CHART_COLORS = {
  "Not Started": "#64748B",
  "In Review": "#1D4ED8",
  "Ev. Requested": "#D97706",
  "Ready Sign-off": "#4F46E5",
  "Signed Off": "#059669",
  Invalidated: "#E11D48",
};

const CLAIM_CHART_COLORS = {
  Verified: "#059669",
  Partial: "#1D4ED8",
  False: "#E11D48",
  Disputed: "#EA580C",
  "Unable Verify": "#64748B",
  Pending: "#D97706",
};

const VerificationOverviewSection = ({
  metrics,
  reports = [],
  activities = [],
  isJournalist = false,
}) => {
  const claimScopeNote = !metrics.claimBreakdownAvailable
    ? "Unavailable"
    : metrics.claimBreakdownComplete
      ? "All scoped reports"
      : `First ${metrics.inspectedReportsCount} of ${metrics.totalReports} reports`;

  const kpis = [
    {
      label: "Total Reports",
      value: metrics.totalReports,
      icon: FileCheck,
      accent: "bg-slate-100 text-[#0B132B]",
    },
    {
      label: "Completed Verifications",
      value: metrics.completedVerifications,
      icon: CheckCircle2,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Pending Human Reviews",
      value: metrics.pendingHumanReviews,
      icon: Clock,
      accent: "bg-amber-50 text-amber-800",
    },
    {
      label: "Verified Claims",
      value: metrics.claimBreakdownAvailable ? metrics.claimStats.verified : "—",
      sub: claimScopeNote,
      icon: ShieldCheck,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Partially Verified Claims",
      value: metrics.claimBreakdownAvailable
        ? metrics.claimStats.partially_verified
        : "—",
      sub: claimScopeNote,
      icon: Scale,
      accent: "bg-blue-50 text-blue-700",
    },
    {
      label: "False Claims",
      value: metrics.claimBreakdownAvailable ? metrics.claimStats.false : "—",
      sub: claimScopeNote,
      icon: XCircle,
      accent: "bg-rose-50 text-rose-700",
    },
    {
      label: "Disputed Claims",
      value: metrics.claimBreakdownAvailable ? metrics.claimStats.disputed : "—",
      sub: claimScopeNote,
      icon: AlertOctagon,
      accent: "bg-orange-50 text-orange-700",
    },
    {
      label: "Unable-to-Verify Claims",
      value: metrics.claimBreakdownAvailable
        ? metrics.claimStats.unable_to_verify
        : "—",
      sub: claimScopeNote,
      icon: HelpCircle,
      accent: "bg-slate-100 text-slate-700",
    },
    {
      label: "AI-Human Disagreements",
      value: metrics.claimBreakdownAvailable
        ? metrics.claimStats.disagreements
        : "—",
      sub: claimScopeNote,
      icon: GitCompare,
      accent: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Awaiting Sign-off",
      value: metrics.awaitingSignOff,
      icon: ClipboardCheck,
      accent: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Signed-off Reports",
      value: metrics.signedOffReports,
      icon: ShieldCheck,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Invalidated Sign-offs",
      value: metrics.invalidatedSignOffs,
      icon: ShieldAlert,
      accent: "bg-rose-50 text-rose-700",
    },
  ];

  const reviewChartData = [
    { name: "Not Started", count: metrics.reviewStatusCounts.not_started },
    { name: "In Review", count: metrics.reviewStatusCounts.in_review },
    {
      name: "Ev. Requested",
      count: metrics.reviewStatusCounts.additional_evidence_requested,
    },
    {
      name: "Ready Sign-off",
      count: metrics.reviewStatusCounts.ready_for_signoff,
    },
    { name: "Signed Off", count: metrics.reviewStatusCounts.signed_off },
    {
      name: "Invalidated",
      count: metrics.reviewStatusCounts.signoff_invalidated,
    },
  ];

  const claimChartData = metrics.claimBreakdownAvailable
    ? [
        { name: "Pending", count: metrics.claimStats.pending },
        { name: "Verified", count: metrics.claimStats.verified },
        { name: "Partial", count: metrics.claimStats.partially_verified },
        { name: "False", count: metrics.claimStats.false },
        { name: "Disputed", count: metrics.claimStats.disputed },
        { name: "Unable Verify", count: metrics.claimStats.unable_to_verify },
      ]
    : [];

  return (
    <div className="space-y-6">
      {(metrics.isPartialReportWindow || !metrics.claimBreakdownComplete) &&
        metrics.totalReports > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
            <span className="font-semibold text-[#0B132B]">Scope Note:</span>{" "}
            {isJournalist
              ? "Metrics reflect reports belonging to your authored articles."
              : "Total report count reflects the full organization."}
            {metrics.isPartialReportWindow &&
              ` Report status breakdown covers the loaded ${metrics.loadedReportsCount} most recent reports of ${metrics.totalReports}.`}
            {metrics.claimBreakdownAvailable &&
              !metrics.claimBreakdownComplete &&
              ` Claim-level breakdowns inspect the first ${metrics.inspectedReportsCount} reports (no bulk org-wide claim-summary endpoint exists).`}
          </div>
        )}

      {/* 12 Overview KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {kpis.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${card.accent}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2.5 font-serif text-3xl font-semibold text-[#0B132B]">
                {card.value}
              </p>
              {card.sub && (
                <p className="mt-1 text-[11px] text-slate-400">{card.sub}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Status Distribution Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
              Report Review Status Distribution
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Editorial review stages across loaded verification reports
            </p>
          </div>
          {reports.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center text-center">
              <BarChart3 className="h-8 w-8 text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-xs text-slate-500">
                No verification reports yet.
              </p>
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={reviewChartData}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#64748B" }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B132B",
                      border: "none",
                      borderRadius: "8px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Reports" radius={[6, 6, 0, 0]}>
                    {reviewChartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={REPORT_CHART_COLORS[entry.name] || "#1D4ED8"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
              Human Claim Decision Distribution
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {metrics.claimBreakdownAvailable
                ? `Authoritative human verdicts across ${metrics.inspectedReportsCount} report(s)`
                : "Claim distribution loads when verification reports exist"}
            </p>
          </div>
          {!metrics.claimBreakdownAvailable || metrics.claimStats.total === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center text-center">
              <BarChart3 className="h-8 w-8 text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-xs text-slate-500">
                No extracted claims inspected yet.
              </p>
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={claimChartData}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#64748B" }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B132B",
                      border: "none",
                      borderRadius: "8px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Claims" radius={[6, 6, 0, 0]}>
                    {claimChartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={CLAIM_CHART_COLORS[entry.name] || "#0B132B"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* High-Risk Alerts & Pending Review Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                High-Risk Alerts &amp; Invalidated Sign-offs
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Reports flagged high/critical risk, conflict alerts, or stale sign-off
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </div>

          {metrics.highRiskAlerts.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No active high-risk verification alerts.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {metrics.highRiskAlerts.slice(0, 6).map((report) => {
                const rid = getIdString(report);
                return (
                  <li
                    key={rid}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/dashboard/verification/reports/${rid}`}
                        className="block truncate text-xs font-semibold text-[#0B132B] hover:text-blue-700 hover:underline"
                      >
                        {report.article?.title || "Untitled Article"}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {(report.conflictAlerts || []).length} conflict alert(s) &bull;{" "}
                        {formatDateTime(report.completedAt || report.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <RiskLevelBadge riskLevel={report.riskLevel} />
                      <ReviewStatusBadge status={report.reviewStatus} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                Pending Human Review Queue
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Verification reports requiring claim review or sign-off action
              </p>
            </div>
            <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>

          {metrics.pendingReviewTasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              All loaded verification reports are signed off.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {metrics.pendingReviewTasks.slice(0, 6).map((report) => {
                const rid = getIdString(report);
                return (
                  <li
                    key={rid}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/dashboard/verification/reports/${rid}/claims`}
                        className="block truncate text-xs font-semibold text-[#0B132B] hover:text-blue-700 hover:underline"
                      >
                        {report.article?.title || "Untitled Article"}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Claims: {report.claimCounts?.total || 0} &bull;{" "}
                        {formatDateTime(report.updatedAt || report.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <JobStatusBadge status={report.jobStatus} />
                      <ReviewStatusBadge status={report.reviewStatus} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Verification Activity Timeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
              Recent Verification Activity Timeline
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Read-only immutable audit log across inspected verification reports
            </p>
          </div>
          <Activity className="h-4 w-4 text-blue-700" aria-hidden="true" />
        </div>

        {activities.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No verification audit activity recorded yet.
          </p>
        ) : (
          <ol className="mt-5 space-y-4 border-l border-slate-200 pl-4">
            {activities.slice(0, 15).map((item, idx) => (
              <li key={getIdString(item) || idx} className="relative">
                <span
                  className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-700"
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#0B132B]">
                    {ACTIVITY_ACTION_LABELS[item.action] || item.action}
                  </span>
                  <span className="text-xs font-medium text-[#0B132B]">
                    {item.summary}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {item.actor?.fullName || "System"} &bull;{" "}
                  {formatDateTime(item.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
};

export default VerificationOverviewSection;
