import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ExternalLink,
  HelpCircle,
  Info,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  EvidenceReviewBadge,
  EvidenceStanceBadge,
  TonePill,
} from "./VerificationBadges.jsx";
import { VerificationEmptyState } from "./VerificationFeedbackUI.jsx";
import { reviewReportEvidence } from "../../services/verificationService.js";
import {
  EVALUABLE_JOB_STATUSES,
  buildEvidenceReviewPayload,
  extractConflictRefreshState,
  formatDateTime,
  getIdString,
  groupEvidenceByStance,
  isSafeHttpUrl,
} from "../../utils/verificationHelpers.js";

const STANCE_TABS = [
  { id: "supporting", label: "Supporting" },
  { id: "contradicting", label: "Contradicting" },
  { id: "neutral_context", label: "Neutral Context" },
];

const EvidenceReviewSection = ({
  report,
  evidence = [],
  canReview = false,
  onMutated,
  onToast,
}) => {
  const [stanceTab, setStanceTab] = useState("supporting");
  const [statusFilter, setStatusFilter] = useState("");
  const [rejectingId, setRejectingId] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [busyId, setBusyId] = useState("");
  const [inlineError, setInlineError] = useState("");

  const reportId = getIdString(report);
  const reportIsEvaluable = EVALUABLE_JOB_STATUSES.has(report?.jobStatus);

  const grouped = useMemo(() => groupEvidenceByStance(evidence), [evidence]);
  const currentList = useMemo(() => {
    const base = grouped[stanceTab] || [];
    return statusFilter
      ? base.filter((ev) => ev.humanReviewStatus === statusFilter)
      : base;
  }, [grouped, stanceTab, statusFilter]);

  const handleReviewAction = async (ev, status, explicitReason = "") => {
    const evId = getIdString(ev);
    const prepared = buildEvidenceReviewPayload({
      evidence: ev,
      status,
      reason: explicitReason,
    });

    if (!prepared.valid) {
      setInlineError(prepared.error);
      return;
    }

    setBusyId(evId);
    setInlineError("");

    try {
      await reviewReportEvidence(reportId, evId, prepared.payload);
      setRejectingId("");
      setRejectReason("");
      onToast?.({
        type: "success",
        title: "Evidence review updated",
        message: `Marked evidence "${ev.title}" as "${status}". Note: claim verdicts must still be reviewed separately.`,
      });
      await onMutated?.();
    } catch (err) {
      const state = extractConflictRefreshState(err, "evidence item");
      if (state.isConflict) {
        onToast?.({
          type: "conflict",
          title: "Evidence Review Conflict (409)",
          message: state.message,
        });
        await onMutated?.();
      } else {
        setInlineError(state.message);
      }
    } finally {
      setBusyId("");
    }
  };

  if (evidence.length === 0) {
    return (
      <VerificationEmptyState
        icon={Info}
        title="No grounded evidence items attached"
        description="No internal newsroom articles, official notes, or fetched external URLs were grounded for this verification run."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <p className="leading-relaxed">
          <span className="font-semibold">Evidence Integrity Rule:</span>{" "}
          Accepting an evidence item validates its source provenance and relevance
          to this desk dossier.{" "}
          <span className="font-semibold">
            Accepted evidence is not conclusive proof and never automatically marks
            any claim verified.
          </span>{" "}
          Rejected evidence remains archived in the audit record.
        </p>
      </div>

      {/* Stance Separation Tabs + Filter */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          {STANCE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStanceTab(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                stanceTab === tab.id
                  ? "bg-[#0B132B] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tab.label} ({(grouped[tab.id] || []).length})
            </button>
          ))}
        </div>

        <select
          aria-label="Filter evidence by human review status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
        >
          <option value="">All Review States</option>
          <option value="pending">Pending Review</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="needs_more_review">Needs More Review</option>
        </select>
      </div>

      {inlineError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {inlineError}
        </div>
      )}

      {currentList.length === 0 ? (
        <VerificationEmptyState
          title={`No ${stanceTab.replace("_", " ")} evidence matches this filter`}
          description="Switch stance tabs or clear the evidence review filter."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {currentList.map((ev) => {
            const evId = getIdString(ev);
            const isRejectOpen = rejectingId === evId;
            const isBusy = busyId === evId;
            const safeUrl = isSafeHttpUrl(ev.url);

            return (
              <article
                key={evId}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <EvidenceStanceBadge stance={ev.stance} />
                      <EvidenceReviewBadge status={ev.humanReviewStatus} />
                      <TonePill
                        label={ev.evidenceType?.replace(/_/g, " ") || "evidence"}
                        tone="slate"
                        showDot={false}
                      />
                      {ev.isGrounded && (
                        <TonePill
                          label="Grounded Provenance"
                          tone="blue"
                          showDot={false}
                        />
                      )}
                    </div>
                    <h3 className="mt-2 font-serif text-lg font-semibold text-[#0B132B]">
                      {ev.title}
                    </h3>
                  </div>

                  <span className="font-mono text-[11px] text-slate-400">
                    v{ev.humanReviewVersion ?? 0}
                  </span>
                </div>

                {ev.excerpt && (
                  <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-700">
                    {ev.excerpt}
                  </p>
                )}

                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-[11px] font-medium text-slate-400">
                      Source Domain
                    </dt>
                    <dd className="mt-0.5 font-medium text-[#0B132B]">
                      {ev.domain || "Internal / Official Note"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-400">
                      Collection Timestamp
                    </dt>
                    <dd className="mt-0.5 font-mono text-[11px] text-slate-700">
                      {formatDateTime(ev.fetchedAt || ev.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-400">
                      Grounding &amp; Source Tier
                    </dt>
                    <dd className="mt-0.5 text-slate-700">
                      Tier: {ev.credibilitySnapshot?.tier || "pending"}
                      {ev.httpStatus ? ` · HTTP ${ev.httpStatus}` : ""}
                      {ev.similarityScore !== null &&
                      ev.similarityScore !== undefined
                        ? ` · ${ev.similarityScore}% match`
                        : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-400">
                      Source URL
                    </dt>
                    <dd className="mt-0.5 truncate">
                      {safeUrl ? (
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                        >
                          <span className="truncate">{ev.url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-slate-400">No external URL</span>
                      )}
                    </dd>
                  </div>
                </dl>

                {ev.humanReviewedBy && (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                    <span className="font-semibold text-[#0B132B]">
                      Human Evidence Review:
                    </span>{" "}
                    {ev.humanReviewStatus} by {ev.humanReviewedBy.fullName || "Editor"}{" "}
                    ({formatDateTime(ev.humanReviewedAt)})
                    {ev.humanReviewReason ? ` — "${ev.humanReviewReason}"` : ""}
                  </div>
                )}

                {canReview && reportIsEvaluable && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReviewAction(ev, "accepted")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>Accept</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingId(isRejectOpen ? "" : evId);
                          setRejectReason("");
                          setInlineError("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-900 transition hover:bg-rose-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleReviewAction(ev, "needs_more_review")
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-900 transition hover:bg-orange-100 disabled:opacity-50"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>Needs More Review</span>
                      </button>
                    </div>

                    {isRejectOpen && (
                      <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                        <label
                          htmlFor={`reject-reason-${evId}`}
                          className="block text-xs font-semibold text-rose-950"
                        >
                          Rejection Reason (required, min 3 characters)
                        </label>
                        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                          <input
                            id={`reject-reason-${evId}`}
                            type="text"
                            maxLength={1000}
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="e.g. Outdated dataset, non-authoritative mirror, or entity mismatch..."
                            className="flex-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs text-[#0B132B] focus:border-rose-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleReviewAction(ev, "rejected", rejectReason)
                            }
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Confirm Reject</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default EvidenceReviewSection;
