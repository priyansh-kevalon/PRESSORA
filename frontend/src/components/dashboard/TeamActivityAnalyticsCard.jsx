import { Link } from "react-router-dom";
import { ShieldCheck, Users } from "lucide-react";

const ROLE_ORDER = ["Admin", "Editor", "Journalist"];

const ROLE_BADGE_STYLES = {
  Admin: "bg-blue-50 text-blue-800 border-blue-200",
  Editor: "bg-indigo-50 text-indigo-800 border-indigo-200",
  Journalist: "bg-slate-100 text-slate-700 border-slate-200",
};

const TeamActivityAnalyticsCard = ({ members = [], activities = [] }) => {
  const activeMembers = (members || []).filter(
    (m) => String(m?.status || "active").toLowerCase() === "active"
  );

  const roleCounts = ROLE_ORDER.map((role) => ({
    role,
    count: activeMembers.filter((m) => m.role === role).length,
  }));

  const contributorMap = new Map();
  for (const act of activities || []) {
    const actorName = act?.actor?.fullName;
    if (!actorName) continue;
    const actorId = act?.actor?.id || actorName;
    const prev = contributorMap.get(actorId) || {
      id: actorId,
      fullName: actorName,
      actions: 0,
      latestAt: act.createdAt || null,
    };
    prev.actions += 1;
    if (
      act.createdAt &&
      (!prev.latestAt || new Date(act.createdAt) > new Date(prev.latestAt))
    ) {
      prev.latestAt = act.createdAt;
    }
    contributorMap.set(actorId, prev);
  }

  const contributors = Array.from(contributorMap.values())
    .sort((a, b) => b.actions - a.actions)
    .slice(0, 5);

  if (activeMembers.length === 0 && contributors.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Team Composition &amp; Activity
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Active member roles and contributors from the latest activity feed
          </p>
        </div>
        <Link
          to="/dashboard/users"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
        >
          <Users className="h-3.5 w-3.5" />
          <span>Manage Users</span>
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Active Staff by Role ({activeMembers.length})
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {roleCounts.map((item) => {
              const pct =
                activeMembers.length > 0
                  ? Math.round((item.count / activeMembers.length) * 100)
                  : 0;
              return (
                <div
                  key={item.role}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                >
                  <span
                    className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                      ROLE_BADGE_STYLES[item.role] || ROLE_BADGE_STYLES.Journalist
                    }`}
                  >
                    {item.role}
                  </span>
                  <div className="mt-2 flex items-baseline justify-between gap-1">
                    <p className="font-serif text-2xl font-bold tabular-nums text-[#0B132B]">
                      {item.count}
                    </p>
                    <span className="text-[10px] font-medium text-slate-500">
                      {pct}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-blue-700 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7">
          <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Recent Active Contributors
          </p>
          {contributors.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
              No actor-attributed editorial actions in the loaded feed yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {contributors.map((person) => (
                <li
                  key={person.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ShieldCheck
                      className="h-3.5 w-3.5 shrink-0 text-blue-700"
                      aria-hidden="true"
                    />
                    <span className="truncate font-semibold text-[#0B132B]">
                      {person.fullName}
                    </span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                      {person.actions}{" "}
                      {person.actions === 1 ? "action" : "actions"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

export default TeamActivityAnalyticsCard;
