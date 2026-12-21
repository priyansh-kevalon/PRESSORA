import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  Layers,
  MapPin,
  Plus,
  Search,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchNewspapers } from "../services/newspaperService.js";
import {
  deleteOrArchiveEdition,
  duplicateEdition,
  fetchEditions,
} from "../services/editionService.js";
import { fetchIndiaStates, fetchIndiaDistricts, fetchLanguages } from "../services/metaService.js";
import {
  buildEditionListParams,
  extractEditionsListResponse,
  formatEditionCoverageDisplay,
} from "../utils/bharatMeta.js";
import { hasRolePermission, PERMISSIONS } from "../utils/permissions.js";

const STATUS_BADGE = {
  Draft: "bg-slate-100 text-slate-700 border-slate-200",
  "In Progress": "bg-sky-50 text-sky-800 border-sky-200",
  "Ready for Review": "bg-amber-50 text-amber-800 border-amber-200",
  Approved: "bg-indigo-50 text-indigo-800 border-indigo-200",
  Scheduled: "bg-purple-50 text-purple-800 border-purple-200",
  Published: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Archived: "bg-slate-100 text-slate-500 border-slate-200",
};

const EDITION_STATUSES = [
  "Draft",
  "In Progress",
  "Ready for Review",
  "Approved",
  "Scheduled",
  "Published",
  "Archived",
];

