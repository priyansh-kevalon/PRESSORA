import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  History,
  MapPin,
  Newspaper,
  Play,
  Plus,
  RefreshCw,
  Rss,
  Search,
  ShieldCheck,
  Trash2,
  Wifi,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import NewsSourceFormModal from "../components/dashboard/NewsSourceFormModal.jsx";
import ReliabilityModal from "../components/dashboard/ReliabilityModal.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchIndiaDistricts,
  fetchIndiaStates,
  fetchLanguages,
} from "../services/metaService.js";
import {
  createNewsSource,
  deleteNewsSource,
  fetchNewsSourceNow,
  fetchNewsSources,
  fetchNewsSourcesStats,
  testNewsSourceConnection,
  updateNewsSource,
  verifyNewsSourceReliability,
} from "../services/newsSourceService.js";
import {
  FALLBACK_LANGUAGES,
  buildNewsSourcesQueryParams,
  deriveSourceGeoContext,
  filterNewsSourcesByBharatMeta,
  languageLabel,
  resolveSourceLanguageInfo,
} from "../utils/bharatMeta.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const RELIABILITY_BADGES = {
  trusted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  unreliable: "bg-red-50 text-red-700 border-red-200",
};

const FETCH_STATUS_BADGES = {
  idle: "bg-slate-100 text-slate-600 border-slate-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  partial: "bg-amber-50 text-amber-700 border-amber-200",
  failed: "bg-red-50 text-red-700 border-red-200",
};

