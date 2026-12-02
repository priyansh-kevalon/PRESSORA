import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, History } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { fetchNewsSourceHistory } from "../services/newsSourceService.js";

const NewsSourceHistoryPage = () => {
  const { id } = useParams();
  const [source, setSource] = useState(null);
  const [history, setHistory] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchNewsSourceHistory(id, {
        page,
        limit: 15,
        ...(statusFilter && { status: statusFilter }),
      });
      setSource(res?.data?.source || null);
      setHistory(res?.data?.history || []);
      setPagination(res?.data?.pagination || { page: 1, pages: 1, total: 0 });
    } catch {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [id, page, statusFilter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:flex-row sm:items-center">
        <div>
          <Link
            to={`/dashboard/news-sources/${id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B132B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {source?.name || "Source"}
          </Link>
          <div className="mt-2 flex items-center gap-2">
            <History className="h-5 w-5 text-blue-700" />
            <h1 className="font-serif text-2xl font-bold text-[#0B132B]">
              Fetch Execution History
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Audit scheduled and manual ingestion attempts, duplicate skips, and
            retry outcomes.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="success">Success</option>
          <option value="partial">Partial</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {loading ? (
          <div className="flex justify-center py-14">
            <LoadingSpinner />
          </div>
        ) : history.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No fetch history logs matched your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-4 py-3">Trigger</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Found / Imported / Skipped</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-5 py-3">Notes / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((row) => (
                  <tr key={row._id}>
                    <td className="px-5 py-3.5 text-slate-700">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3.5 capitalize text-slate-600">
                      {row.triggeredBy}
                      {row.actor?.fullName ? ` (${row.actor.fullName})` : ""}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize ${
                          row.status === "success"
                            ? "bg-emerald-50 text-emerald-700"
                            : row.status === "failed"
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#0B132B]">
                      {row.itemsFound} / {row.itemsImported} /{" "}
                      {row.duplicatesSkipped}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {row.durationMs}ms
                      {row.retryCount > 0 ? ` (${row.retryCount} retries)` : ""}
                    </td>
                    <td className="px-5 py-3.5 text-red-600">
                      {row.errorMessage || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.pages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.pages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default NewsSourceHistoryPage;
