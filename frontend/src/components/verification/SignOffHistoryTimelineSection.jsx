import { useMemo, useState } from "react";
import {
  Activity,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { TonePill } from "./VerificationBadges.jsx";
import { VerificationEmptyState } from "./VerificationFeedbackUI.jsx";
import {
  ACTIVITY_ACTION_LABELS,
  formatDateTime,
  getIdString,
  resolveReviewerDisplayName,
} from "../../utils/verificationHelpers.js";

const AUDIT_ACTION_FILTERS = [
  { id: "", label: "All Audit Events" },
  { id: "claim.reviewed", label: "Claim Reviewed" },
  { id: "claim.review_updated", label: "Claim Updated" },
  { id: "evidence.accepted", label: "Evidence Accepted" },
  { id: "evidence.rejected", label: "Evidence Rejected" },
  { id: "evidence.review_requested", label: "Evidence Needs Review" },
  { id: "report.additional_evidence_requested", label: "Evidence Requested" },
  { id: "report.additional_evidence_resolved", label: "Request Resolved" },
  { id: "report.ready_for_signoff", label: "Ready for Sign-off" },
  { id: "report.signed_off", label: "Signed Off" },
  { id: "report.signoff_invalidated", label: "Sign-off Invalidated" },
];

const SignOffHistoryTimelineSection = ({
  report,
  activities = [],
  onRefreshActivities,
}) => {
  const [actionFilter, setActionFilter] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const signOffHistory = report?.signOffHistory || [];

  const filteredActivities = useMemo(() => {
    if (!actionFilter) return activities;
    return activities.filter((item) => item.action === actionFilter);
  }, [activities, actionFilter]);

  const handleRefresh = async () => {
    if (!onRefreshActivities) return;
    setRefreshing(true);
    try {
      await onRefreshActivities();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <Lock className="h-4 w-4 shrink-0 text-slate-500" />
        <span>
          Immutable Read-Only Audit Record: Verification sign-off history and
          activity events are append-only and cannot be edited or deleted.
        </span>
      </div>

      {/* Sign-off History Panel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
          <History className="h-4 w-4 text-emerald-700" />
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
              Sign-off History ({signOffHistory.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Chronological record of editorial sign-offs and any subsequent
              invalidations
            </p>
          </div>
        </div>

        {signOffHistory.length === 0 ? (
          <div className="mt-4">
            <VerificationEmptyState
              icon={ShieldCheck}
              title="No sign-offs recorded yet"
              description="Completed final human verification sign-offs and invalidation records will appear here permanently."
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {signOffHistory
              .slice()
              .reverse()
              .map((entry, idx) => {
                const isInvalidated = Boolean(entry.invalidatedAt);
                return (
                  <article
                    key={`${entry.snapshotHash}-${idx}`}
                    className={`rounded-xl border p-4 text-xs ${
                      isInvalidated
                        ? "border-rose-200 bg-rose-50/40"
                        : "border-emerald-200 bg-emerald-50/40"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {isInvalidated ? (
                          <TonePill label="Sign-off Invalidated" tone="rose" />
                        ) : (
                          <TonePill label="Active Sign-off" tone="emerald" />
                        )}
                        <span className="font-mono text-[11px] text-slate-600">
                          {formatDateTime(entry.signedOffAt)}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">
                        Snapshot: {entry.snapshotHash?.slice(0, 22)}...
                      </span>
                    </div>

                    {entry.notes && (
                      <p className="mt-2 font-medium text-[#0B132B]">
                        Sign-off Note: {entry.notes}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600">
                      <span>
                        Signed off by:{" "}
                        <strong>
                          {resolveReviewerDisplayName(
                            entry.signedOffBy,
                            activities,
                            "report.signed_off"
                          )}
                        </strong>
                      </span>
                      <span>
                        Limitations acknowledged:{" "}
                        <strong>
                          {entry.acknowledgedLimitations ? "Yes" : "No"}
                        </strong>
                      </span>
                      <span>
                        Unresolved risks acknowledged:{" "}
                        <strong>
                          {entry.acknowledgedUnverifiedClaims ? "Yes" : "No"}
                        </strong>
                      </span>
                    </div>

                    {isInvalidated && (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-rose-900">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        <div>
                          <p className="font-semibold">
                            Invalidated by{" "}
                            {resolveReviewerDisplayName(
                              entry.invalidatedBy,
                              activities,
                              "report.signoff_invalidated"
                            )}{" "}
                            on {formatDateTime(entry.invalidatedAt)}
                          </p>
                          <p className="mt-0.5 text-slate-700">
                            {entry.invalidationReason ||
                              "Underlying verification or article state changed."}
                          </p>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        )}
      </section>

      {/* Immutable Audit Activity Timeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-700" />
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Audit Activity Timeline ({filteredActivities.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Complete append-only event stream for this verification report
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter audit events by action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
            >
              {AUDIT_ACTION_FILTERS.map((opt) => (
                <option key={opt.id || "all"} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            {onRefreshActivities && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No audit events match this filter.
          </p>
        ) : (
          <ol className="mt-5 space-y-4 border-l border-slate-200 pl-4">
            {filteredActivities.map((item, idx) => (
              <li key={getIdString(item) || idx} className="relative">
                <span
                  className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-[#0B132B]"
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
                  {item.actor?.fullName || "System"}{" "}
                  {item.actor?.role ? `(${item.actor.role})` : ""} &bull;{" "}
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

export default SignOffHistoryTimelineSection;
