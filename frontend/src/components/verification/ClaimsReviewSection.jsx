import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  GitCompare,
  History,
  Info,
  Loader2,
  Lock,
  Quote,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  ClaimAiBadge,
  ClaimHumanBadge,
  TonePill,
} from "./VerificationBadges.jsx";
import { VerificationEmptyState } from "./VerificationFeedbackUI.jsx";
import {
  getReportClaimHistory,
  submitClaimReview,
  updateClaimReview,
} from "../../services/verificationService.js";
import {
  CLAIM_DECISIONS,
  EVALUABLE_JOB_STATUSES,
  buildDecisionPayload,
  extractConflictRefreshState,
  filterReportClaims,
  formatDateTime,
  getIdString,
  resolveFilteredClaimSelection,
  resolveReviewerDisplayName,
} from "../../utils/verificationHelpers.js";

const CLAIM_FILTERS = [
  { id: "all", label: "All Claims" },
  { id: "pending", label: "Pending" },
  { id: "verified", label: "Verified" },
  { id: "partially_verified", label: "Partially Verified" },
  { id: "false", label: "False" },
  { id: "disputed", label: "Disputed" },
  { id: "unable_to_verify", label: "Unable to Verify" },
  { id: "disagreements", label: "AI-Human Disagreements" },
];

const DECISION_BUTTON_TONES = {
  emerald: "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100",
  blue: "border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100",
  rose: "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100",
  amber: "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100",
  slate: "border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100",
};

