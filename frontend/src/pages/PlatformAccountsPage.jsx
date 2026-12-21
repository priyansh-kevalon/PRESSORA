import { useCallback, useEffect, useState } from "react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import {
  fetchPlatformAccounts,
  grantPlatformAdminAccess,
  revokePlatformAdminAccess,
} from "../services/platformSuperAdminService.js";

const PlatformAccountsPage = () => {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 0, total: 0 });
  const [activePlatformAdmins, setActivePlatformAdmins] = useState(0);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchPlatformAccounts({
        search: appliedSearch,
        page: pagination.page,
      });
      setAccounts(response.data.accounts);
      setActivePlatformAdmins(response.data.activePlatformAdmins);
      setPagination(response.data.pagination);
    } catch (loadError) {
      setError(loadError.message || "Unable to load accounts.");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, pagination.page]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const toggleAccess = async (account) => {
    setBusyId(account.id);
    setError("");
    try {
      if (account.isPlatformSuperAdmin) {
        if (!window.confirm(`Revoke platform administration access for ${account.email}?`)) {
          setBusyId("");
          return;
        }
        await revokePlatformAdminAccess(account.id);
      } else {
        if (!account.isActive || !account.isEmailVerified) {
          setError("Only active, verified accounts may receive platform access.");
          setBusyId("");
          return;
        }
        if (!window.confirm(`Grant Platform Super Admin access to ${account.email}?`)) {
          setBusyId("");
          return;
        }
        await grantPlatformAdminAccess(account.email);
      }
      await loadAccounts();
      setBusyId("");
    } catch (actionError) {
      setError(actionError.message || "Unable to update platform access.");
      setBusyId("");
    }
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setPagination((current) => ({ ...current, page: 1 }));
    setAppliedSearch(search.trim());
  };

  return (
    <section>
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Platform operations</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold">Accounts & access</h1>
        <p className="mt-2 text-sm text-slate-600">
          Platform access is separate from organization membership roles. No account or newsroom permissions are changed here.
        </p>
      </header>
      <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-950">
        <strong>{activePlatformAdmins}</strong> active Platform Super Admin{activePlatformAdmins === 1 ? "" : "s"}. Use access controls only for trusted, verified accounts.
      </div>
      <form onSubmit={submitSearch} className="mb-4 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="account-search">Search accounts</label>
        <input
          id="account-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search account name or email"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <button className="rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white" type="submit">Search</button>
      </form>
      {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {loading ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading accounts..." />
        </div>
      ) : accounts.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          {appliedSearch ? "No accounts match your search." : "No accounts are available."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Account</th><th className="px-4 py-3">Account state</th><th className="px-4 py-3">Legacy account role</th><th className="px-4 py-3">Last sign-in</th><th className="px-4 py-3">Platform access</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((account) => {
                const isCurrentUser = account.id === user?.id;
                const cannotRevoke = account.isPlatformSuperAdmin && (isCurrentUser || activePlatformAdmins <= 1);
                return (
                  <tr key={account.id}>
                    <td className="px-4 py-4"><p className="font-semibold">{account.fullName}</p><p className="mt-1 text-xs text-slate-500">{account.email}</p></td>
                    <td className="px-4 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${account.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{account.isActive ? "Active" : "Inactive"}</span>
                      <span className="ml-1 text-xs text-slate-500">{account.isEmailVerified ? "Verified" : "Unverified"}</span>
                    </td>
                    <td className="px-4 py-4 text-slate-600">{account.legacyAccountRole}</td>
                    <td className="px-4 py-4 text-slate-600">{account.lastLoginAt ? new Date(account.lastLoginAt).toLocaleDateString() : "Never"}</td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        disabled={busyId === account.id || cannotRevoke || (!account.isPlatformSuperAdmin && (!account.isActive || !account.isEmailVerified))}
                        onClick={() => toggleAccess(account)}
                        title={cannotRevoke ? "Your own access cannot be revoked here." : undefined}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${account.isPlatformSuperAdmin ? "border border-rose-200 text-rose-700 hover:bg-rose-50" : "bg-blue-700 text-white hover:bg-blue-800"}`}
                      >
                        {busyId === account.id ? "Updating..." : account.isPlatformSuperAdmin ? "Revoke access" : "Grant access"}
                      </button>
                      {isCurrentUser && account.isPlatformSuperAdmin && <span className="ml-2 text-xs text-slate-500">You</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!loading && pagination.pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-slate-600">Page {pagination.page} of {pagination.pages} · {pagination.total} accounts</span>
          <div className="flex gap-2">
            <button type="button" disabled={pagination.page <= 1} onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button type="button" disabled={pagination.page >= pagination.pages} onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </section>
  );
};

export default PlatformAccountsPage;
