import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Archive,
  CheckCircle2,
  Edit3,
  Eye,
  Globe,
  LayoutGrid,
  List,
  Newspaper,
  PauseCircle,
  Plus,
  Search,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import NewspaperFormWizard from "../components/dashboard/NewspaperFormWizard.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  deleteOrArchiveNewspaper,
  fetchNewspapers,
} from "../services/newspaperService.js";
import { hasRolePermission, PERMISSIONS } from "../utils/permissions.js";

const STATUS_BADGE = {
  Active: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Inactive: "bg-amber-50 text-amber-800 border-amber-200",
  Archived: "bg-slate-100 text-slate-600 border-slate-200",
};

const NewspapersPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const canManageNewspapers = hasRolePermission(
    activeRole,
    PERMISSIONS.NEWSPAPERS_MANAGE
  );

  const [newspapers, setNewspapers] = useState([]);
  const [stats, setStats] = useState({
    totalNewspapers: 0,
    activeNewspapers: 0,
    inactiveNewspapers: 0,
    archivedNewspapers: 0,
    languages: [],
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 9,
    totalPages: 1,
  });

  const [viewMode, setViewMode] = useState("cards");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bannerMessage, setBannerMessage] = useState("");

  const [wizardOpen, setWizardOpen] = useState(
    searchParams.get("create") === "1"
  );
  const [editingNewspaper, setEditingNewspaper] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);

  const loadNewspapers = useCallback(async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetchNewspapers({
        search,
        status: statusFilter,
        language: languageFilter,
        page,
        limit: 9,
      });
      setNewspapers(res?.data?.newspapers || []);
      setStats(
        res?.data?.stats || {
          totalNewspapers: 0,
          activeNewspapers: 0,
          inactiveNewspapers: 0,
          archivedNewspapers: 0,
          languages: [],
        }
      );
      setPagination(
        res?.data?.pagination || {
          total: 0,
          page: 1,
          limit: 9,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(err.message || "Failed to load newspapers.");
    } finally {
      setLoading(false);
    }
  }, [orgId, search, statusFilter, languageFilter, page]);

  useEffect(() => {
    loadNewspapers();
  }, [loadNewspapers]);

  useEffect(() => {
    if (searchParams.get("create") === "1" && canManageNewspapers) {
      setEditingNewspaper(null);
      setWizardOpen(true);
      searchParams.delete("create");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, canManageNewspapers]);

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    setError("");
    setBannerMessage("");
    try {
      await deleteOrArchiveNewspaper(archiveTarget.id);
      setBannerMessage(`Archived "${archiveTarget.name}".`);
      setArchiveTarget(null);
      await loadNewspapers();
    } catch (err) {
      setError(err.message || "Failed to archive newspaper.");
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  if (!orgId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <Newspaper className="mx-auto h-9 w-9 text-slate-300" />
        <h1 className="mt-3 font-serif text-2xl font-bold text-[#0B132B]">
          Newspaper Management
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Create or join a newsroom organization first to manage publications.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold tracking-wider text-blue-700 uppercase">
            Publications Registry
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[#0B132B]">
            Newspapers
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage print and digital mastheads, branding, schedules, and sections inside{" "}
            <span className="font-semibold text-[#0B132B]">
              {activeOrganization?.name}
            </span>
            .
          </p>
        </div>

        {canManageNewspapers && (
          <button
            type="button"
            onClick={() => {
              setEditingNewspaper(null);
              setWizardOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
          >
            <Plus className="h-4 w-4 text-blue-400" />
            <span>Create Newspaper</span>
          </button>
        )}
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Newspapers",
            value: stats.totalNewspapers,
            icon: Newspaper,
            accent: "bg-slate-100 text-[#0B132B]",
          },
          {
            label: "Active Newspapers",
            value: stats.activeNewspapers,
            icon: CheckCircle2,
            accent: "bg-emerald-50 text-emerald-700",
          },
          {
            label: "Inactive Newspapers",
            value: stats.inactiveNewspapers,
            icon: PauseCircle,
            accent: "bg-amber-50 text-amber-700",
          },
          {
            label: "Archived Newspapers",
            value: stats.archivedNewspapers,
            icon: Archive,
            accent: "bg-slate-100 text-slate-600",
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

      {bannerMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Search, Filters & View Toggle */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search newspaper name or slug..."
              aria-label="Search newspapers"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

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
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Archived">Archived</option>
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
            {(stats.languages || []).map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex self-end rounded-lg border border-slate-200 bg-slate-50 p-1 lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold ${
              viewMode === "cards"
                ? "bg-white text-[#0B132B] shadow-2xs"
                : "text-slate-500"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold ${
              viewMode === "table"
                ? "bg-white text-[#0B132B] shadow-2xs"
                : "text-slate-500"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading organization newspapers..." />
        </div>
      ) : newspapers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Newspaper className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-3 font-serif text-lg font-semibold text-[#0B132B]">
            No newspapers found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {search || statusFilter || languageFilter
              ? "Try adjusting your search or filter criteria."
              : "Create your first publication masthead to organize editions and sections."}
          </p>
        </div>
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {newspapers.map((np) => (
            <article
              key={np.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:shadow-md"
            >
              <div
                className="relative h-24 px-5 py-4 text-white"
                style={{
                  background: `linear-gradient(135deg, ${np.primaryColor || "#0B132B"}, ${
                    np.secondaryColor || "#1D4ED8"
                  })`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {np.logo ? (
                      <img
                        src={np.logo}
                        alt={np.name}
                        className="h-10 w-10 rounded-lg border border-white/30 bg-white object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-white/10 font-serif text-sm font-bold">
                        {np.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-serif text-lg font-bold">
                        {np.name}
                      </p>
                      <p className="truncate font-mono text-[11px] text-white/80">
                        /{np.slug}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE[np.status] || STATUS_BADGE.Active
                      }`}
                    >
                      {np.status}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                      <Globe className="h-3 w-3" />
                      {np.language}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                      {np.publicationFrequency}
                    </span>
                  </div>

                  <p className="mt-3 line-clamp-2 text-xs text-slate-600">
                    {np.description || "No editorial description provided yet."}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center text-[11px]">
                    <div>
                      <p className="text-slate-500">Editions</p>
                      <p className="font-semibold text-[#0B132B]">
                        {np.editionCount ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Published</p>
                      <p className="font-semibold text-emerald-700">
                        {np.publishedEditionCount ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Categories</p>
                      <p className="font-semibold text-[#0B132B]">
                        {np.categoryCount ?? 0}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <Link
                    to={`/dashboard/newspapers/${np.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#132043]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View Details</span>
                  </Link>

                  {canManageNewspapers && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNewspaper(np);
                          setWizardOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      {np.status !== "Archived" && (
                        <button
                          type="button"
                          onClick={() => setArchiveTarget(np)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Archive</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 uppercase">
                <th className="px-4 py-3">Newspaper</th>
                <th className="px-4 py-3">Language</th>
                <th className="px-4 py-3">Frequency</th>
                <th className="px-4 py-3">Editions</th>
                <th className="px-4 py-3">Categories</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {newspapers.map((np) => (
                <tr key={np.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0B132B]">{np.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      /{np.slug}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{np.language}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {np.publicationFrequency}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#0B132B]">
                    {np.editionCount ?? 0} ({np.publishedEditionCount ?? 0} pub)
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {np.categoryCount ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE[np.status] || STATUS_BADGE.Active
                      }`}
                    >
                      {np.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/dashboard/newspapers/${np.id}`}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#0B132B] hover:bg-slate-100"
                      >
                        Details
                      </Link>
                      {canManageNewspapers && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNewspaper(np);
                              setWizardOpen(true);
                            }}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Edit
                          </button>
                          {np.status !== "Archived" && (
                            <button
                              type="button"
                              onClick={() => setArchiveTarget(np)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Archive
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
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

      <NewspaperFormWizard
        open={wizardOpen}
        initialNewspaper={editingNewspaper}
        onClose={() => {
          setWizardOpen(false);
          setEditingNewspaper(null);
        }}
        onSaved={async (saved) => {
          setBannerMessage(
            editingNewspaper
              ? `Updated "${saved?.name}".`
              : `Created newspaper "${saved?.name}".`
          );
          await loadNewspapers();
        }}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Newspaper"
        message={
          archiveTarget
            ? `Archive "${archiveTarget.name}"? Archived newspapers keep historical editions and articles readable, while preventing new editions from being created under them.`
            : ""
        }
        confirmLabel="Archive Newspaper"
        destructive
        loading={archiving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
      />
    </div>
  );
};

export default NewspapersPage;
