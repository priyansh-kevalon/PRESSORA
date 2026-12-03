import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, GitCompare } from "lucide-react";
import { ClaimAiBadge, ClaimHumanBadge } from "./VerificationBadges.jsx";
import { VerificationEmptyState } from "./VerificationFeedbackUI.jsx";
import { formatDateTime, getIdString } from "../../utils/verificationHelpers.js";

const DisagreementsSection = ({ report, claims = [], evidence = [] }) => {
  const reportId = getIdString(report);
  const disagreements = claims.filter((c) => c.assessmentConflictWithHuman);

  const evidenceMap = new Map();
  for (const ev of evidence) {
    evidenceMap.set(getIdString(ev), ev);
  }

  if (disagreements.length === 0) {
    return (
      <VerificationEmptyState
        icon={CheckCircle2}
        title="No AI vs. Human Disagreements"
        description="All reviewed claims currently align with advisory AI assessments or remain pending."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-950">
        <GitCompare className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
        <p className="leading-relaxed">
          <span className="font-semibold">
            {disagreements.length} AI vs. Human Disagreement(s) Recorded:
          </span>{" "}
          Disagreements are surfaced for editorial scrutiny and acknowledgement
          prior to sign-off. They are never auto-resolved, and human decisions
          remain authoritative.
        </p>
      </div>

      {disagreements.map((claim) => {
        const cid = getIdString(claim);
        const supporting = (claim.supportingEvidenceRefs || [])
          .map((id) => evidenceMap.get(String(id)))
          .filter(Boolean);
        const contradicting = (claim.contradictingEvidenceRefs || [])
          .map((id) => evidenceMap.get(String(id)))
          .filter(Boolean);

        return (
          <article
            key={cid}
            className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-2xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="font-mono text-xs font-semibold text-indigo-700">
                  Claim #{(claim.claimIndex ?? 0) + 1} &bull; Disagreement Flagged
                </span>
                <h3 className="mt-1 font-serif text-lg font-semibold text-[#0B132B]">
                  {claim.claimText}
                </h3>
              </div>

              <Link
                to={`/dashboard/verification/reports/${reportId}/claims?claimId=${cid}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#132043]"
              >
                <span>Open in Claims Workbench</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                <p className="text-[11px] font-semibold tracking-wider text-blue-900 uppercase">
                  AI Advisory Assessment
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <ClaimAiBadge status={claim.aiStatus} />
                  {claim.aiConfidence !== null &&
                    claim.aiConfidence !== undefined && (
                      <span className="font-mono text-xs text-slate-700">
                        {claim.aiConfidence}%
                      </span>
                    )}
                </div>
                {claim.aiRationale && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">
                    {claim.aiRationale}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <p className="text-[11px] font-semibold tracking-wider text-emerald-900 uppercase">
                  Human Authoritative Decision
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <ClaimHumanBadge status={claim.humanStatus} />
                  <span className="font-mono text-[11px] text-slate-600">
                    v{claim.reviewVersion ?? 0}
                  </span>
                </div>
                {claim.humanNotes && (
                  <p className="mt-2 text-xs leading-relaxed text-[#0B132B]">
                    <span className="font-semibold">Notes:</span> {claim.humanNotes}
                  </p>
                )}
                {claim.humanReviewReason && (
                  <p className="mt-1 text-xs text-slate-700">
                    <span className="font-semibold">Reason:</span>{" "}
                    {claim.humanReviewReason}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <p className="text-[11px] font-semibold text-emerald-800 uppercase">
                  Supporting Evidence ({supporting.length})
                </p>
                {supporting.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">None linked</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {supporting.map((ev) => (
                      <li key={getIdString(ev)}>
                        &bull; {ev.title}{" "}
                        <span className="text-slate-400">
                          ({ev.domain || ev.evidenceType})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <p className="text-[11px] font-semibold text-rose-800 uppercase">
                  Contradicting Evidence ({contradicting.length})
                </p>
                {contradicting.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">None linked</p>
                ) : (
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                    {contradicting.map((ev) => (
                      <li key={getIdString(ev)}>
                        &bull; {ev.title}{" "}
                        <span className="text-slate-400">
                          ({ev.domain || ev.evidenceType})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {(claim.humanDecisionHistory || []).length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">
                  Decision History ({claim.humanDecisionHistory.length})
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {claim.humanDecisionHistory.map((h, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700"
                    >
                      v{h.reviewVersion}: {h.previousDecision} &rarr;{" "}
                      <strong>{h.decision}</strong> ({formatDateTime(h.reviewedAt)})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};

export default DisagreementsSection;
