import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const STAGE_ACCENTS = {
  Draft: "border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300",
  Submitted:
    "border-blue-200 bg-blue-50/70 text-blue-900 hover:border-blue-300",
  "Under Review":
    "border-amber-200 bg-amber-50/80 text-amber-900 hover:border-amber-300",
  "Changes Requested":
    "border-orange-200 bg-orange-50/80 text-orange-900 hover:border-orange-300",
  Approved:
    "border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:border-indigo-300",
  Rejected:
    "border-rose-200 bg-rose-50/70 text-rose-900 hover:border-rose-300",
  Published:
    "border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-300",
};

const ACTION_STAGES = new Set(["Submitted", "Under Review", "Changes Requested"]);

const resolveStageTarget = (stage, role) => {
  const canAccessReview = role === "Admin" || role === "Editor";
  if (canAccessReview && stage !== "Draft") {
    return `/dashboard/review?status=${encodeURIComponent(stage)}`;
  }
  return `/dashboard/articles?status=${encodeURIComponent(stage)}`;
};

const EditorialWorkflowPanel = ({ stages = [], role = "Journalist" }) => {
  const canAccessReview = role === "Admin" || role === "Editor";
  const actionRequiredCount = stages
    .filter((item) => item.stage === "Submitted" || item.stage === "Under Review")
    .reduce((sum, item) => sum + (item.count || 0), 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Editorial Workflow Pipeline
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Live article distribution across all seven editorial stages
          </p>
        </div>

        {canAccessReview && (
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {actionRequiredCount > 0 && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-900">
                {actionRequiredCount} pending desk action
              </span>
            )}
            <Link
              to="/dashboard/review"
              className="font-semibold text-blue-700 hover:underline"
            >
              Open Review Queue
            </Link>
          </div>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
        {stages.map((item, idx) => {
          const isPendingHighlight =
            canAccessReview &&
            ACTION_STAGES.has(item.stage) &&
            (item.count || 0) > 0;
          const target = resolveStageTarget(item.stage, role);

          return (
            <div key={item.stage} className="relative flex items-center gap-1.5">
              <Link
                to={target}
                className={`block w-full rounded-xl border p-3.5 transition ${
                  STAGE_ACCENTS[item.stage] || STAGE_ACCENTS.Draft
                } ${isPendingHighlight ? "ring-1 ring-amber-300/70" : ""}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="truncate text-[11px] font-semibold tracking-wide uppercase">
                    {item.stage}
                  </p>
                  {isPendingHighlight && (
                    <span
                      title="Requires editorial attention"
                      className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                    />
                  )}
                </div>
                <p className="mt-2 font-serif text-2xl font-bold tabular-nums">
                  {item.count}
                </p>
              </Link>
              {idx < stages.length - 1 && (
                <ArrowRight
                  className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 lg:block"
                  aria-hidden="true"
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default EditorialWorkflowPanel;
