import { Activity } from "lucide-react";

const ActivityTimeline = ({ activities = [] }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
    <div className="border-b border-slate-100 pb-4">
      <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
        Editorial Activity Timeline
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">
        Auditable actions recorded inside the active organization
      </p>
    </div>

    {activities.length === 0 ? (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Activity className="h-8 w-8 text-slate-300" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-[#0B132B]">
          No activity yet
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Editorial transitions, member changes, and article drafts appear here.
        </p>
      </div>
    ) : (
      <ol className="mt-5 space-y-4 border-l border-slate-200 pl-4">
        {activities.map((item) => (
          <li key={item.id} className="relative">
            <span
              className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-600"
              aria-hidden="true"
            />
            <p className="text-xs font-medium text-[#0B132B]">{item.summary}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {item.actor?.fullName || "System"} &bull;{" "}
              {new Date(item.createdAt).toLocaleString()}
            </p>
          </li>
        ))}
      </ol>
    )}
  </section>
);

export default ActivityTimeline;