const EditionsPage = () => {
  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const canManageEditions = hasRolePermission(
    activeRole,
    PERMISSIONS.EDITIONS_MANAGE
  );
  const canDesignPages =
    hasRolePermission(activeRole, PERMISSIONS.EDITIONS_MANAGE) ||
    hasRolePermission(activeRole, PERMISSIONS.ASSIGNED_PAGES_MANAGE);
  const canApproveEditions = hasRolePermission(
    activeRole,
    PERMISSIONS.EDITIONS_APPROVE
  );

  const [editions, setEditions] = useState([]);
  const [newspapers, setNewspapers] = useState([]);
  const [stats, setStats] = useState({
    totalEditions: 0,
    draftEditions: 0,
    scheduledEditions: 0,
    publishedEditions: 0,
    languages: [],
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [newspaperFilter, setNewspaperFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [statesMeta, setStatesMeta] = useState([]);
  const [districtsMeta, setDistrictsMeta] = useState([]);
  const [languagesMeta, setLanguagesMeta] = useState([]);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [archiveTarget, setArchiveTarget] = useState(null);

  const loadData = useCallback(async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [edRes, npRes] = await Promise.all([
        fetchEditions(
          buildEditionListParams({
            search,
            newspaperId: newspaperFilter,
            status: statusFilter,
            language: languageFilter,
            state: stateFilter,
            district: districtFilter,
            page,
            limit: 10,
          })
        ),
        fetchNewspapers({ limit: 50 }),
      ]);
      const parsed = extractEditionsListResponse(edRes);
      setEditions(parsed.editions);
      setStats(parsed.stats);
      setPagination(parsed.pagination);
      setNewspapers(npRes?.data?.newspapers || []);
    } catch (err) {
      setError(err.message || "Failed to load editions.");
    } finally {
      setLoading(false);
    }
  }, [orgId, search, newspaperFilter, statusFilter, languageFilter, stateFilter, districtFilter, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!orgId) return;
    let active = true;
    Promise.all([fetchIndiaStates(), fetchLanguages()])
      .then(([statesRes, languagesRes]) => {
        if (!active) return;
        setStatesMeta(statesRes?.data?.states || []);
        setLanguagesMeta(languagesRes?.data?.languages || []);
      })
      .catch(() => {
        if (!active) return;
        setStatesMeta([]);
        setLanguagesMeta([]);
      });
    return () => {
      active = false;
    };
  }, [orgId]);

  useEffect(() => {
    if (!stateFilter) {
      setDistrictsMeta([]);
      return;
    }
    const matchedState = statesMeta.find(
      (s) => s.name === stateFilter || s.code === stateFilter
    );
    const stateCode = matchedState?.code || stateFilter;
    let active = true;
    fetchIndiaDistricts(stateCode)
      .then((res) => {
        if (active) setDistrictsMeta(res?.data?.districts || []);
      })
      .catch(() => {
        if (active) setDistrictsMeta([]);
      });
    return () => {
      active = false;
    };
  }, [stateFilter, statesMeta]);

  const handleDuplicate = async (edition) => {
    setBusyId(edition.id);
    setError("");
    setBanner("");
    try {
      const res = await duplicateEdition(edition.id);
      const copy = res?.data?.edition;
      setBanner(
        `Duplicated "${edition.name}" as "${copy?.name}" (${copy?.editionCode}).`
      );
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to duplicate edition.");
    } finally {
      setBusyId("");
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setBusyId(archiveTarget.id);
    setError("");
    setBanner("");
    try {
      await deleteOrArchiveEdition(archiveTarget.id);
      setBanner(`Archived edition "${archiveTarget.name}".`);
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to archive edition.");
      setArchiveTarget(null);
    } finally {
      setBusyId("");
    }
  };

  if (!orgId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <Layers className="mx-auto h-9 w-9 text-slate-300" />
        <h1 className="mt-3 font-serif text-2xl font-bold text-[#0B132B]">
          Editions Management
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Create or join an organization to assemble newspaper editions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold tracking-wider text-blue-700 uppercase">
            Issue & Print Assembly
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[#0B132B]">
            Editions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Schedule regional and daily newspaper editions, organize approved articles, and track publication readiness in{" "}
            <span className="font-semibold text-[#0B132B]">
              {activeOrganization?.name}
            </span>
            .
          </p>
        </div>

        {canManageEditions && (
          <Link
            to="/dashboard/editions/create"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
          >
            <Plus className="h-4 w-4 text-blue-400" />
            <span>Create Edition</span>
          </Link>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Editions",
            value: stats.totalEditions ?? 0,
            icon: Layers,
            accent: "bg-slate-100 text-[#0B132B]",
          },
          {
            label: "Draft Editions",
            value: stats.draftEditions ?? 0,
            icon: FileText,
            accent: "bg-amber-50 text-amber-700",
          },
          {
            label: "Scheduled Editions",
            value: stats.scheduledEditions ?? 0,
            icon: Calendar,
            accent: "bg-purple-50 text-purple-700",
          },
          {
            label: "Published Editions",
            value: stats.publishedEditions ?? 0,
            icon: CheckCircle2,
            accent: "bg-emerald-50 text-emerald-700",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 font-serif text-3xl font-semibold text-[#0B132B]">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {banner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search edition name, code, region..."
            aria-label="Search editions"
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by newspaper"
          value={newspaperFilter}
          onChange={(e) => {
            setNewspaperFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
        >
          <option value="">All Newspapers</option>
          {newspapers.map((np) => (
            <option key={np.id} value={np.id}>
              {np.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
        >
          <option value="">All Statuses</option>
          {EDITION_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by language"
          value={languageFilter}
          onChange={(e) => {
            setLanguageFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
        >
          <option value="">All Languages</option>
          {Array.from(
            new Set([
              ...(stats.languages || []),
              ...languagesMeta.map((l) => l.name).filter(Boolean),
            ])
          )
            .sort()
            .map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
        </select>

        <select
          aria-label="Filter by state"
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setDistrictFilter("");
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
        >
          <option value="">All States / UTs</option>
          {statesMeta.map((st) => (
            <option key={st.code} value={st.name}>
              {st.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by district"
          value={districtFilter}
          disabled={!stateFilter}
          onChange={(e) => {
            setDistrictFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B] disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">
            {stateFilter ? "All Districts" : "Select State First"}
          </option>
          {districtsMeta.map((dist) => (
            <option key={dist.code || dist.name} value={dist.name}>
              {dist.name}
            </option>
          ))}
        </select>
      </div>

      {/* Editions Table */}
      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading editions..." />
        </div>
      ) : editions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Layers className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-3 font-serif text-lg font-semibold text-[#0B132B]">
            No editions found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Create an edition linked to an active newspaper to organize articles for publication.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 uppercase">
                <th className="px-4 py-3">Edition</th>
                <th className="px-4 py-3">Newspaper &amp; Language</th>
                <th className="px-4 py-3">Coverage (State / District)</th>
                <th className="px-4 py-3">Date &amp; Timezone</th>
                <th className="px-4 py-3">Articles</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {editions.map((ed) => {
                const canArchiveThis =
                  canManageEditions &&
                  ed.status !== "Archived" &&
                  (!["Approved", "Published"].includes(ed.status) ||
                    canApproveEditions);

                return (
                  <tr key={ed.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/dashboard/editions/${ed.id}`}
                        className="font-semibold text-[#0B132B] hover:text-blue-700"
                      >
                        {ed.name}
                      </Link>
                      <p className="font-mono text-[11px] text-slate-500">
                        {ed.editionCode} · {ed.pageCount} pages
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-700">
                      {ed.newspaper?.name || "—"}
                      <p className="text-[11px] text-slate-500">
                        {ed.language || "English"}
                        {ed.languageCode ? (
                          <span className="ml-1 font-mono uppercase text-slate-400">
                            ({ed.languageCode})
                          </span>
                        ) : null}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <p className="inline-flex items-center gap-1 font-medium text-[#0B132B]">
                        <MapPin className="h-3 w-3 shrink-0 text-[#2A9D8F]" />
                        <span>{formatEditionCoverageDisplay(ed)}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ed.region || "National"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <p className="font-mono">
                        {new Date(ed.publicationDate).toLocaleDateString()}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ed.timezone}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#0B132B]">
                      {ed.articleCount ?? 0}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE[ed.status] || STATUS_BADGE.Draft
                        }`}
                      >
                        {ed.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/dashboard/editions/${ed.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#132043]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Open</span>
                        </Link>
                        {canDesignPages && (
                          <button
                            type="button"
                            disabled={busyId === ed.id}
                            onClick={() => handleDuplicate(ed)}
                            title="Duplicate Edition"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Duplicate</span>
                          </button>
                        )}
                        {canArchiveThis && (
                          <button
                            type="button"
                            disabled={busyId === ed.id}
                            onClick={() => setArchiveTarget(ed)}
                            title="Archive Edition"
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Archive className="h-3 w-3" />
                            <span>Archive</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
            total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() =>
                setPage((p) => Math.min(p + 1, pagination.totalPages))
              }
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Edition"
        message={
          archiveTarget
            ? `Archive edition "${archiveTarget.name}" (${archiveTarget.editionCode})?`
            : ""
        }
        confirmLabel="Archive Edition"
        destructive
        loading={Boolean(busyId)}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
      />
    </div>
  );
};

export default EditionsPage;
