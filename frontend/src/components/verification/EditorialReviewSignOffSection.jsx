import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  MessageSquarePlus,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { ReviewStatusBadge, TonePill } from "./VerificationBadges.jsx";
import {
  addReportEditorialNote,
  markReportReadyForSignOff,
  signOffVerificationReport,
} from "../../services/verificationService.js";
import {
  extractConflictRefreshState,
  formatDateTime,
  getIdString,
  resolveReviewerDisplayName,
} from "../../utils/verificationHelpers.js";

export const SignOffConfirmDialog = ({
  open,
  report,
  article,
  eligibility,
  loading,
  error,
  onConfirm,
  onCancel,
}) => {
  const [ackLimitations, setAckLimitations] = useState(false);
  const [ackUnresolvedRisks, setAckUnresolvedRisks] = useState(false);
  const [notes, setNotes] = useState("");
  const [validationError, setValidationError] = useState("");
  const submitLockRef = useRef(false);

  useEffect(() => {
    setAckLimitations(false);
    setAckUnresolvedRisks(false);
    setNotes("");
    setValidationError("");
    submitLockRef.current = false;
  }, [open]);

  if (!open) return null;

  const requiresUnresolved = Boolean(
    eligibility?.requiresUnresolvedRisksAcknowledgement
  );
  const stats = eligibility?.stats || {};

  const resetAndCancel = () => {
    if (loading) return;
    if (submitLockRef.current) return;
    setAckLimitations(false);
    setAckUnresolvedRisks(false);
    setNotes("");
    setValidationError("");
    onCancel?.();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    if (submitLockRef.current) return;
    if (!ackLimitations) {
      setValidationError(
        "You must acknowledge advisory verification limitations before final sign-off."
      );
      return;
    }
    if (requiresUnresolved && !ackUnresolvedRisks) {
      setValidationError(
        "You must explicitly acknowledge remaining unresolved claims, AI unavailability, or conflict alerts."
      );
      return;
    }
    setValidationError("");
    submitLockRef.current = true;
    Promise.resolve(
      onConfirm({
        notes: notes.trim(),
        acknowledgeLimitations: true,
        acknowledgeUnresolvedRisks: requiresUnresolved ? ackUnresolvedRisks : false,
      })
    ).finally(() => {
      submitLockRef.current = false;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signoff-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="signoff-modal-title"
                className="font-serif text-xl font-semibold text-[#0B132B]"
              >
                Confirm Final Editorial Sign-off
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Report <span className="font-mono">{getIdString(report)}</span>{" "}
                &bull; Version <span className="font-mono">v{report?.reviewVersion ?? 0}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={resetAndCancel}
            aria-label="Close sign-off dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <p className="font-semibold text-[#0B132B]">
              Target Article: {article?.title || "Untitled Article"}
            </p>
            <p className="mt-1 text-slate-600">
              Current Article Editorial Status:{" "}
              <span className="font-semibold">{article?.status || "Unknown"}</span>{" "}
              (Signing off records editorial dossier completion only and{" "}
              <span className="font-semibold">does not</span> auto-approve or
              publish this article.)
            </p>
          </div>

          {requiresUnresolved && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <p className="font-semibold">
                Remaining Unresolved Verification Risks Detected:
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                {stats.unresolvedOutcomeClaimsCount > 0 && (
                  <li>
                    {stats.unresolvedOutcomeClaimsCount} claim(s) marked False,
                    Disputed, or Unable to Verify
                  </li>
                )}
                {stats.disagreementsCount > 0 && (
                  <li>
                    {stats.disagreementsCount} AI vs. Human disagreement(s) recorded
                  </li>
                )}
                {report?.aiStatus === "unavailable" && (
                  <li>
                    AI advisory verification was unavailable for this report
                  </li>
                )}
                {(report?.conflictAlerts?.length || 0) > 0 && (
                  <li>
                    {report.conflictAlerts.length} detected conflict alert(s)
                  </li>
                )}
              </ul>
            </div>
          )}

          <div className="space-y-3">
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs">
              <input
                type="checkbox"
                checked={ackLimitations}
                onChange={(e) => {
                  setAckLimitations(e.target.checked);
                  if (validationError) setValidationError("");
                }}
                className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span className="leading-relaxed text-slate-700">
                <strong>Required Limitation Acknowledgement:</strong> I
                acknowledge that AI outputs and source credibility signals are
                advisory aids with known limitations, and final editorial sign-off
                rests on reviewed evidence and human judgment.
              </span>
            </label>

            {requiresUnresolved && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/40 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={ackUnresolvedRisks}
                  onChange={(e) => {
                    setAckUnresolvedRisks(e.target.checked);
                    if (validationError) setValidationError("");
                  }}
                  className="mt-0.5 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                />
                <span className="leading-relaxed text-amber-950">
                  <strong>Required Unresolved-Risk Acknowledgement:</strong> I
                  explicitly acknowledge remaining disputed, false, or unverified
                  claims, AI unavailability, or conflict alerts recorded on this
                  report.
                </span>
              </label>
            )}
          </div>

          <div>
            <label
              htmlFor="final-signoff-notes"
              className="block text-xs font-semibold text-[#0B132B]"
            >
              Final Editorial Sign-off Notes (optional, max 1500 chars)
            </label>
            <textarea
              id="final-signoff-notes"
              rows={3}
              maxLength={1500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summary of desk clearance, corrections applied, or conditions..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          {(validationError || error) && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {validationError || error}
            </div>
          )}

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={loading}
              onClick={resetAndCancel}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Complete Authoritative Sign-off</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const EditorialReviewSignOffSection = ({
  report,
  article,
  signOffEligibility,
  activities = [],
  canReview = false,
  canSignOff = false,
  onMutated,
  onToast,
}) => {
  const [noteText, setNoteText] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [markingReady, setMarkingReady] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOff, setSigningOff] = useState(false);
  const [actionError, setActionError] = useState("");
  const [modalError, setModalError] = useState("");
  const signingOffRef = useRef(false);

  const reportId = getIdString(report);
  const eligibility = signOffEligibility || {
    eligible: false,
    articleSnapshotStale: false,
    alreadySignedOff: report?.reviewStatus === "signed_off",
    blockers: [],
    requiresUnresolvedRisksAcknowledgement: false,
    stats: {},
  };

  const blockers = eligibility.blockers || [];
  const blockerCodes = new Set(blockers.map((b) => b.code));
  const stats = eligibility.stats || {};

  const checklistItems = [
    {
      label: "All extracted claims reviewed by human editor",
      passed: !blockerCodes.has("PENDING_CLAIMS"),
      detail: `${stats.pendingClaimsCount ?? 0} pending`,
    },
    {
      label: "No evidence flagged 'needs more review'",
      passed: !blockerCodes.has("EVIDENCE_NEEDS_REVIEW"),
      detail: `${stats.needsMoreReviewEvidenceCount ?? 0} flagged`,
    },
    {
      label: "High-severity conflict alert evidence reviewed",
      passed: !blockerCodes.has("UNREVIEWED_HIGH_CONFLICT_EVIDENCE"),
      detail: `${stats.highSeverityConflictsCount ?? 0} high conflict(s)`,
    },
    {
      label: "All additional evidence requests resolved",
      passed: !blockerCodes.has("OPEN_EVIDENCE_REQUESTS"),
      detail: `${stats.openEvidenceRequestsCount ?? 0} open`,
    },
    {
      label: "Article copy unchanged since verification run",
      passed: !eligibility.articleSnapshotStale,
      detail: eligibility.articleSnapshotStale ? "Snapshot stale" : "Current",
    },
    {
      label: "Report job reached evaluable state",
      passed: !blockerCodes.has("JOB_NOT_READY"),
      detail: report?.jobStatus || "unknown",
    },
  ];

  const handleAddNote = async (e) => {
    e.preventDefault();
    const trimmed = noteText.trim();
    if (trimmed.length < 3) {
      setActionError("Editorial review note must be at least 3 characters.");
      return;
    }
    setAddingNote(true);
    setActionError("");
    try {
      await addReportEditorialNote(reportId, { note: trimmed });
      setNoteText("");
      onToast?.({
        type: "success",
        title: "Editorial review note recorded",
        message: "Your note has been appended to the report dossier.",
      });
      await onMutated?.();
    } catch (err) {
      setActionError(err?.message || "Failed to add editorial note.");
    } finally {
      setAddingNote(false);
    }
  };

  const handleReadyForSignOff = async () => {
    setMarkingReady(true);
    setActionError("");
    try {
      await markReportReadyForSignOff(reportId, {
        expectedVersion: report?.reviewVersion ?? 0,
      });
      onToast?.({
        type: "success",
        title: "Report marked Ready for Sign-off",
        message:
          "All backend eligibility checks passed. Authorized signers may now complete final sign-off.",
      });
      await onMutated?.();
    } catch (err) {
      const state = extractConflictRefreshState(err, "verification report");
      setActionError(state.message);
      if (state.isConflict) {
        onToast?.({
          type: "conflict",
          title: "Concurrent Report Change (409)",
          message: state.message,
        });
        await onMutated?.();
      }
    } finally {
      setMarkingReady(false);
    }
  };

  const handleConfirmSignOff = async (payload) => {
    if (signingOffRef.current) return;
    signingOffRef.current = true;
    setSigningOff(true);
    setModalError("");
    try {
      await signOffVerificationReport(reportId, {
        ...payload,
        expectedVersion: report?.reviewVersion ?? 0,
      });
      setConfirmOpen(false);
      onToast?.({
        type: "success",
        title: "Final Human Verification Sign-off Completed",
        message: `Verification report signed off. Article editorial status remains "${article?.status}".`,
      });
      await onMutated?.();
    } catch (err) {
      const state = extractConflictRefreshState(err, "verification report");
      setModalError(state.message);
      if (state.isConflict) {
        await onMutated?.();
      }
    } finally {
      signingOffRef.current = false;
      setSigningOff(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Signed-Off Banner if active */}
      {report?.reviewStatus === "signed_off" && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
              <div>
                <h2 className="font-serif text-xl font-semibold">
                  Final Human Verification Sign-off Recorded
                </h2>
                <p className="mt-1 text-xs">
                  Signed off by{" "}
                  <span className="font-semibold">
                    {resolveReviewerDisplayName(
                      report.humanReviewedBy ||
                        article?.verificationSummary?.humanSignOffBy,
                      activities,
                      "report.signed_off"
                    )}
                  </span>{" "}
                  on{" "}
                  <span className="font-mono">
                    {formatDateTime(
                      report.humanReviewedAt ||
                        article?.verificationSummary?.humanSignOffAt
                    )}
                  </span>
                </p>
                {report.humanDecisionNotes && (
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-white/80 px-3 py-2 text-xs">
                    {report.humanDecisionNotes}
                  </p>
                )}
              </div>
            </div>
            <ReviewStatusBadge status={report.reviewStatus} />
          </div>
          <p className="mt-3 text-[11px] font-medium text-emerald-900">
            Article Editorial Status:{" "}
            <span className="rounded bg-white px-2 py-0.5 font-semibold">
              {article?.status || "Unknown"}
            </span>{" "}
            — Verification sign-off remains cleanly decoupled from editorial
            approval and publishing.
          </p>
        </div>
      )}

      {/* Backend Sign-off Eligibility Checklist */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
              Sign-off Eligibility Checklist
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Authoritative readiness rules evaluated live by the verification backend
            </p>
          </div>
          <TonePill
            label={eligibility.eligible ? "Eligible for Sign-off" : "Blockers Active"}
            tone={eligibility.eligible ? "emerald" : "amber"}
          />
        </div>

        <ul className="mt-4 divide-y divide-slate-100">
          {checklistItems.map((row) => (
            <li
              key={row.label}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                {row.passed ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span
                  className={
                    row.passed ? "font-medium text-[#0B132B]" : "font-semibold text-rose-900"
                  }
                >
                  {row.label}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                {row.detail}
              </span>
            </li>
          ))}
        </ul>

        {blockers.length > 0 && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
              <AlertTriangle className="h-4 w-4" />
              <span>Active Backend Blockers ({blockers.length})</span>
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-800">
              {blockers.map((b, i) => (
                <li key={`${b.code}-${i}`}>
                  <span className="font-mono text-[10px] font-semibold">
                    [{b.code}]
                  </span>{" "}
                  {b.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            {actionError}
          </div>
        )}

        {/* Ready for Sign-off & Final Sign-off Buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          {!canReview && !canSignOff ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Lock className="h-4 w-4" />
              <span>
                Journalists cannot mark reports ready for sign-off or execute final
                sign-off.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {canReview && report?.reviewStatus !== "signed_off" && (
                <button
                  type="button"
                  disabled={
                    !eligibility.eligible ||
                    markingReady ||
                    report?.reviewStatus === "ready_for_signoff"
                  }
                  onClick={handleReadyForSignOff}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-900 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  {markingReady ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ClipboardCheck className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {report?.reviewStatus === "ready_for_signoff"
                      ? "Marked Ready for Sign-off"
                      : "Mark Ready for Sign-off"}
                  </span>
                </button>
              )}

              {canSignOff && report?.reviewStatus !== "signed_off" && (
                <button
                  type="button"
                  disabled={!eligibility.eligible}
                  onClick={() => {
                    setModalError("");
                    setConfirmOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Final Human Sign-off</span>
                </button>
              )}
            </div>
          )}

          <span className="font-mono text-[11px] text-slate-400">
            Report version: v{report?.reviewVersion ?? 0}
          </span>
        </div>
      </section>

      {/* Conflict Alerts, Deterministic Checks & Media Advisory Context */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShieldAlert className="h-4 w-4 text-rose-600" />
            <h3 className="font-serif text-lg font-semibold text-[#0B132B]">
              Conflict Alerts &amp; Rumour Signals
            </h3>
          </div>
          {(report?.conflictAlerts || []).length === 0 &&
          (report?.rumourSignals || []).length === 0 ? (
            <p className="py-6 text-xs text-slate-500">
              No cross-source conflict alerts or rumour signals recorded.
            </p>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              {(report?.conflictAlerts || []).map((alert, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-rose-200 bg-rose-50/40 p-3"
                >
                  <span className="font-mono text-[10px] font-semibold uppercase text-rose-700">
                    {alert.severity} severity conflict
                  </span>
                  <p className="mt-1 text-[#0B132B]">{alert.description}</p>
                </div>
              ))}
              {(report?.rumourSignals || []).map((signal, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-amber-950"
                >
                  {signal}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Editorial Review Notes */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <MessageSquarePlus className="h-4 w-4 text-blue-700" />
            <h3 className="font-serif text-lg font-semibold text-[#0B132B]">
              Editorial Review Notes ({(report?.editorialReviewNotes || []).length})
            </h3>
          </div>

          {(report?.editorialReviewNotes || []).length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No editorial review notes added yet.
            </p>
          ) : (
            <ul className="mt-3 max-h-52 space-y-2.5 overflow-y-auto">
              {report.editorialReviewNotes.map((entry, idx) => (
                <li
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <p className="text-[#0B132B]">{entry.note}</p>
                  <p className="mt-1 font-mono text-[10px] text-slate-500">
                    {resolveReviewerDisplayName(
                      entry.addedBy,
                      activities,
                      "report.review_note_added"
                    )}{" "}
                    &bull; {formatDateTime(entry.addedAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {canReview && (
            <form onSubmit={handleAddNote} className="mt-4 space-y-2.5">
              <label htmlFor="editorial-note-input" className="sr-only">
                Add Editorial Note
              </label>
              <textarea
                id="editorial-note-input"
                rows={2}
                maxLength={1500}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Record desk guidance, copy verification observations, or pre-signoff notes..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
              />
              <button
                type="submit"
                disabled={addingNote}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
              >
                {addingNote && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Add Editorial Note</span>
              </button>
            </form>
          )}
        </section>
      </div>

      {confirmOpen && (
        <SignOffConfirmDialog
          open={confirmOpen}
          report={report}
          article={article}
          eligibility={eligibility}
          loading={signingOff}
          error={modalError}
          onConfirm={handleConfirmSignOff}
          onCancel={() => {
            if (!signingOff) setConfirmOpen(false);
          }}
        />
      )}
    </div>
  );
};

export default EditorialReviewSignOffSection;