const formatRelativeDate = (dateVal) => {
  if (!dateVal) return "Never";
  return new Date(dateVal).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const NewsSourcesPage = () => {
  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const canManage = hasRolePermission(activeRole, PERMISSIONS.SOURCES_MANAGE);
  const canDelete = hasRolePermission(activeRole, PERMISSIONS.SOURCES_DELETE);
  const canFetch = hasRolePermission(activeRole, PERMISSIONS.SOURCES_FETCH);
  const canVerify = hasRolePermission(activeRole, PERMISSIONS.SOURCES_VERIFY);
  const canImport = hasRolePermission(activeRole, PERMISSIONS.NEWS_IMPORT);

  const [stats, setStats] = useState(null);
  const [sources, setSources] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const [filters, setFilters] = useState({
    search: "",
    sourceType: "",
    reliabilityRating: "",
    isActive: "",
    page: 1,
  });
  const [bharatFilters, setBharatFilters] = useState({
    language: "",
    state: "",
    district: "",
  });
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingSource, setEditingSource] = useState(null);
  const [verifyingSource, setVerifyingSource] = useState(null);
  const [modalError, setModalError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busySourceId, setBusySourceId] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchIndiaStates(), fetchLanguages()]).then(
      ([statesRes, langRes]) => {
        if (!active) return;
        const loadedStates = statesRes.value?.data?.states;
        if (Array.isArray(loadedStates) && loadedStates.length > 0) {
          setStates(loadedStates);
        }
        const loadedLanguages = langRes.value?.data?.languages;
        if (Array.isArray(loadedLanguages) && loadedLanguages.length > 0) {
          setLanguages(loadedLanguages);
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const code = bharatFilters.state.trim();
    if (!code) {
      setDistricts([]);
      return;
    }
    let active = true;
    fetchIndiaDistricts(code)
      .then((res) => {
        if (active) setDistricts(res?.data?.districts || []);
      })
      .catch(() => {
        if (active) setDistricts([]);
      });
    return () => {
      active = false;
    };
  }, [bharatFilters.state]);

  const hasClientBharatFilter = Boolean(
    bharatFilters.language || bharatFilters.state || bharatFilters.district
  );

  const loadData = useCallback(async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const queryParams = buildNewsSourcesQueryParams({
        ...filters,
        page: hasClientBharatFilter ? 1 : filters.page,
        limit: hasClientBharatFilter ? 50 : 10,
      });
      const [statsRes, listRes] = await Promise.all([
        fetchNewsSourcesStats(),
        fetchNewsSources(queryParams),
      ]);
      setStats(statsRes?.data?.stats || null);
      setSources(listRes?.data?.sources || []);
      setPagination(listRes?.data?.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || "Unable to load news sources.",
      });
    } finally {
      setLoading(false);
    }
  }, [orgId, filters, hasClientBharatFilter]);

  const visibleSources = useMemo(
    () =>
      filterNewsSourcesByBharatMeta(sources, bharatFilters, languages),
    [sources, bharatFilters, languages]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSource = async (payload) => {
    setSubmitting(true);
    setModalError("");
    try {
      if (editingSource) {
        await updateNewsSource(editingSource._id, payload);
        setFeedback({ type: "success", message: `Updated "${payload.name}".` });
      } else {
        await createNewsSource(payload);
        setFeedback({ type: "success", message: `Added source "${payload.name}".` });
      }
      setShowFormModal(false);
      setEditingSource(null);
      await loadData();
    } catch (err) {
      setModalError(
        err?.message || "Failed to save news source."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyReliability = async (payload) => {
    if (!verifyingSource) return;
    setSubmitting(true);
    setModalError("");
    try {
      await verifyNewsSourceReliability(verifyingSource._id, payload);
      setFeedback({
        type: "success",
        message: `Updated reliability for "${verifyingSource.name}" to ${payload.reliabilityRating}.`,
      });
      setVerifyingSource(null);
      await loadData();
    } catch (err) {
      setModalError(
        err?.message || "Failed to update reliability status."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestConnection = async (source) => {
    setBusySourceId(source._id);
    setFeedback({ type: "", message: "" });
    try {
      const res = await testNewsSourceConnection(source._id);
      const preview = res?.data?.preview;
      setFeedback({
        type: "success",
        message: `Connection OK for "${source.name}" (${preview?.itemCount || 0} feed items found in ${preview?.durationMs || 0}ms).`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err?.message ||
          `Connection test failed for "${source.name}".`,
      });
      await loadData();
    } finally {
      setBusySourceId("");
    }
  };

  const handleFetchNow = async (source) => {
    setBusySourceId(source._id);
    setFeedback({ type: "", message: "" });
    try {
      const res = await fetchNewsSourceNow(source._id);
      setFeedback({
        type: "success",
        message: res?.message || `Fetched feed items from "${source.name}".`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err?.message || `Failed to fetch "${source.name}".`,
      });
      await loadData();
    } finally {
      setBusySourceId("");
    }
  };

  const handleToggleAutoFetch = async (source) => {
    setBusySourceId(source._id);
    try {
      await updateNewsSource(source._id, {
        autoFetchEnabled: !source.autoFetchEnabled,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || "Failed to toggle auto-fetch.",
      });
    } finally {
      setBusySourceId("");
    }
  };

  const handleDeleteSource = async (source) => {
    if (
      !window.confirm(
        `Remove source "${source.name}"? Collected news items will remain preserved for editorial review.`
      )
    ) {
      return;
    }
    setBusySourceId(source._id);
    try {
      await deleteNewsSource(source._id);
      setFeedback({
        type: "success",
        message: `Removed source "${source.name}".`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || "Failed to delete source.",
      });
    } finally {
      setBusySourceId("");
    }
  };

  if (!orgId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Select an active organization to manage news sources.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:flex-row lg:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            <Rss className="h-3.5 w-3.5" />
            Phase 9 · News Ingestion Engine
          </span>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B]">
            News Sources &amp; RSS Automation
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage verified RSS/Atom feeds, government wires, reliability audits,
            and scheduled collection for {activeOrganization?.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/dashboard/collected-news"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
          >
            <Newspaper className="h-4 w-4 text-blue-700" />
            Collected News
          </Link>

          {canImport && (
            <Link
              to="/dashboard/news-import"
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-800 transition hover:bg-blue-100"
            >
              <Download className="h-4 w-4" />
              Import URL / Manual
            </Link>
          )}

          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingSource(null);
                setModalError("");
                setShowFormModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
            >
              <Plus className="h-4 w-4" />
              Add News Source
            </button>
          )}
        </div>
      </div>

      {feedback.message && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback({ type: "", message: "" })}
            className="underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          {
            label: "Total Sources",
            value: stats?.totalSources ?? 0,
            icon: Rss,
            accent: "text-[#0B132B]",
          },
          {
            label: "Active Sources",
            value: stats?.activeSources ?? 0,
            icon: CheckCircle2,
            accent: "text-emerald-700",
          },
          {
            label: "RSS / Atom Feeds",
            value: stats?.rssFeeds ?? 0,
            icon: Wifi,
            accent: "text-blue-700",
          },
          {
            label: "Collected Items",
            value: stats?.totalCollectedNews ?? 0,
            icon: Newspaper,
            accent: "text-indigo-700",
          },
          {
            label: "Failed Fetches",
            value: stats?.failedFetches ?? 0,
            icon: AlertCircle,
            accent: "text-red-600",
          },
          {
            label: "Pending Verification",
            value: stats?.pendingVerification ?? 0,
            icon: Clock,
            accent: "text-amber-600",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>{card.label}</span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <p className="mt-2 font-serif text-2xl font-bold text-[#0B132B]">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                search: e.target.value,
                page: 1,
              }))
            }
            placeholder="Search sources by name, URL, category, city..."
            className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>

        <select
          value={filters.sourceType}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              sourceType: e.target.value,
              page: 1,
            }))
          }
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Source Types</option>
          <option value="rss">RSS Feed</option>
          <option value="atom">Atom Feed</option>
          <option value="government">Government Official</option>
          <option value="trusted_website">Trusted Website</option>
          <option value="local">Local Source</option>
          <option value="manual_url">Manual URL</option>
          <option value="manual_entry">Manual Entry</option>
        </select>

        <select
          value={filters.reliabilityRating}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              reliabilityRating: e.target.value,
              page: 1,
            }))
          }
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Reliability Ratings</option>
          <option value="trusted">Trusted</option>
          <option value="pending">Pending Review</option>
          <option value="unreliable">Unreliable</option>
        </select>

        <select
          value={filters.isActive}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              isActive: e.target.value,
              page: 1,
            }))
          }
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
        >
          <option value="">Active &amp; Paused</option>
          <option value="true">Active Only</option>
          <option value="false">Inactive Only</option>
        </select>

        <select
          aria-label="Filter sources by language"
          value={bharatFilters.language}
          onChange={(e) =>
            setBharatFilters((prev) => ({
              ...prev,
              language: e.target.value,
            }))
          }
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Languages</option>
          {languages.map((lang) => (
            <option key={lang.code || lang.name} value={lang.name}>
              {languageLabel(lang)}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter sources by state"
          value={bharatFilters.state}
          onChange={(e) =>
            setBharatFilters((prev) => ({
              ...prev,
              state: e.target.value,
              district: "",
            }))
          }
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
        >
          <option value="">All States / UTs</option>
          {states.map((st) => (
            <option key={st.code} value={st.code}>
              {st.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter sources by district"
          value={bharatFilters.district}
          disabled={!bharatFilters.state}
          onChange={(e) =>
            setBharatFilters((prev) => ({
              ...prev,
              district: e.target.value,
            }))
          }
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
        >
          <option value="">
            {bharatFilters.state ? "All Districts" : "Select State First"}
          </option>
          {districts.map((dist) => (
            <option key={dist.code || dist.name} value={dist.name}>
              {dist.name}
            </option>
          ))}
        </select>

        {hasClientBharatFilter && (
          <button
            type="button"
            onClick={() =>
              setBharatFilters({ language: "", state: "", district: "" })
            }
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Reset Geo / Language
          </button>
        )}
      </div>

      {/* Sources List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {loading ? (
          <div className="flex justify-center py-14">
            <LoadingSpinner />
          </div>
        ) : visibleSources.length === 0 ? (
          <div className="p-10 text-center">
            <Rss className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 font-serif text-lg font-semibold text-[#0B132B]">
              No news sources found
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {hasClientBharatFilter
                ? "No sources matched the selected language or regional filters."
                : "Add an RSS/Atom feed or regional wire to begin automated news collection."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Source</th>
                  <th className="px-4 py-3.5">Beat / Lang / Coverage</th>
                  <th className="px-4 py-3.5">Reliability</th>
                  <th className="px-4 py-3.5">Schedule</th>
                  <th className="px-4 py-3.5">Last Fetch</th>
                  <th className="px-4 py-3.5">Collected</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleSources.map((src) => {
                  const isBusy = busySourceId === src._id;
                  const langInfo = resolveSourceLanguageInfo(src.language, languages);
                  const geo = deriveSourceGeoContext(src);
                  return (
                    <tr key={src._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/dashboard/news-sources/${src._id}`}
                              className="font-semibold text-[#0B132B] hover:text-blue-700"
                            >
                              {src.name}
                            </Link>
                            {!src.isActive && (
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                Inactive
                              </span>
                            )}
                          </div>
                          <span className="mt-0.5 text-[11px] uppercase tracking-wide text-slate-400">
                            {src.sourceType.replace("_", " ")}
                          </span>
                          {(src.feedUrl || src.websiteUrl) && (
                            <span className="mt-0.5 max-w-xs truncate text-[11px] text-slate-500">
                              {src.feedUrl || src.websiteUrl}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-medium text-slate-800">
                          {src.category}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-slate-600">
                          <span>{langInfo.name}</span>
                          {langInfo.code && (
                            <span className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] uppercase text-slate-500">
                              {langInfo.code}
                            </span>
                          )}
                        </div>
                        {geo.coverageSummary && (
                          <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                            <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                            <span className="truncate max-w-[200px]" title={geo.coverageSummary}>
                              {geo.coverageSummary}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            RELIABILITY_BADGES[src.reliabilityRating] ||
                            RELIABILITY_BADGES.pending
                          }`}
                        >
                          {src.reliabilityRating}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-700">
                            Every {src.fetchIntervalMinutes}m
                          </span>
                          {canManage && src.feedUrl && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleAutoFetch(src)}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                src.autoFetchEnabled
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {src.autoFetchEnabled ? "Auto ON" : "Auto OFF"}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                            FETCH_STATUS_BADGES[src.lastFetchStatus] ||
                            FETCH_STATUS_BADGES.idle
                          }`}
                        >
                          {src.lastFetchStatus}
                        </span>
                        <div className="mt-1 text-[11px] text-slate-500">
                          {formatRelativeDate(src.lastFetchAt)}
                        </div>
                        {src.lastError && (
                          <div
                            title={src.lastError}
                            className="mt-0.5 max-w-[180px] truncate text-[10px] text-red-600"
                          >
                            {src.lastError}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4 font-semibold text-[#0B132B]">
                        {src.totalCollectedCount ?? 0}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {canFetch && src.feedUrl && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Test Connection"
                                onClick={() => handleTestConnection(src)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#0B132B] disabled:opacity-40"
                              >
                                <Wifi className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Fetch Now"
                                onClick={() => handleFetchNow(src)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                              >
                                {isBusy ? (
                                  <RefreshCw className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Play className="h-3 w-3" />
                                )}
                                Fetch Now
                              </button>
                            </>
                          )}

                          {canVerify && (
                            <button
                              type="button"
                              title="Verify Reliability"
                              onClick={() => {
                                setModalError("");
                                setVerifyingSource(src);
                              }}
                              className="rounded-lg border border-slate-200 p-1.5 text-emerald-700 hover:bg-emerald-50"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <Link
                            to={`/dashboard/news-sources/${src._id}/history`}
                            title="Fetch History"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <History className="h-3.5 w-3.5" />
                          </Link>

                          <Link
                            to={`/dashboard/news-sources/${src._id}`}
                            title="Source Details"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>

                          {canManage && (
                            <button
                              type="button"
                              title="Edit Source"
                              onClick={() => {
                                setModalError("");
                                setEditingSource(src);
                                setShowFormModal(true);
                              }}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              disabled={isBusy}
                              title="Delete Source"
                              onClick={() => handleDeleteSource(src)}
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
        {pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.pages} ({pagination.total}{" "}
              sources)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() =>
                  setFilters((p) => ({ ...p, page: Math.max(1, p.page - 1) }))
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.pages}
                onClick={() =>
                  setFilters((p) => ({ ...p, page: p.page + 1 }))
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Recent Collection Activity */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-700" />
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
              Recent Collection Activity
            </h2>
          </div>
          <Link
            to="/dashboard/collected-news"
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Browse All Collected News →
          </Link>
        </div>

        {!stats?.recentFetchActivity?.length ? (
          <p className="mt-3 text-xs text-slate-500">
            No feed fetch runs recorded yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {stats.recentFetchActivity.map((log) => (
              <div
                key={log._id}
                className="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-semibold text-[#0B132B]">
                    {log.source?.name || "Deleted Source"}
                  </span>{" "}
                  <span className="text-slate-500">
                    ({log.triggeredBy}) · {log.itemsImported} imported,{" "}
                    {log.duplicatesSkipped} skipped
                  </span>
                  {log.errorMessage && (
                    <p className="mt-0.5 text-[11px] text-red-600">
                      {log.errorMessage}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      FETCH_STATUS_BADGES[log.status] ||
                      FETCH_STATUS_BADGES.idle
                    }`}
                  >
                    {log.status}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {formatRelativeDate(log.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {showFormModal && (
        <NewsSourceFormModal
          initialSource={editingSource}
          submitting={submitting}
          error={modalError}
          onClose={() => {
            setShowFormModal(false);
            setEditingSource(null);
          }}
          onSubmit={handleSaveSource}
        />
      )}

      {verifyingSource && (
        <ReliabilityModal
          source={verifyingSource}
          submitting={submitting}
          error={modalError}
          onClose={() => setVerifyingSource(null)}
          onSubmit={handleVerifyReliability}
        />
      )}
    </div>
  );
};

export default NewsSourcesPage;
