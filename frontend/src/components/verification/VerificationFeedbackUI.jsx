import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";

export const VerificationAdvisoryNotice = ({ compact = false }) => (
  <div
    className={`flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 text-xs text-blue-950 ${
      compact ? "px-3 py-2" : "px-4 py-3"
    }`}
    role="note"
  >
    <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
    <p className="leading-relaxed">
      <span className="font-semibold">Editorial Governance:</span> AI claim
      assessments, confidence scores, and evidence stances are strictly{" "}
      <span className="font-semibold">advisory</span>. Authorized human
      reviewers retain final verification authority, and verification sign-off
      does not automatically approve or publish articles.
    </p>
  </div>
);

export const VerificationToast = ({ toast, onDismiss }) => {
  if (!toast?.message) return null;

  const isError = toast.type === "error";
  const isConflict = toast.type === "conflict";

  const wrapperClass = isConflict
    ? "border-amber-300 bg-amber-50 text-amber-950"
    : isError
      ? "border-rose-200 bg-rose-50 text-rose-900"
      : "border-emerald-200 bg-emerald-50 text-emerald-900";

  const Icon = isConflict
    ? AlertTriangle
    : isError
      ? ShieldAlert
      : CheckCircle2;

  return (
    <div
      role={isError || isConflict ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-xs ${wrapperClass}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">{toast.title || (isConflict ? "Concurrency Conflict Detected (HTTP 409)" : isError ? "Action Could Not Be Completed" : "Saved")}</p>
          <p className="mt-0.5 leading-relaxed opacity-90">{toast.message}</p>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 opacity-70 hover:bg-black/5 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

export const WorkbenchSkeleton = ({ rows = 4 }) => (
  <div className="space-y-4" aria-busy="true" aria-label="Loading verification data">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }, (_, idx) => (
        <div
          key={idx}
          className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
        >
          <div className="h-3 w-24 rounded bg-slate-200" />
          <div className="mt-4 h-7 w-14 rounded bg-slate-200" />
        </div>
      ))}
    </div>
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="h-14 animate-pulse rounded-xl bg-slate-100" />
      ))}
    </div>
  </div>
);

export const VerificationErrorState = ({ message, onRetry }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-white px-6 py-12 text-center">
    <ShieldAlert className="h-9 w-9 text-rose-600" aria-hidden="true" />
    <h2 className="mt-3 font-serif text-xl font-semibold text-[#0B132B]">
      Unable to load verification workspace
    </h2>
    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
      {message || "An unexpected error occurred while contacting verification services."}
    </p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#132043]"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span>Retry</span>
      </button>
    )}
  </div>
);

export const VerificationEmptyState = ({
  icon = Info,
  title,
  description,
  action,
}) => {
  const IconTag = icon;
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
      <IconTag className="h-9 w-9 text-slate-300" aria-hidden="true" />
      <h3 className="mt-3 font-serif text-lg font-semibold text-[#0B132B]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
