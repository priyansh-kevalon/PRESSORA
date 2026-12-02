import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FilePlus2, Search } from "lucide-react";
import RecentArticlesTable from "../components/dashboard/RecentArticlesTable.jsx";
import CreateArticleModal from "../components/dashboard/CreateArticleModal.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchRecentArticles,
  updateDashboardArticleStatus,
} from "../services/dashboardService.js";

const STATUS_FILTERS = [
  "",
  "Draft",
  "Submitted",
  "Under Review",
  "Approved",
  "Rejected",
  "Published",
];

const DashboardArticlesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const { activeOrganization, activeRole } = useOrganization();

  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("");
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    setSearch(searchParams.get("search") || "");
  }, [searchParams]);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRecentArticles({
        organizationId: activeOrganization?.id || "",
        search,
        status: statusFilter,
        limit: 50,
      });
      setArticles(res?.data?.articles || []);
    } catch (err) {
      setMessage(err.message || "Failed to load articles.");
    } finally {
      setLoading(false);
    }
  }, [activeOrganization?.id, search, statusFilter]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  const handleStatusChange = async (articleId, nextStatus) => {
    setMessage("");
    try {
      await updateDashboardArticleStatus(articleId, nextStatus);
      setMessage(`Updated article status to ${nextStatus}.`);
      await loadArticles();
    } catch (err) {
      setMessage(err.message || "Unable to update status.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#0B132B]">
            Articles Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeOrganization
              ? `Managing articles inside ${activeOrganization.name}`
              : "Create or select an organization to manage articles."}
          </p>
        </div>

        <button
          type="button"
          disabled={!activeOrganization}
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
        >
          <FilePlus2 className="h-4 w-4 text-blue-400" />
          <span>Create Article</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              setSearchParams(val ? { search: val } : {});
            }}
            placeholder="Filter by headline or section..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st || "all"}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === st
                  ? "bg-[#0B132B] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {st || "All"}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          {message}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading organization articles..." />
        </div>
      ) : (
        <RecentArticlesTable
          articles={articles}
          role={activeRole}
          hasOrganization={Boolean(activeOrganization)}
          onStatusChange={handleStatusChange}
          onCreateClick={() => setCreateOpen(true)}
        />
      )}

      <CreateArticleModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setMessage("New article created.");
          loadArticles();
        }}
      />
    </div>
  );
};

export default DashboardArticlesPage;
