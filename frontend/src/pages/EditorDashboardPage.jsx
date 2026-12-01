import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import DashboardHeader from "../components/auth/DashboardHeader.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { fetchEditorialDesk } from "../services/userService.js";

const EditorDashboardPage = () => {
  const { user } = useAuth();
  const [deskData, setDeskData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchEditorialDesk()
      .then((res) => {
        if (active) setDeskData(res.data);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load editorial desk.");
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
        title={`Editorial Desk — ${user?.fullName}`}
        subtitle="Manage articles, review submissions, and approve content according to editorial permissions."
      />

      {loading && <LoadingSpinner label="Verifying editorial desk access..." />}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {!loading && deskData && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>Authorized Editorial Capabilities ({deskData.role})</span>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {deskData.permissions.map((perm) => (
              <div
                key={perm}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs font-medium text-[#0B132B]"
              >
                {perm}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default EditorDashboardPage;
