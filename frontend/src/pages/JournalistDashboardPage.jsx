import { useEffect, useState } from "react";
import { PenTool, ShieldCheck } from "lucide-react";
import DashboardHeader from "../components/auth/DashboardHeader.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { fetchJournalistWorkspace } from "../services/userService.js";

const JournalistDashboardPage = () => {
  const { user } = useAuth();
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchJournalistWorkspace()
      .then((res) => {
        if (active) setWorkspace(res.data);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load journalist workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <DashboardHeader
        title={`Welcome, ${user?.fullName}`}
        subtitle="Journalist Workspace — Create and manage your own articles and reporting drafts."
      />

      {loading && <LoadingSpinner label="Loading workspace permissions..." />}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {!loading && workspace && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
              <PenTool className="h-4 w-4" aria-hidden="true" />
              <span>Authenticated Profile</span>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Name</dt>
                <dd className="font-medium text-[#0B132B]">{user?.fullName}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Email</dt>
                <dd className="font-medium text-[#0B132B]">{user?.email}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Assigned Role</dt>
                <dd className="font-semibold text-blue-700">{workspace.role}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Verified Backend Permissions</span>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
              {workspace.permissions.map((perm) => (
                <li
                  key={perm}
                  className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2 font-mono text-xs text-[#0B132B]"
                >
                  {perm}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default JournalistDashboardPage;
