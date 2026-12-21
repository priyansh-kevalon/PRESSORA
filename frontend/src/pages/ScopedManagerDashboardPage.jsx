import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  FileText,
  Layers,
  MapPin,
  Newspaper,
  Share2,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchEditions } from "../services/editionService.js";
import { fetchNewspapers } from "../services/newspaperService.js";
import { fetchMyScopedAssignments } from "../services/scopedAssignmentService.js";

const STATUS_STYLE = {
  Draft: "border-slate-200 bg-slate-50 text-slate-700",
  "In Progress": "border-sky-200 bg-sky-50 text-sky-800",
  "Ready for Review": "border-amber-200 bg-amber-50 text-amber-800",
  Approved: "border-indigo-200 bg-indigo-50 text-indigo-800",
  Scheduled: "border-purple-200 bg-purple-50 text-purple-800",
  Published: "border-emerald-200 bg-emerald-50 text-emerald-800",
  Archived: "border-slate-200 bg-slate-100 text-slate-600",
};

const STATUSES = Object.keys(STATUS_STYLE);

const scopeLabel = (assignment) => {
  if (assignment.scopeType === "state") {
    return `State · ${assignment.scopeKey || assignment.resource?.key || "—"}`;
  }
  if (assignment.scopeType === "publication") {
    return `Publication · ${assignment.resource?.name || "Assigned publication"}`;
  }
  if (assignment.scopeType === "edition") {
    return `Edition · ${assignment.resource?.name || "Assigned edition"}`;
  }
  return assignment.scopeType;
};

const StatCard = ({ icon: Icon, label, value, hint }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
      <Icon className="h-4 w-4 text-blue-700" aria-hidden="true" />
      {label}
    </div>
    <p className="mt-3 font-serif text-3xl font-semibold text-[#0B132B]">{value}</p>
    <p className="mt-1 text-xs text-slate-500">{hint}</p>
  </div>
);

/**
 * Dedicated workspace for additive StateManager / EditionManager org roles.
 * Every list below is served by a backend endpoint that applies the actor's
 * server-side scope filter; the UI never decides which resources are visible.
 */
