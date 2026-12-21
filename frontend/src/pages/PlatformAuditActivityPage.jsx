import { useCallback, useEffect, useState } from "react";
import { Download, Filter, RotateCcw } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import {
  exportPlatformAuditLogsCsv,
  fetchPlatformAuditLogs,
} from "../services/platformSuperAdminService.js";
import {
  buildAuditPaginationSummary,
  buildPlatformAuditQueryParams,
  DEFAULT_PLATFORM_AUDIT_FILTERS,
  DEFAULT_PLATFORM_AUDIT_SORT,
  formatAuditActionLabel,
  hasActivePlatformAuditFilters,
  PLATFORM_AUDIT_PAGE_SIZES,
  PLATFORM_AUDIT_SORT_OPTIONS,
  validatePlatformAuditFilterDates,
} from "../utils/platformAuditHelpers.js";

const DEFAULT_FILTER_OPTIONS = {
  actions: [
    "organization.status.updated",
    "platform_admin.granted",
    "platform_admin.revoked",
  ],
  actors: [],
  hasBootstrap: false,
  organizations: [],
};

const STATUS_BADGE_CLASSES = {
  completed: "bg-emerald-50 text-emerald-800",
  failed: "bg-rose-50 text-rose-800",
  started: "bg-amber-50 text-amber-800",
};

