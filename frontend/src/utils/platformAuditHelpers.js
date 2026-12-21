export const DEFAULT_PLATFORM_AUDIT_FILTERS = Object.freeze({
  dateFrom: "",
  dateTo: "",
  actorId: "",
  action: "",
  organizationId: "",
  search: "",
});

export const DEFAULT_PLATFORM_AUDIT_SORT = Object.freeze({
  sortBy: "createdAt",
  sortOrder: "desc",
});

export const PLATFORM_AUDIT_SORT_OPTIONS = Object.freeze([
  { value: "createdAt", label: "Timestamp" },
  { value: "action", label: "Action type" },
  { value: "status", label: "Status" },
  { value: "source", label: "Source" },
  { value: "targetType", label: "Target type" },
]);

export const PLATFORM_AUDIT_PAGE_SIZES = Object.freeze([10, 20, 50, 100]);

export const formatAuditActionLabel = (action = "") =>
  String(action || "").replaceAll(".", " ");

export const validatePlatformAuditFilterDates = (filters = {}) => {
  const from = String(filters.dateFrom || "").trim();
  const to = String(filters.dateTo || "").trim();
  if (from && to && from > to) {
    return "Date From must be on or before Date To.";
  }
  return "";
};

export const buildPlatformAuditQueryParams = ({
  filters = DEFAULT_PLATFORM_AUDIT_FILTERS,
  sort = DEFAULT_PLATFORM_AUDIT_SORT,
  page = 1,
  limit = 20,
  includePagination = true,
} = {}) => {
  const params = {};

  if (filters.dateFrom) params.dateFrom = String(filters.dateFrom).trim();
  if (filters.dateTo) params.dateTo = String(filters.dateTo).trim();
  if (filters.actorId) params.actorId = String(filters.actorId).trim();
  if (filters.action) params.action = String(filters.action).trim();
  if (filters.organizationId) {
    params.organizationId = String(filters.organizationId).trim();
  }
  if (filters.search && String(filters.search).trim()) {
    params.search = String(filters.search).trim();
  }

  params.sortBy = sort.sortBy || DEFAULT_PLATFORM_AUDIT_SORT.sortBy;
  params.sortOrder = sort.sortOrder || DEFAULT_PLATFORM_AUDIT_SORT.sortOrder;

  if (includePagination) {
    params.page = Math.max(Number(page) || 1, 1);
    params.limit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  }

  return params;
};

export const hasActivePlatformAuditFilters = (
  filters = DEFAULT_PLATFORM_AUDIT_FILTERS
) =>
  Boolean(
    filters.dateFrom ||
      filters.dateTo ||
      filters.actorId ||
      filters.action ||
      filters.organizationId ||
      (filters.search && String(filters.search).trim())
  );

export const buildAuditPaginationSummary = ({
  page = 1,
  limit = 20,
  total = 0,
  countOnPage = 0,
} = {}) => {
  if (!total || !countOnPage) {
    return "0 audit records";
  }
  const start = (Math.max(page, 1) - 1) * Math.max(limit, 1) + 1;
  const end = Math.min(start + countOnPage - 1, total);
  return `Showing ${start}-${end} of ${total} audit record${total === 1 ? "" : "s"}`;
};