const ScopedManagerDashboardPage = ({ role }) => {
  const { activeOrganization, activeRole } = useOrganization();
  const effectiveRole = activeRole || role;
  const isStateManager = effectiveRole === "StateManager";
  const orgId = activeOrganization?.id || "";

  const [assignments, setAssignments] = useState([]);
  const [newspapers, setNewspapers] = useState([]);
  const [editions, setEditions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!orgId) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError("");

    const requests = [
      fetchMyScopedAssignments(orgId),
      fetchEditions({ organizationId: orgId, limit: 50, sortOrder: "desc" }),
    ];
    if (isStateManager) {
      requests.push(fetchNewspapers({ organizationId: orgId, limit: 50 }));
    }

    Promise.all(requests)
      .then((results) => {
        if (!active) return;
        setAssignments(results[0]?.data?.assignments || []);
        setEditions(results[1]?.data?.editions || []);
        if (isStateManager) setNewspapers(results[2]?.data?.newspapers || []);
      })
      .catch((err) => {
        if (active) setError(err?.message || "Unable to load your scoped workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [orgId, isStateManager]);

  const statusCounts = useMemo(() => {
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    editions.forEach((edition) => {
      if (counts[edition.status] !== undefined) counts[edition.status] += 1;
    });
    return counts;
  }, [editions]);

  const actionable = editions.filter((edition) =>
    ["Draft", "In Progress", "Ready for Review", "Approved", "Scheduled"].includes(
      edition.status
    )
  ).length;

  const stateAssignments = assignments.filter((a) => a.scopeType === "state");
  const publicationAssignments = assignments.filter(
    (a) => a.scopeType === "publication"
  );
  const editionAssignments = assignments.filter((a) => a.scopeType === "edition");

  if (loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <LoadingSpinner label="Loading your scoped workspace..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
          {isStateManager ? <MapPin className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
          {isStateManager ? "State Manager Desk" : "Edition Manager Desk"}
        </div>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
          {isStateManager ? "Assigned States & Publications" : "Assigned Editions"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {activeOrganization?.name
            ? `Workspace: ${activeOrganization.name} · Role: ${effectiveRole}`
            : "No active organization selected."}
        </p>
        {error && (
          <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </p>
        )}
      </header>

      <section aria-label="Workspace overview" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Share2}
          label="Active assignments"
          value={assignments.length}
          hint="Scopes granted to your membership"
        />
        {isStateManager ? (
          <StatCard
            icon={Newspaper}
            label="Publications"
            value={newspapers.length}
            hint={`${stateAssignments.length} state / ${publicationAssignments.length} publication scope(s)`}
          />
        ) : (
          <StatCard
            icon={Layers}
            label="Assigned editions"
            value={editionAssignments.length}
            hint="Explicit edition grants only"
          />
        )}
        <StatCard
          icon={ClipboardList}
          label="Actionable editions"
          value={actionable}
          hint="Still in the production workflow"
        />
        <StatCard
          icon={FileText}
          label="Published"
          value={statusCounts.Published || 0}
          hint="Completed editions in your scope"
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Your Assigned Scopes
          </h2>
          {assignments.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No active scoped assignments. Ask an organization administrator to
              assign your state, publication, or edition scope.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {assignments.map((assignment) => (
                <li key={assignment._id} className="py-3 text-sm">
                  <p className="font-semibold text-[#0B132B]">
                    {scopeLabel(assignment)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Assigned by administrator · Status: {assignment.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Edition Status Summary
          </h2>
          <ul className="mt-4 space-y-3">
            {STATUSES.map((status) => (
              <li key={status} className="flex items-center justify-between gap-4 text-sm">
                <span className="text-slate-600">{status}</span>
                <span
                  className={`min-w-10 rounded-full border px-2.5 py-0.5 text-center text-xs font-semibold ${
                    STATUS_STYLE[status]
                  }`}
                >
                  {statusCounts[status] || 0}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {isStateManager && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Assigned Publications
          </h2>
          {newspapers.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No publications fall inside your assigned states or publications.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {newspapers.map((newspaper) => (
                <li key={newspaper.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0B132B]">
                      <Link
                        to={`/dashboard/newspapers/${newspaper.id}`}
                        className="hover:text-blue-700 hover:underline"
                      >
                        {newspaper.name}
                      </Link>
                    </p>
                    <p className="text-xs text-slate-500">
                      {newspaper.distribution?.state || "—"}
                      {newspaper.distribution?.district
                        ? ` · ${newspaper.distribution.district}`
                        : ""}{" "}
                      · {newspaper.status}
                    </p>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {newspaper.editionCount ?? 0} editions
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            {isStateManager ? "Editions in Your States" : "Your Assigned Editions"}
          </h2>
          <span className="text-xs text-slate-500">
            {editions.length} in scope
          </span>
        </div>
        {editions.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No editions are currently visible in your scope.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {editions.map((edition) => (
              <li key={edition.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#0B132B]">
                    <Link
                      to={`/dashboard/editions/${edition.id}`}
                      className="hover:text-blue-700 hover:underline"
                    >
                      {edition.name}
                    </Link>
                  </p>
                  <p className="text-xs text-slate-500">
                    {edition.newspaper?.name || "Publication"} ·{" "}
                    {edition.editionCode}
                    {edition.publicationDate
                      ? ` · ${new Date(edition.publicationDate).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      STATUS_STYLE[edition.status] || STATUS_STYLE.Draft
                    }`}
                  >
                    {edition.status}
                  </span>
                  <Link
                    to={`/dashboard/editions/${edition.id}/pages`}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
                  >
                    Manage Pages
                  </Link>
                  <Link
                    to={`/dashboard/editions/${edition.id}/print`}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
                  >
                    Print Preview
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default ScopedManagerDashboardPage;