const PlatformAuditActivityPage = () => {
  const [records, setRecords] = useState([]);
  const [filterOptions, setFilterOptions] = useState(DEFAULT_FILTER_OPTIONS);
  const [draftFilters, setDraftFilters] = useState(DEFAULT_PLATFORM_AUDIT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(
    DEFAULT_PLATFORM_AUDIT_FILTERS
  );
  const [sort, setSort] = useState(DEFAULT_PLATFORM_AUDIT_SORT);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    pages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [exportFeedback, setExportFeedback] = useState({
    type: "",
    message: "",
  });

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = buildPlatformAuditQueryParams({
        filters: appliedFilters,
        sort,
        page: pagination.page,
        limit: pagination.limit,
        includePagination: true,
      });
      const response = await fetchPlatformAuditLogs(params);
      const data = response?.data || {};
      setRecords(data.records || []);
      setPagination((current) => ({
        ...current,
        ...(data.pagination || {}),
      }));
      if (data.filterOptions) {
        setFilterOptions({
          ...DEFAULT_FILTER_OPTIONS,
          ...data.filterOptions,
        });
      }
    } catch (loadError) {
      setError(loadError?.message || "Unable to load platform audit activity.");
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, pagination.limit, pagination.page, sort]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const handleApplyFilters = (event) => {
    event.preventDefault();
    setExportFeedback({ type: "", message: "" });
    const dateError = validatePlatformAuditFilterDates(draftFilters);
    if (dateError) {
      setError(dateError);
      return;
    }
    setError("");
    setPagination((current) => ({ ...current, page: 1 }));
    setAppliedFilters({
      ...draftFilters,
      search: String(draftFilters.search || "").trim(),
    });
  };

  const handleClearFilters = () => {
    setError("");
    setExportFeedback({ type: "", message: "" });
    setDraftFilters(DEFAULT_PLATFORM_AUDIT_FILTERS);
    setAppliedFilters(DEFAULT_PLATFORM_AUDIT_FILTERS);
    setSort(DEFAULT_PLATFORM_AUDIT_SORT);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setExportFeedback({ type: "", message: "" });
    try {
      const params = buildPlatformAuditQueryParams({
        filters: appliedFilters,
        sort,
        includePagination: false,
      });
      const csvBlob = await exportPlatformAuditLogsCsv(params);
      const blob =
        csvBlob instanceof Blob
          ? csvBlob
          : new Blob([csvBlob || ""], { type: "text/csv;charset=utf-8;" });
      const filename = `platform-audit-history-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;

      if (typeof window !== "undefined" && window.URL?.createObjectURL) {
        const objectUrl = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(objectUrl);
      }

      setExportFeedback({
        type: "success",
        message: "Audit history CSV exported successfully.",
      });
    } catch (exportError) {
      setExportFeedback({
        type: "error",
        message: exportError?.message || "Unable to export audit history CSV.",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleSortByChange = (event) => {
    const nextSortBy = event.target.value;
    setPagination((current) => ({ ...current, page: 1 }));
    setSort((current) => ({ ...current, sortBy: nextSortBy }));
  };

  const handleSortOrderChange = (event) => {
    const nextSortOrder = event.target.value;
    setPagination((current) => ({ ...current, page: 1 }));
    setSort((current) => ({ ...current, sortOrder: nextSortOrder }));
  };

  const handleLimitChange = (event) => {
    const nextLimit = Number.parseInt(event.target.value, 10) || 20;
    setPagination((current) => ({ ...current, page: 1, limit: nextLimit }));
  };

  const activeFiltersPresent = hasActivePlatformAuditFilters(appliedFilters);
  const summaryText = buildAuditPaginationSummary({
    page: pagination.page,
    limit: pagination.limit,
    total: pagination.total,
    countOnPage: records.length,
  });

  return (
    <section>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Platform operations
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold">
            Audit activity
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Immutable record of platform-level access changes and organization status transitions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadActivity}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exporting ? "Exporting CSV..." : "Export CSV"}
          </button>
        </div>
      </header>

      <form
        onSubmit={handleApplyFilters}
        aria-label="Filter platform audit activity"
        className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="audit-date-from"
              className="block text-xs font-semibold text-slate-700"
            >
              Date From
            </label>
            <input
              id="audit-date-from"
              type="date"
              value={draftFilters.dateFrom}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  dateFrom: event.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="audit-date-to"
              className="block text-xs font-semibold text-slate-700"
            >
              Date To
            </label>
            <input
              id="audit-date-to"
              type="date"
              value={draftFilters.dateTo}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  dateTo: event.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="audit-actor"
              className="block text-xs font-semibold text-slate-700"
            >
              Platform Admin / Actor
            </label>
            <select
              id="audit-actor"
              value={draftFilters.actorId}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  actorId: event.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All actors</option>
              {filterOptions.hasBootstrap && (
                <option value="bootstrap">CLI bootstrap</option>
              )}
              {filterOptions.actors.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.fullName} ({actor.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="audit-action"
              className="block text-xs font-semibold text-slate-700"
            >
              Action Type
            </label>
            <select
              id="audit-action"
              value={draftFilters.action}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  action: event.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All actions</option>
              {filterOptions.actions.map((action) => (
                <option key={action} value={action}>
                  {formatAuditActionLabel(action)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="audit-organization"
              className="block text-xs font-semibold text-slate-700"
            >
              Target Organization
            </label>
            <select
              id="audit-organization"
              value={draftFilters.organizationId}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  organizationId: event.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All organizations</option>
              {filterOptions.organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="audit-search"
              className="block text-xs font-semibold text-slate-700"
            >
              Search Keyword
            </label>
            <input
              id="audit-search"
              type="search"
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  search: event.target.value,
                }))
              }
              placeholder="Search actor, org, email, status, or action"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="audit-sort-by" className="text-xs font-semibold text-slate-600">
              Sort by
            </label>
            <select
              id="audit-sort-by"
              value={sort.sortBy}
              onChange={handleSortByChange}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              {PLATFORM_AUDIT_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <label htmlFor="audit-sort-order" className="sr-only">
              Sort order
            </label>
            <select
              id="audit-sort-order"
              value={sort.sortOrder}
              onChange={handleSortOrderChange}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="desc">Newest / Descending</option>
              <option value="asc">Oldest / Ascending</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Filters
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Apply Filters
            </button>
          </div>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}

      {exportFeedback.message && (
        <p
          role={exportFeedback.type === "error" ? "alert" : "status"}
          className={`mb-4 rounded-lg border p-3 text-sm ${
            exportFeedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {exportFeedback.message}
        </p>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>{summaryText}</span>
        <div className="flex items-center gap-2">
          <label htmlFor="audit-page-size">Rows per page</label>
          <select
            id="audit-page-size"
            value={pagination.limit}
            onChange={handleLimitChange}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            {PLATFORM_AUDIT_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading audit activity..." />
        </div>
      ) : records.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          {activeFiltersPresent
            ? "No audit records match the selected filters."
            : "No platform-level actions have been recorded yet."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Target & details</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((entry) => {
                const badgeClass =
                  STATUS_BADGE_CLASSES[entry.status] || "bg-slate-100 text-slate-700";
                const actorName =
                  entry.actor?.fullName ||
                  (entry.source === "bootstrap" ? "CLI bootstrap" : "Unknown account");
                const actorEmail = entry.actor?.email || "No actor account";
                const orgDisplay =
                  entry.targetOrganization?.name ||
                  entry.details?.organizationName ||
                  "";

                return (
                  <tr key={entry.id}>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-semibold text-slate-900">
                        {formatAuditActionLabel(entry.action)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Source: {entry.source}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-medium text-slate-900">{actorName}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{actorEmail}</p>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-600">
                      <p className="font-medium text-slate-800">
                        {orgDisplay || entry.details?.email || entry.targetType}
                      </p>
                      {entry.details?.fromStatus && entry.details?.toStatus && (
                        <p className="mt-0.5">
                          {entry.details.fromStatus} → {entry.details.toStatus}
                        </p>
                      )}
                      {entry.failureReason && (
                        <p className="mt-0.5 text-rose-700">{entry.failureReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass}`}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate-500">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && pagination.pages > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-slate-600">
            Page {pagination.page} of {pagination.pages} · {pagination.total} record
            {pagination.total === 1 ? "" : "s"}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() =>
                setPagination((current) => ({ ...current, page: current.page - 1 }))
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.pages}
              onClick={() =>
                setPagination((current) => ({ ...current, page: current.page + 1 }))
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default PlatformAuditActivityPage;
