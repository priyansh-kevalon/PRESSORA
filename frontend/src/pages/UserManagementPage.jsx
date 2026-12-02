import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { fetchAllUsers, updateUserRole } from "../services/userService.js";

const ROLES = ["Journalist", "Editor", "Admin"];

const UserManagementPage = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAllUsers();
      setUsers(res?.data?.users || []);
    } catch (err) {
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (targetUserId, newRole) => {
    setFeedback("");
    try {
      const res = await updateUserRole(targetUserId, newRole);
      const updated = res?.data?.user;
      setUsers((prev) =>
        prev.map((item) => (item.id === targetUserId ? updated : item))
      );
      setFeedback(res?.message || "User role updated.");
    } catch (err) {
      setFeedback(err.message || "Unable to update user role.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
          <Users className="h-4 w-4" />
          <span>System Administration</span>
        </div>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
          User Management
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage registered platform accounts, email verification states, and
          global RBAC roles.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Registered Accounts ({users.length})
          </h2>
          {feedback && (
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">
              {feedback}
            </span>
          )}
        </div>

        {loading && (
          <div className="py-8">
            <LoadingSpinner label="Loading accounts..." />
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        )}

        {!loading && !error && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Verified</th>
                  <th className="py-3 pr-4">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((item) => {
                  const isSelf = item.id === currentUser?.id;
                  return (
                    <tr key={item.id}>
                      <td className="py-3.5 pr-4 font-medium text-[#0B132B]">
                        {item.fullName} {isSelf ? "(You)" : ""}
                      </td>
                      <td className="py-3.5 pr-4 text-slate-600">{item.email}</td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            item.isEmailVerified
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {item.isEmailVerified ? "Verified" : "Pending"}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <select
                          aria-label={`Role for ${item.fullName}`}
                          value={item.role}
                          disabled={isSelf}
                          onChange={(e) => handleRoleChange(item.id, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B132B] disabled:opacity-60"
                        >
                          {ROLES.map((roleOption) => (
                            <option key={roleOption} value={roleOption}>
                              {roleOption}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default UserManagementPage;
