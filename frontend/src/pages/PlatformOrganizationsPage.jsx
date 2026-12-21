import { useCallback, useEffect, useState } from "react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { fetchPlatformOrganizations, updatePlatformOrganizationStatus } from "../services/platformSuperAdminService.js";

const PlatformOrganizationsPage = () => {
  const [organizations, setOrganizations] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 0, total: 0 });
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchPlatformOrganizations({
        search: appliedSearch,
        page: pagination.page,
      });
      setOrganizations(response.data.organizations);
      setPagination(response.data.pagination);
    } catch (loadError) {
      setError(loadError.message || "Unable to load organizations.");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, pagination.page]);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  const changeStatus = async (organization) => {
    const nextStatus = organization.status === "active" ? "suspended" : "active";
    const confirmation = `Change ${organization.name} from ${organization.status} to ${nextStatus}?`;
    if (!window.confirm(confirmation)) return;
    setBusyId(organization.id);
    setError("");
    try {
      await updatePlatformOrganizationStatus(organization.id, nextStatus);
      await loadOrganizations();
      setBusyId("");
    } catch (actionError) {
      setError(actionError.message || "Unable to update organization status.");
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
        <h1 className="mt-1 font-serif text-3xl font-semibold">Organizations</h1>
        <p className="mt-2 text-sm text-slate-600">
          View organization metadata and status. Only suspend/reactivate is available; deletion and organization data edits are not.
        </p>
      </header>
      <form onSubmit={submitSearch} className="mb-4 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="organization-search">Search organizations</label>
        <input
          id="organization-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name or slug"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <button className="rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white" type="submit">
          Search
        </button>
      </form>

      {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {loading ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading organizations..." />
        </div>
      ) : organizations.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          {appliedSearch ? "No organizations match your search." : "No organizations have been created yet."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Organization</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Platform action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {organizations.map((organization) => (
                <tr key={organization.id}>
                  <td className="px-4 py-4"><p className="font-semibold">{organization.name}</p><p className="mt-1 text-xs text-slate-500">{organization.slug}</p></td>
                  <td className="px-4 py-4">{organization.owner ? <><p>{organization.owner.fullName}</p><p className="text-xs text-slate-500">{organization.owner.email}</p></> : <span className="text-slate-500">Unavailable</span>}</td>
                  <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${organization.status === "active" ? "bg-emerald-50 text-emerald-800" : organization.status === "suspended" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{organization.status}</span></td>
                  <td className="px-4 py-4 text-slate-600">{new Date(organization.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-4">
                    {organization.status === "archived" ? (
                      <span className="text-xs text-slate-500">No action available</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === organization.id}
                        onClick={() => changeStatus(organization)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
                      >
                        {busyId === organization.id ? "Updating..." : organization.status === "active" ? "Suspend" : "Reactivate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && pagination.pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-slate-600">Page {pagination.page} of {pagination.pages} · {pagination.total} organizations</span>
          <div className="flex gap-2">
            <button type="button" disabled={pagination.page <= 1} onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button type="button" disabled={pagination.page >= pagination.pages} onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))} className="rounded border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </section>
  );
};

export default PlatformOrganizationsPage;
