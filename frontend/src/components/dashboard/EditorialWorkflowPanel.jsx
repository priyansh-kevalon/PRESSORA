import { ArrowRight } from "lucide-react";

const STAGE_ACCENTS = {
  Draft: "border-slate-200 bg-slate-50 text-slate-800",
  Submitted: "border-blue-200 bg-blue-50/60 text-blue-900",
  "Under Review": "border-amber-200 bg-amber-50/70 text-amber-900",
  "Changes Requested": "border-orange-200 bg-orange-50/70 text-orange-900",
  Approved: "border-indigo-200 bg-indigo-50/70 text-indigo-900",
  Rejected: "border-rose-200 bg-rose-50/70 text-rose-900",
  Published: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
};

const EditorialWorkflowPanel = ({ stages = [] }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
          Editorial Workflow Pipeline
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Live article distribution across all seven editorial stages
        </p>
      </div>
    </div>

    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
      {stages.map((item, idx) => (
        <div key={item.stage} className="relative flex items-center gap-1.5">
          <div
            className={`w-full rounded-xl border p-3.5 ${
              STAGE_ACCENTS[item.stage] || STAGE_ACCENTS.Draft
            }`}
          >
            <p className="text-[11px] font-semibold tracking-wide uppercase">
              {item.stage}
            </p>
            <p className="mt-2 font-serif text-2xl font-bold">{item.count}</p>
          </div>
          {idx < stages.length - 1 && (
            <ArrowRight
              className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 lg:block"
              aria-hidden="true"
            />
          )}
        </div>
      ))}
    </div>
  </section>
);

export default EditorialWorkflowPanel;
