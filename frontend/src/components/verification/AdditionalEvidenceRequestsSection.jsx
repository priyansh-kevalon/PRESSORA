import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Loader2,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { TonePill } from "./VerificationBadges.jsx";
import { VerificationEmptyState } from "./VerificationFeedbackUI.jsx";
import {
  requestAdditionalEvidence,
  resolveAdditionalEvidenceRequest,
} from "../../services/verificationService.js";
import {
  formatDateTime,
  getIdString,
  resolveReviewerDisplayName,
} from "../../utils/verificationHelpers.js";

const AdditionalEvidenceRequestsSection = ({
  report,
  claims = [],
  activities = [],
  canReview = false,
  onMutated,
  onToast,
}) => {
  const [summary, setSummary] = useState("");
  const [selectedClaimIds, setSelectedClaimIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [resolvingId, setResolvingId] = useState("");
  const [error, setError] = useState("");

  const reportId = getIdString(report);
  const requests = report?.additionalEvidenceRequests || [];
  const openRequests = requests.filter((r) => !r.resolved);
  const resolvedRequests = requests.filter((r) => r.resolved);

  const claimMap = new Map();
  for (const c of claims) {
    claimMap.set(getIdString(c), c);
  }

  const toggleClaimSelection = (claimId) => {
    setSelectedClaimIds((prev) =>
      prev.includes(claimId)
        ? prev.filter((id) => id !== claimId)
        : [...prev, claimId]
    );
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    const trimmed = summary.trim();
    if (trimmed.length < 3) {
      setError("Request summary must be at least 3 characters.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await requestAdditionalEvidence(reportId, {
        summary: trimmed,
        claimIds: selectedClaimIds,
      });
      setSummary("");
      setSelectedClaimIds([]);
      onToast?.({
        type: "success",
        title: "Additional evidence requested",
        message:
          "Request added and marked as a sign-off blocker until resolved.",
      });
      await onMutated?.();
    } catch (err) {
      setError(err?.message || "Unable to create additional evidence request.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (requestId) => {
    setResolvingId(requestId);
    setError("");
    try {
      await resolveAdditionalEvidenceRequest(reportId, requestId);
      onToast?.({
        type: "success",
        title: "Additional evidence request resolved",
        message: "The sign-off blocker has been cleared.",
      });
      await onMutated?.();
    } catch (err) {
      setError(err?.message || "Unable to resolve request.");
    } finally {
      setResolvingId("");
    }
  };

  return (
    <div className="space-y-6">
      {openRequests.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p className="leading-relaxed">
            <span className="font-semibold">
              Sign-off Blocked ({openRequests.length} Open Request
              {openRequests.length === 1 ? "" : "s"}):
            </span>{" "}
            Unresolved additional evidence requests block final editorial sign-off
            until verified and marked resolved.
          </p>
        </div>
      )}

      {canReview ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ClipboardPlus className="h-4 w-4 text-blue-700" />
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
              Request Additional Reporting Evidence
            </h2>
          </div>

          <form onSubmit={handleCreateRequest} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="additional-evidence-summary"
                className="block text-xs font-semibold text-[#0B132B]"
              >
                Required Follow-up Evidence Details{" "}
                <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="additional-evidence-summary"
                rows={3}
                maxLength={1000}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Specify the official document, named source record, or corroborating filing required before sign-off..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
              />
            </div>

            {claims.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[#0B132B]">
                  Associate with Specific Claims (optional)
                </p>
                <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  {claims.map((claim) => {
                    const cid = getIdString(claim);
                    const checked = selectedClaimIds.includes(cid);
                    return (
                      <label
                        key={cid}
                        className="flex cursor-pointer items-start gap-2 rounded-lg p-1.5 text-xs hover:bg-white"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleClaimSelection(cid)}
                          className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                        <span className="text-slate-700">
                          <span className="font-mono font-semibold text-slate-500">
                            #{(claim.claimIndex ?? 0) + 1}
                          </span>{" "}
                          {claim.claimText}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs font-medium text-rose-700" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Submit Evidence Request</span>
            </button>
          </form>
        </section>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
          <Lock className="h-4 w-4 shrink-0 text-slate-500" />
          <span>
            Read-only view: Journalists can inspect requested evidence items for
            their articles, while Editors/Admins manage request resolution.
          </span>
        </div>
      )}

      {/* Request History & Open Blockers List */}
      {requests.length === 0 ? (
        <VerificationEmptyState
          icon={CheckCircle2}
          title="No additional evidence requests logged"
          description="Use the form above if reporters must gather supplementary documentation before final verification sign-off."
        />
      ) : (
        <div className="space-y-4">
          {openRequests.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-2xs">
              <h3 className="font-serif text-lg font-semibold text-[#0B132B]">
                Open Requests — Sign-off Blockers ({openRequests.length})
              </h3>
              <ul className="mt-4 space-y-3">
                {openRequests.map((req) => {
                  const reqId = getIdString(req);
                  const isResolving = resolvingId === reqId;
                  return (
                    <li
                      key={reqId}
                      className="rounded-xl border border-amber-200 bg-amber-50/40 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <TonePill
                              label="Sign-off Blocker · Open"
                              tone="amber"
                            />
                            <span className="font-mono text-[11px] text-slate-500">
                              Requested by{" "}
                              {resolveReviewerDisplayName(
                                req.requestedBy,
                                activities,
                                "report.additional_evidence_requested"
                              )}{" "}
                              &bull; {formatDateTime(req.requestedAt)}
                            </span>
                          </div>
                          <p className="mt-2 text-xs font-semibold leading-relaxed text-[#0B132B]">
                            {req.summary}
                          </p>
                          {(req.claimIds || []).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {req.claimIds.map((cid) => {
                                const c = claimMap.get(String(cid));
                                return (
                                  <span
                                    key={String(cid)}
                                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                                  >
                                    Claim #{((c?.claimIndex ?? 0) + 1)}:
                                    {" "}
                                    {c
                                      ? `${c.claimText.slice(0, 60)}...`
                                      : String(cid)}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {canReview && (
                          <button
                            type="button"
                            disabled={isResolving}
                            onClick={() => handleResolve(reqId)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                          >
                            {isResolving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>Mark Resolved</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {resolvedRequests.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <h3 className="font-serif text-lg font-semibold text-[#0B132B]">
                Resolved Requests ({resolvedRequests.length})
              </h3>
              <ul className="mt-4 space-y-3">
                {resolvedRequests.map((req) => (
                  <li
                    key={getIdString(req)}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <TonePill label="Resolved" tone="emerald" />
                      <span className="font-mono text-[11px] text-slate-500">
                        Resolved by{" "}
                        {resolveReviewerDisplayName(
                          req.resolvedBy,
                          activities,
                          "report.additional_evidence_resolved"
                        )}{" "}
                        &bull; {formatDateTime(req.resolvedAt)}
                      </span>
                    </div>
                    <p className="mt-2 font-medium text-[#0B132B]">
                      {req.summary}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Originally requested {formatDateTime(req.requestedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

export default AdditionalEvidenceRequestsSection;