const ClaimsReviewSection = ({
  report,
  claims = [],
  evidence = [],
  canReview = false,
  onMutated,
  onToast,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClaimParam = searchParams.get("claimId") || "";

  const [filterTab, setFilterTab] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedClaimId, setSelectedClaimId] = useState(initialClaimParam);

  const [selectedDecision, setSelectedDecision] = useState("");
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState("");
  const [conflictBanner, setConflictBanner] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [historyLoading, setHistoryLoading] = useState(false);
  const [liveHistory, setLiveHistory] = useState(null);

  const reportId = getIdString(report);
  const reportIsEvaluable = EVALUABLE_JOB_STATUSES.has(report?.jobStatus);

  const evidenceMap = useMemo(() => {
    const map = new Map();
    for (const ev of evidence) {
      map.set(getIdString(ev), ev);
    }
    return map;
  }, [evidence]);

  const filteredClaims = useMemo(() => {
    const humanStatus =
      filterTab !== "all" && filterTab !== "disagreements" ? filterTab : "";
    const disagreementsOnly = filterTab === "disagreements";
    return filterReportClaims(claims, {
      humanStatus,
      disagreementsOnly,
      search: searchTerm,
    });
  }, [claims, filterTab, searchTerm]);

  useEffect(() => {
    if (
      initialClaimParam &&
      claims.some((c) => getIdString(c) === initialClaimParam)
    ) {
      setSelectedClaimId(initialClaimParam);
    }
  }, [initialClaimParam, claims]);

  const activeClaim = useMemo(
    () =>
      resolveFilteredClaimSelection(
        filteredClaims,
        selectedClaimId,
        initialClaimParam
      ),
    [filteredClaims, selectedClaimId, initialClaimParam]
  );

  useEffect(() => {
    const activeId = getIdString(activeClaim);
    if (selectedClaimId && activeId !== selectedClaimId) {
      setSelectedClaimId(activeId);
      const next = new URLSearchParams(searchParams);
      if (activeId) {
        next.set("claimId", activeId);
      } else {
        next.delete("claimId");
      }
      setSearchParams(next, { replace: true });
    }
  }, [activeClaim, selectedClaimId, searchParams, setSearchParams]);

  useEffect(() => {
    if (!activeClaim) return;
    setSelectedDecision(
      activeClaim.humanStatus && activeClaim.humanStatus !== "pending"
        ? activeClaim.humanStatus
        : ""
    );
    setNotes(activeClaim.humanNotes || "");
    setReason("");
    setFormError("");
    setLiveHistory(null);
  }, [activeClaim]);

  const selectClaim = (claimId) => {
    setSelectedClaimId(claimId);
    setConflictBanner("");
    const next = new URLSearchParams(searchParams);
    next.set("claimId", claimId);
    setSearchParams(next, { replace: true });
  };

  const handleLoadFullHistory = async () => {
    if (!reportId || !activeClaim) return;
    setHistoryLoading(true);
    try {
      const res = await getReportClaimHistory(reportId, getIdString(activeClaim));
      setLiveHistory(res?.data?.decisionHistory || []);
    } catch (err) {
      onToast?.({
        type: "error",
        message: err?.message || "Unable to load full claim decision history.",
      });
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSubmitDecision = async (e) => {
    e.preventDefault();
    if (!activeClaim || !canReview || !reportIsEvaluable) return;

    const prepared = buildDecisionPayload({
      claim: activeClaim,
      decision: selectedDecision,
      notes,
      reason,
    });

    if (!prepared.valid) {
      setFormError(prepared.error);
      return;
    }

    setSubmitting(true);
    setFormError("");
    setConflictBanner("");

    try {
      const cid = getIdString(activeClaim);
      if (prepared.isUpdate) {
        await updateClaimReview(reportId, cid, prepared.payload);
      } else {
        await submitClaimReview(reportId, cid, prepared.payload);
      }
      onToast?.({
        type: "success",
        title: prepared.isUpdate
          ? "Claim decision updated"
          : "Human claim decision recorded",
        message: `Claim #${(activeClaim.claimIndex ?? 0) + 1} recorded as "${selectedDecision}".`,
      });
      await onMutated?.();
    } catch (err) {
      const state = extractConflictRefreshState(err, "claim");
      if (state.isConflict) {
        setConflictBanner(state.message);
        onToast?.({
          type: "conflict",
          title: "Concurrent Edit Conflict (409)",
          message: state.message,
        });
        await onMutated?.();
      } else {
        setFormError(state.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (claims.length === 0) {
    return (
      <VerificationEmptyState
        icon={Info}
        title="No factual claims extracted in this report"
        description={
          report?.aiStatus === "unavailable"
            ? "AI claim extraction was unavailable for this run. Retry when AI providers are available or review report status."
            : "This verification report contains zero extracted claims."
        }
      />
    );
  }

  const activeHistory = liveHistory || activeClaim?.humanDecisionHistory || [];
  const isExistingDecision = Boolean(
    activeClaim?.humanStatus && activeClaim.humanStatus !== "pending"
  );
  const linkedEvidenceIds = new Set([
    ...(activeClaim?.evidenceRefs || []).map(String),
    ...(activeClaim?.supportingEvidenceRefs || []).map(String),
    ...(activeClaim?.contradictingEvidenceRefs || []).map(String),
  ]);
  const linkedEvidence = Array.from(linkedEvidenceIds)
    .map((id) => evidenceMap.get(id))
    .filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Filter Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {CLAIM_FILTERS.map((tab) => {
              const count =
                tab.id === "all"
                  ? claims.length
                  : tab.id === "disagreements"
                    ? claims.filter((c) => c.assessmentConflictWithHuman).length
                    : claims.filter((c) => c.humanStatus === tab.id).length;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    filterTab === tab.id
                      ? "bg-[#0B132B] text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search claim or sentence..."
              aria-label="Filter claims"
              className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {conflictBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                Another reviewer updated this claim (HTTP 409 Conflict)
              </p>
              <p className="mt-0.5 leading-relaxed">
                {conflictBanner} The claim details and review version have been
                refreshed so you never silently overwrite another editor&apos;s
                decision.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onMutated?.()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Reload</span>
          </button>
        </div>
      )}

      {/* Split Master-Detail Claim Workbench */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Claim List */}
        <div className="space-y-2.5 lg:col-span-5">
          {filteredClaims.length === 0 ? (
            <VerificationEmptyState
              title="No claims match this filter"
              description="Clear the search or select another human review status filter."
            />
          ) : (
            filteredClaims.map((claim) => {
              const cid = getIdString(claim);
              const isSelected = getIdString(activeClaim) === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => selectClaim(cid)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? "border-blue-600 bg-blue-50/40 ring-1 ring-blue-600"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-500">
                      Claim #{(claim.claimIndex ?? 0) + 1} &bull;{" "}
                      {claim.claimCategory || "other"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {claim.assessmentConflictWithHuman && (
                        <TonePill label="AI Disagreement" tone="indigo" showDot={false} />
                      )}
                      <ClaimHumanBadge status={claim.humanStatus} />
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs font-semibold leading-relaxed text-[#0B132B]">
                    {claim.claimText}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>Importance: {claim.importance || "medium"}</span>
                    <span>
                      Support: {(claim.supportingEvidenceRefs || []).length}
                    </span>
                    <span>
                      Contradict: {(claim.contradictingEvidenceRefs || []).length}
                    </span>
                    <span className="font-mono">v{claim.reviewVersion ?? 0}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Claim Detail & Human Review Workbench */}
        {activeClaim && (
          <div className="space-y-5 lg:col-span-7">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      Claim #{(activeClaim.claimIndex ?? 0) + 1}
                    </span>
                    <TonePill
                      label={`Category: ${activeClaim.claimCategory || "other"}`}
                      tone="slate"
                      showDot={false}
                    />
                    <TonePill
                      label={`Importance: ${activeClaim.importance || "medium"}`}
                      tone={
                        activeClaim.importance === "high" ? "orange" : "slate"
                      }
                      showDot={false}
                    />
                  </div>
                  <h3 className="mt-2 font-serif text-xl font-semibold leading-snug text-[#0B132B]">
                    {activeClaim.claimText}
                  </h3>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <ClaimHumanBadge status={activeClaim.humanStatus} />
                  <span className="font-mono text-[10px] text-slate-400">
                    expectedVersion: {activeClaim.reviewVersion ?? 0}
                  </span>
                </div>
              </div>

              {/* Original Source Sentence */}
              {activeClaim.sourceSentence && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Original Article Sentence</span>
                  </p>
                  <p className="mt-1.5 text-xs italic leading-relaxed text-slate-700">
                    &ldquo;{activeClaim.sourceSentence}&rdquo;
                  </p>
                </div>
              )}

              {/* Advisory AI Assessment (clearly labeled non-authoritative) */}
              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold tracking-wider text-blue-900 uppercase">
                    AI Advisory Assessment (Non-Authoritative)
                  </span>
                  <div className="flex items-center gap-2">
                    <ClaimAiBadge status={activeClaim.aiStatus} />
                    <span className="font-mono text-xs font-semibold text-[#0B132B]">
                      {activeClaim.aiConfidence !== null &&
                      activeClaim.aiConfidence !== undefined
                        ? `${activeClaim.aiConfidence}% confidence`
                        : "Confidence: N/A"}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {activeClaim.aiRationale ||
                    "No AI rationale recorded (AI evaluation unavailable or pending)."}
                </p>

                {(activeClaim.missingInformation || []).length > 0 && (
                  <div className="mt-3 border-t border-blue-200/70 pt-2.5">
                    <p className="text-[11px] font-semibold text-blue-950">
                      Missing Information Noted:
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
                      {activeClaim.missingInformation.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeClaim.assessmentConflictWithHuman && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-950">
                    <GitCompare className="h-4 w-4 shrink-0 text-indigo-700" />
                    <span>
                      Human decision differs from AI advisory assessment. The human
                      editorial verdict remains authoritative.
                    </span>
                  </div>
                )}
              </div>

              {/* Linked Evidence Counts & Preview */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                  <p className="text-[11px] font-semibold text-emerald-800">
                    Supporting Evidence
                  </p>
                  <p className="mt-1 font-serif text-2xl font-semibold text-emerald-950">
                    {(activeClaim.supportingEvidenceRefs || []).length}
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3">
                  <p className="text-[11px] font-semibold text-rose-800">
                    Contradicting Evidence
                  </p>
                  <p className="mt-1 font-serif text-2xl font-semibold text-rose-950">
                    {(activeClaim.contradictingEvidenceRefs || []).length}
                  </p>
                </div>
              </div>

              {linkedEvidence.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    Linked Grounded Evidence ({linkedEvidence.length})
                  </p>
                  <ul className="space-y-1.5">
                    {linkedEvidence.map((ev) => (
                      <li
                        key={getIdString(ev)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-[#0B132B]">
                            {ev.title}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {ev.stance} &bull; {ev.humanReviewStatus}
                          </span>
                        </div>
                        {ev.domain && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Source: {ev.domain}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Authoritative Human Decision Workbench Controls */}
              <div className="mt-6 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif text-base font-semibold text-[#0B132B]">
                    Authoritative Human Verification Decision
                  </h4>
                  {activeClaim.verifiedBy?.fullName && (
                    <span className="text-[11px] text-slate-500">
                      Last reviewed by {activeClaim.verifiedBy.fullName}{" "}
                      {activeClaim.verifiedAt
                        ? `on ${formatDateTime(activeClaim.verifiedAt)}`
                        : ""}
                    </span>
                  )}
                </div>

                {!canReview ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                    <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                    <span>
                      Read-only mode: only authorized Editors or Admins can submit
                      or revise human verification verdicts.
                    </span>
                  </div>
                ) : !reportIsEvaluable ? (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    Claims cannot be reviewed while report job status is{" "}
                    <span className="font-semibold">{report?.jobStatus}</span>.
                  </div>
                ) : (
                  <form onSubmit={handleSubmitDecision} className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {CLAIM_DECISIONS.map((opt) => {
                        const isPicked = selectedDecision === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              setSelectedDecision(opt.value);
                              if (formError) setFormError("");
                            }}
                            className={`rounded-xl border px-3 py-2.5 text-left transition ${
                              isPicked
                                ? `${DECISION_BUTTON_TONES[opt.tone]} ring-2 ring-[#0B132B]`
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold">
                                {opt.label}
                              </span>
                              {isPicked && (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              )}
                            </div>
                            <p className="mt-1 text-[10px] leading-snug opacity-80">
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {isExistingDecision && (
                      <div>
                        <label
                          htmlFor="claim-update-reason"
                          className="block text-xs font-semibold text-[#0B132B]"
                        >
                          Explicit Reason for Updating Decision{" "}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="claim-update-reason"
                          type="text"
                          maxLength={1000}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder="Explain why the prior verdict is being updated (min 3 characters)..."
                          className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="claim-review-notes"
                        className="block text-xs font-semibold text-[#0B132B]"
                      >
                        Reviewer Notes{" "}
                        <span className="font-normal text-slate-500">
                          (optional, max 1000 chars)
                        </span>
                      </label>
                      <textarea
                        id="claim-review-notes"
                        rows={2}
                        maxLength={1000}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Cite verified primary records, desk confirmations, or scope clarifications..."
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
                      />
                    </div>

                    {formError && (
                      <p className="text-xs font-medium text-rose-700" role="alert">
                        {formError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500">
                        Optimistic concurrency version: v
                        {activeClaim.reviewVersion ?? 0}
                      </span>
                      <button
                        type="submit"
                        disabled={submitting || !selectedDecision}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
                      >
                        {submitting && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>
                          {isExistingDecision
                            ? "Update Human Decision"
                            : "Submit Human Decision"}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Previous Decision History */}
              <div className="mt-6 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 font-serif text-base font-semibold text-[#0B132B]">
                    <History className="h-4 w-4 text-slate-500" />
                    <span>Decision History ({activeHistory.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={handleLoadFullHistory}
                    disabled={historyLoading}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${historyLoading ? "animate-spin" : ""}`}
                    />
                    <span>Refresh History</span>
                  </button>
                </div>

                {activeHistory.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No prior human decisions recorded on this claim yet.
                  </p>
                ) : (
                  <ol className="mt-3 space-y-2.5">
                    {activeHistory
                      .slice()
                      .reverse()
                      .map((entry, idx) => (
                        <li
                          key={`${entry.reviewVersion || idx}-${entry.reviewedAt}`}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <ClaimHumanBadge status={entry.decision} />
                              <span className="text-[11px] text-slate-500">
                                from &ldquo;{entry.previousDecision || "pending"}
                                &rdquo;
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-slate-500">
                              v{entry.reviewVersion || idx + 1} &bull;{" "}
                              {formatDateTime(entry.reviewedAt)}
                            </span>
                          </div>
                          {entry.reason && (
                            <p className="mt-1.5 font-medium text-[#0B132B]">
                              Reason: {entry.reason}
                            </p>
                          )}
                          {entry.notes && (
                            <p className="mt-1 text-slate-600">{entry.notes}</p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-500">
                            Reviewer: {resolveReviewerDisplayName(entry.reviewedBy)}
                          </p>
                        </li>
                      ))}
                  </ol>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default ClaimsReviewSection;
