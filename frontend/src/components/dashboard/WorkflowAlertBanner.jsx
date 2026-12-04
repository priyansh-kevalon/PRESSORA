import { AlertCircle, AlertTriangle, CheckCircle2, X } from "lucide-react";

const TONE_STYLES = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-300 bg-amber-50 text-amber-900",
  error: "border-rose-200 bg-rose-50 text-rose-800",
  info: "border-blue-200 bg-blue-50 text-blue-900",
};

const TONE_ICONS = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
  info: CheckCircle2,
};

const WorkflowAlertBanner = ({ banner, onDismiss }) => {
  if (!banner?.text) return null;

  const tone = banner.tone || "info";
  const Icon = TONE_ICONS[tone] || CheckCircle2;

  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
        TONE_STYLES[tone] || TONE_STYLES.info
      }`}
    >
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{banner.text}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="rounded p-0.5 opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

export default WorkflowAlertBanner;
