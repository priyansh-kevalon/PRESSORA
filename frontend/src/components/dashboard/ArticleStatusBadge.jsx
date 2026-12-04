const STATUS_STYLES = {
  Draft: "border-slate-300 bg-slate-100 text-slate-700",
  Submitted: "border-blue-200 bg-blue-50 text-blue-800",
  "Under Review": "border-amber-200 bg-amber-50 text-amber-800",
  "Changes Requested": "border-orange-200 bg-orange-50 text-orange-800",
  Approved: "border-indigo-200 bg-indigo-50 text-indigo-800",
  Rejected: "border-rose-200 bg-rose-50 text-rose-800",
  Published: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

const ArticleStatusBadge = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
      STATUS_STYLES[status] || STATUS_STYLES.Draft
    }`}
  >
    {status}
  </span>
);

export default ArticleStatusBadge;
