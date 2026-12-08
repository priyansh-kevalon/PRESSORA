const DashboardOverviewSkeleton = ({ role = "Admin" }) => {
  const cardCount = role === "Journalist" ? 7 : 6;
  const gridColsClass =
    cardCount === 7
      ? "grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7"
      : "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6";
  const actionColsClass =
    "mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6";

  return (
    <div
      role="status"
      aria-label="Loading dashboard metrics"
      className="space-y-6"
    >
      <div className={gridColsClass}>
        {Array.from({ length: cardCount }).map((_, idx) => (
          <div
            key={idx}
            className="animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded bg-slate-200" />
              <div className="h-8 w-8 rounded-lg bg-slate-100" />
            </div>
            <div className="mt-4 h-7 w-14 rounded bg-slate-200" />
            <div className="mt-2 h-2.5 w-28 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="h-5 w-36 rounded bg-slate-200" />
        <div className="mt-2 h-3 w-64 rounded bg-slate-100" />
        <div className={actionColsClass}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl border border-slate-100 bg-slate-50"
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-7">
          <div className="h-5 w-48 rounded bg-slate-200" />
          <div className="mt-5 h-60 rounded-xl bg-slate-100" />
        </div>
        <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-5">
          <div className="h-5 w-40 rounded bg-slate-200" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-12 rounded-lg bg-slate-100" />
            ))}
          </div>
        </div>
      </div>

      <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="h-5 w-40 rounded bg-slate-200" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-12 rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
};

export default DashboardOverviewSkeleton;
