import {
  AI_STATUS_META,
  CLAIM_AI_STATUS_META,
  CLAIM_HUMAN_STATUS_META,
  EVIDENCE_REVIEW_META,
  EVIDENCE_STANCE_META,
  JOB_STATUS_META,
  REVIEW_STATUS_META,
  RISK_LEVEL_META,
} from "../../utils/verificationHelpers.js";

const TONE_CLASSES = {
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
  blue: "border-blue-200 bg-blue-50 text-blue-800",
  indigo: "border-indigo-200 bg-indigo-50 text-indigo-800",
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  orange: "border-orange-200 bg-orange-50 text-orange-900",
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  slate: "border-slate-200 bg-slate-100 text-slate-700",
};

const DOT_CLASSES = {
  emerald: "bg-emerald-600",
  blue: "bg-blue-600",
  indigo: "bg-indigo-600",
  amber: "bg-amber-500",
  orange: "bg-orange-600",
  rose: "bg-rose-600",
  slate: "bg-slate-500",
};

export const TonePill = ({ label, tone = "slate", showDot = true, className = "" }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
      TONE_CLASSES[tone] || TONE_CLASSES.slate
    } ${className}`}
  >
    {showDot && (
      <span
        className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone] || DOT_CLASSES.slate}`}
        aria-hidden="true"
      />
    )}
    {label}
  </span>
);

export const JobStatusBadge = ({ status }) => {
  const meta = JOB_STATUS_META[status] || { label: status || "Unknown", tone: "slate" };
  return <TonePill label={meta.label} tone={meta.tone} />;
};

export const ReviewStatusBadge = ({ status }) => {
  const meta = REVIEW_STATUS_META[status] || {
    label: status || "Not Started",
    tone: "slate",
  };
  return <TonePill label={meta.label} tone={meta.tone} />;
};

export const AiStatusBadge = ({ status }) => {
  const meta = AI_STATUS_META[status] || { label: status || "Not Run", tone: "slate" };
  return <TonePill label={meta.label} tone={meta.tone} />;
};

export const RiskLevelBadge = ({ riskLevel }) => {
  const meta = RISK_LEVEL_META[riskLevel] || RISK_LEVEL_META.unknown;
  return <TonePill label={meta.label} tone={meta.tone} />;
};

export const ClaimHumanBadge = ({ status }) => {
  const meta = CLAIM_HUMAN_STATUS_META[status] || CLAIM_HUMAN_STATUS_META.pending;
  return <TonePill label={meta.label} tone={meta.tone} />;
};

export const ClaimAiBadge = ({ status }) => {
  const meta = CLAIM_AI_STATUS_META[status] || CLAIM_AI_STATUS_META.not_evaluated;
  return <TonePill label={meta.label} tone={meta.tone} showDot={false} />;
};

export const EvidenceReviewBadge = ({ status }) => {
  const meta = EVIDENCE_REVIEW_META[status] || EVIDENCE_REVIEW_META.pending;
  return <TonePill label={meta.label} tone={meta.tone} />;
};

export const EvidenceStanceBadge = ({ stance }) => {
  const meta = EVIDENCE_STANCE_META[stance] || EVIDENCE_STANCE_META.neutral_context;
  return <TonePill label={meta.label} tone={meta.tone} showDot={false} />;
};
