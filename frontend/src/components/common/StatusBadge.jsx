const VARIANT_STYLES = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  error: "border-rose-200 bg-rose-50 text-rose-800",
  neutral: "border-stone-200 bg-stone-100 text-stone-700",
};

const DOT_STYLES = {
  success: "bg-emerald-600",
  warning: "bg-amber-600",
  error: "bg-rose-600",
  neutral: "bg-stone-500",
};

const StatusBadge = ({ variant = "neutral", label }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
      VARIANT_STYLES[variant] || VARIANT_STYLES.neutral
    }`}
  >
    <span
      className={`h-1.5 w-1.5 rounded-full ${
        DOT_STYLES[variant] || DOT_STYLES.neutral
      }`}
      aria-hidden="true"
    />
    {label}
  </span>
);

export default StatusBadge;
