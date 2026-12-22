import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Building2, Users } from "lucide-react";
import ActivityTimeline from "../components/dashboard/ActivityTimeline.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchDashboardActivity } from "../services/dashboardService.js";
import { fetchOrganizationMembers } from "../services/organizationService.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const DashboardNewsroomPage = () => {
  const { activeOrganization, activeRole } = useOrganization();
  const { openCreateOrgModal } = useOutletContext() || {};
  const [activities, setActivities] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const orgId = activeOrganization?.id;
    if (!orgId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const canViewMembers = hasRolePermission(activeRole, PERMISSIONS.ORG_MEMBERS_VIEW);
    const requests = [fetchDashboardActivity({ organizationId: orgId, limit: 15 })];
    if (canViewMembers) {
      requests.push(fetchOrganizationMembers(orgId));
    }

    Promise.all(requests)
      .then(([actRes, memRes]) => {
        if (!active) return;
        setActivities(actRes?.data?.activities || []);
        setMembers(memRes?.data?.members || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeOrganization?.id, activeRole]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
            <Building2 className="h-4 w-4" />
            <span>Newsroom Desk</span>
          </div>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
            {activeOrganization ? activeOrganization.name : "No Active Organization"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeOrganization
              ? `Slug: ${activeOrganization.slug} · Status: ${activeOrganization.status} · Your Role: ${activeRole}`
              : "Create a newsroom organization to collaborate across editorial desks."}
          </p>
        </div>

        {activeOrganization ? (
          <Link
            to="/dashboard/settings/organization"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
          >
            Organization Settings
          </Link>
        ) : (
          <button
            type="button"
            onClick={openCreateOrgModal}
            className="rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white"
          >
            Create Organization
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading newsroom roster and activity..." />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ActivityTimeline activities={activities} />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
              <Users className="h-4 w-4 text-blue-700" />
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Organization Roster
              </h2>
            </div>

            {!hasRolePermission(activeRole, PERMISSIONS.ORG_MEMBERS_VIEW) ? (
              <p className="mt-4 text-xs text-slate-600">
                Full member directories are visible to Editors and Organization
                Administrators.
              </p>
            ) : members.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No members listed in this organization.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {members.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#0B132B]">
                        {m.user.fullName}
                      </p>
                      <p className="text-slate-500">{m.user.email}</p>
                    </div>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-semibold text-slate-700">
                      {m.role}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardNewsroomPage;
