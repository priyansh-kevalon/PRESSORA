import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  Edit3,
  Globe,
  LayoutTemplate,
  MapPin,
  Plus,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  addArticleToEdition,
  deleteOrArchiveEdition,
  duplicateEdition,
  fetchEditionArticlesWorkspace,
  removeArticleFromEdition,
  reorderEditionArticles,
  updateEdition,
} from "../services/editionService.js";
import { fetchIndiaStates, fetchIndiaDistricts, fetchLanguages } from "../services/metaService.js";
import {
  DEFAULT_EDITION_DISTRIBUTION,
  FALLBACK_LANGUAGES,
  applyEditionDistributionUpdate,
  buildEditionPayload,
  findMatchingLanguage,
  languageLabel,
  mapEditionToFormState,
} from "../utils/bharatMeta.js";
import { hasRolePermission, PERMISSIONS } from "../utils/permissions.js";

const EditionDetailPage = () => {
  const { editionId } = useParams();
  const navigate = useNavigate();
  const { activeOrganization, activeRole } = useOrganization();

  const canManageEditions = hasRolePermission(
    activeRole,
    PERMISSIONS.EDITIONS_MANAGE
  );
  const canApproveEditions = hasRolePermission(
    activeRole,
    PERMISSIONS.EDITIONS_APPROVE
  );
  const canPublishEditions = hasRolePermission(
    activeRole,
    PERMISSIONS.EDITIONS_PUBLISH
  );

  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  // Eligible articles search & filters
  const [artSearch, setArtSearch] = useState("");
  const [artCategory, setArtCategory] = useState("");
  const [artLanguage, setArtLanguage] = useState("");
  const [artDateFrom, setArtDateFrom] = useState("");

  // Edit metadata modal state
  const [editOpen, setEditOpen] = useState(false);
  const [statesMeta, setStatesMeta] = useState([]);
  const [districtsMeta, setDistrictsMeta] = useState([]);
  const [languagesMeta, setLanguagesMeta] = useState([]);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    editionCode: "",
    publicationDate: "",
    language: "",
    languageCode: "",
    region: "",
    timezone: "",
    pageCount: 8,
    distribution: { ...DEFAULT_EDITION_DISTRIBUTION },
  });

  const [archiveConfirm, setArchiveConfirm] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchEditionArticlesWorkspace(editionId, {
        search: artSearch,
        categoryId: artCategory,
        language: artLanguage,
        dateFrom: artDateFrom,
      });
      const data = res?.data;
      setWorkspace(data);
      const ed = data?.edition;
      if (ed) {
        setEditForm(mapEditionToFormState(ed));
      }
    } catch (err) {
      setError(err.message || "Unable to load edition details.");
    } finally {
      setLoading(false);
    }
  }, [editionId, artSearch, artCategory, artLanguage, artDateFrom]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace, activeOrganization?.id]);

  useEffect(() => {
    if (!editOpen) return;
    let active = true;
    Promise.all([fetchIndiaStates(), fetchLanguages()])
      .then(([statesRes, languagesRes]) => {
        if (!active) return;
        const loadedStates = statesRes?.data?.states || [];
        const loadedLangs = languagesRes?.data?.languages || [];
        setStatesMeta(loadedStates);
        setLanguagesMeta(loadedLangs);
        setEditForm((prev) => {
          if (prev.languageCode || !prev.language) return prev;
          const match = findMatchingLanguage(prev.language, loadedLangs);
          return match ? { ...prev, languageCode: match.code, language: match.name } : prev;
        });
      })
      .catch(() => {
        if (!active) return;
        setStatesMeta([]);
        setLanguagesMeta([]);
      });
    return () => {
      active = false;
    };
  }, [editOpen]);

  useEffect(() => {
    if (!editOpen) return;
    const stateVal = (editForm.distribution?.state || "").trim();
    if (!stateVal) {
      setDistrictsMeta([]);
      return;
    }
    const matchedState = statesMeta.find(
      (s) =>
        s.name === stateVal ||
        s.code === stateVal ||
        String(s.name || "").toLowerCase() === stateVal.toLowerCase()
    );
    const stateCode = matchedState?.code || stateVal;
    let active = true;
    setDistrictsLoading(true);
    fetchIndiaDistricts(stateCode)
      .then((res) => {
        if (active) setDistrictsMeta(res?.data?.districts || []);
      })
      .catch(() => {
        if (active) setDistrictsMeta([]);
      })
      .finally(() => {
        if (active) setDistrictsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [editOpen, editForm.distribution?.state, statesMeta]);

  const handleStatusChange = async (nextStatus) => {
    setBusy(true);
    setError("");
    setBanner("");
    try {
      await updateEdition(editionId, { status: nextStatus });
      setBanner(`Edition moved to "${nextStatus}".`);
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "Unable to update edition status.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (editForm.distribution?.district && !editForm.distribution?.state) {
      setError("Select a state before selecting a district.");
      return;
    }
    setBusy(true);
    setError("");
    setBanner("");
    try {
      const payload = buildEditionPayload(editForm, {
        states: statesMeta,
        districts: districtsMeta,
        languages: languagesMeta,
      });
      await updateEdition(editionId, payload);
      setEditOpen(false);
      setBanner("Edition details updated.");
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "Unable to update edition.");
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await duplicateEdition(editionId);
      const copy = res?.data?.edition;
      if (copy?.id) {
        navigate(`/dashboard/editions/${copy.id}`);
      }
    } catch (err) {
      setError(err.message || "Unable to duplicate edition.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmArchive = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteOrArchiveEdition(editionId);
      setArchiveConfirm(false);
      setBanner("Edition archived.");
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "Unable to archive edition.");
      setArchiveConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  const handleAddArticle = async (articleId) => {
    setBusy(true);
    setError("");
    setBanner("");
    try {
      await addArticleToEdition(editionId, articleId);
      setBanner("Article added to edition (original publishing status unchanged).");
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "Unable to add article.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveArticle = async (articleId) => {
    setBusy(true);
    setError("");
    setBanner("");
    try {
      await removeArticleFromEdition(editionId, articleId);
      setBanner("Article removed from edition.");
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "Unable to remove article.");
    } finally {
      setBusy(false);
    }
  };

  const handleMoveArticle = async (index, direction) => {
    const selected = workspace?.selectedArticles || [];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= selected.length) return;
    const ids = selected.map((item) => item.article.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);

    setBusy(true);
    setError("");
    try {
      await reorderEditionArticles(editionId, ids);
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "Unable to reorder articles.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !workspace) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <LoadingSpinner label="Loading edition assembly workspace..." />
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        <p className="font-semibold">Unable to open edition</p>
        <p className="mt-1">{error}</p>
        <Link
          to="/dashboard/editions"
          className="mt-4 inline-block rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Editions
        </Link>
      </div>
    );
  }

  const edition = workspace?.edition || {};
  const selectedArticles = workspace?.selectedArticles || [];
  const eligibleArticles = workspace?.eligibleArticles || [];
  const availableCategories = workspace?.availableCategories || [];

  const isArchived = edition.status === "Archived";

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/dashboard/editions"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B132B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Editions</span>
        </Link>
      </div>

      {/* Header Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-[#0B132B] px-6 py-6 text-white">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-blue-600 px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                  {edition.editionCode}
                </span>
                <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold">
                  {edition.status}
                </span>
              </div>
              <h1 className="mt-2 font-serif text-2xl font-bold sm:text-3xl">
                {edition.name}
              </h1>
              <p className="mt-1 text-xs text-slate-300">
                {edition.newspaper?.name} ·{" "}
                {edition.publicationDate
                  ? new Date(edition.publicationDate).toLocaleDateString()
                  : "—"}{" "}
                · {edition.language || "English"}
                {edition.languageCode ? ` (${edition.languageCode})` : ""} ·{" "}
                {edition.region || "National"} ({edition.timezone})
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                to={`/dashboard/editions/${editionId}/print`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Export / Print</span>
              </Link>
              {canManageEditions && !isArchived && edition.status !== "Published" && (
                <>
                  <Link
                    to={`/dashboard/editions/${editionId}/pages`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2A9D8F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#23867a]"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                    <span>Design Newspaper Pages</span>
                  </Link>
                  <Link
                    to={`/dashboard/editions/${editionId}/pages?openTemplates=1`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                    <span>Apply Template</span>
                  </Link>
                </>
              )}
              {canManageEditions && !isArchived && (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Edition</span>
                </button>
              )}
              {canManageEditions && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDuplicate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicate</span>
                </button>
              )}
              {canManageEditions && !isArchived &&
                (!["Approved", "Published"].includes(edition.status) ||
                  canApproveEditions) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setArchiveConfirm(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/40 bg-rose-600/20 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-600/30"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>Archive</span>
                  </button>
                )}
            </div>
          </div>
        </div>

        {/* Multilingual & Geographic Metadata Bar */}
        <div className="grid grid-cols-2 gap-3 border-t border-slate-200 bg-white px-6 py-3.5 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <Globe className="h-3 w-3 text-[#2A9D8F]" /> Language
            </p>
            <p className="mt-0.5 font-semibold text-[#0B132B]">
              {edition.language || "—"}
              {edition.languageCode ? (
                <span className="ml-1 font-mono text-[11px] uppercase text-slate-500">
                  ({edition.languageCode})
                </span>
              ) : null}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">State / UT</p>
            <p className="mt-0.5 font-semibold text-[#0B132B]">
              {edition.distribution?.state || "Not specified"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">District</p>
            <p className="mt-0.5 font-semibold text-[#0B132B]">
              {edition.distribution?.district || "Not specified"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">City</p>
            <p className="mt-0.5 font-semibold text-[#0B132B]">
              {edition.distribution?.city || "Not specified"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Area Label</p>
            <p className="mt-0.5 font-semibold text-[#0B132B]">
              {edition.distribution?.areaLabel || "Not specified"}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <MapPin className="h-3 w-3 text-slate-400" /> Legacy Region
            </p>
            <p className="mt-0.5 font-semibold text-slate-700">
              {edition.region || "National"}
            </p>
          </div>
        </div>

        {/* Workflow Action Bar */}
        {canManageEditions && !isArchived && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5 text-xs">
            <div className="text-slate-600">
              <strong className="text-[#0B132B]">
                Selected Articles: {selectedArticles.length}
              </strong>{" "}
              · Target Pages: {edition.pageCount}
            </div>
            <div className="flex flex-wrap gap-2">
              {edition.status === "Draft" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("In Progress")}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-[#0B132B] hover:bg-slate-100"
                >
                  Mark In Progress
                </button>
              )}
              {["Draft", "In Progress"].includes(edition.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("Ready for Review")}
                  className="rounded-lg bg-amber-600 px-3.5 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  Submit Ready for Review
                </button>
              )}
              {canApproveEditions &&
                ["In Progress", "Ready for Review"].includes(
                  edition.status
                ) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStatusChange("Approved")}
                    className="rounded-lg bg-indigo-700 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-800"
                  >
                    Approve Edition
                  </button>
                )}
              {canApproveEditions && edition.status === "Approved" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange("Scheduled")}
                  className="rounded-lg bg-purple-700 px-3.5 py-1.5 font-semibold text-white hover:bg-purple-800"
                >
                  Schedule Edition
                </button>
              )}
              {canPublishEditions &&
                ["Approved", "Scheduled"].includes(edition.status) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStatusChange("Published")}
                    className="rounded-lg bg-emerald-700 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-800"
                  >
                    Publish Edition
                  </button>
                )}
            </div>
          </div>
        )}
      </section>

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

      {/* Selected Edition Articles & Eligible Approved Pool */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Selected Ordered Articles */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                Selected Edition Lineup ({selectedArticles.length})
              </h2>
              <p className="text-xs text-slate-500">
                Arrange reading sequence; article publishing status remains independent.
              </p>
            </div>
          </div>

          {selectedArticles.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              No articles selected yet. Choose eligible Approved articles from the right panel.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {selectedArticles.map((entry, idx) => (
                <li
                  key={entry.article.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0B132B] font-mono text-[11px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0B132B]">
                        {entry.article.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {entry.article.category?.name || entry.article.section} ·{" "}
                        {entry.article.language} ·{" "}
                        <span className="font-medium text-indigo-700">
                          {entry.article.status}
                        </span>
                      </p>
                    </div>
                  </div>

                  {canManageEditions && !isArchived && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busy || idx === 0}
                        onClick={() => handleMoveArticle(idx, -1)}
                        aria-label={`Move ${entry.article.title} up`}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy || idx === selectedArticles.length - 1}
                        onClick={() => handleMoveArticle(idx, 1)}
                        aria-label={`Move ${entry.article.title} down`}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRemoveArticle(entry.article.id)}
                        aria-label={`Remove ${entry.article.title}`}
                        className="rounded-md border border-rose-200 bg-white p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Approved Eligible Articles Pool */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="font-serif text-lg font-bold text-[#0B132B]">
              Eligible Approved Articles
            </h2>
            <p className="text-xs text-slate-500">
              Filtered to Approved articles matching {edition.newspaper?.name}.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={artSearch}
                  onChange={(e) => setArtSearch(e.target.value)}
                  placeholder="Search headline..."
                  aria-label="Search approved articles"
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs"
                />
              </div>

              <select
                aria-label="Filter approved articles by category"
                value={artCategory}
                onChange={(e) => setArtCategory(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Categories</option>
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={artLanguage}
                onChange={(e) => setArtLanguage(e.target.value)}
                placeholder="Filter language (e.g. English)"
                aria-label="Filter approved articles by language"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />

              <input
                type="date"
                value={artDateFrom}
                onChange={(e) => setArtDateFrom(e.target.value)}
                aria-label="Filter approved articles from date"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          {eligibleArticles.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              No eligible Approved articles match the active filters.
            </p>
          ) : (
            <ul className="mt-4 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {eligibleArticles.map((art) => (
                <li
                  key={art.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#0B132B]">
                      {art.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {art.category?.name || art.section} · {art.language} ·{" "}
                      {art.author?.fullName || "Author"}
                    </p>
                  </div>

                  {art.isSelected ? (
                    <span className="shrink-0 rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                      Added
                    </span>
                  ) : canManageEditions && !isArchived ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAddArticle(art.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add</span>
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Edit Metadata Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h2 className="font-serif text-lg font-bold text-[#0B132B]">
              Edit Edition Metadata
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Edition Name
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, name: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Edition Code
                </label>
                <input
                  type="text"
                  required
                  value={editForm.editionCode}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      editionCode: e.target.value.toUpperCase(),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Publication Date
                </label>
                <input
                  type="date"
                  required
                  value={editForm.publicationDate}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      publicationDate: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Page Count
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={editForm.pageCount}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, pageCount: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Edition Language
                </label>
                <select
                  value={editForm.languageCode || ""}
                  onChange={(e) => {
                    const catalog = languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES;
                    const matched = findMatchingLanguage(e.target.value, catalog);
                    setEditForm((p) => ({
                      ...p,
                      languageCode: matched?.code || e.target.value,
                      language: matched?.name || p.language,
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">Select language</option>
                  {(languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES).map((lang) => (
                    <option key={lang.code || lang.name} value={lang.code || lang.name}>
                      {languageLabel(lang) || lang.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Language Code
                </label>
                <input
                  type="text"
                  value={editForm.languageCode}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      languageCode: e.target.value.toLowerCase(),
                    }))
                  }
                  placeholder="e.g. hi, gu, mr, en"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  State / UT
                </label>
                <select
                  value={editForm.distribution?.state || ""}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      distribution: applyEditionDistributionUpdate(
                        p.distribution,
                        "state",
                        e.target.value,
                        statesMeta,
                        districtsMeta
                      ),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">All / Not Specified</option>
                  {statesMeta.map((st) => (
                    <option key={st.code} value={st.name}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  District
                </label>
                <select
                  value={editForm.distribution?.district || ""}
                  disabled={!editForm.distribution?.state || districtsLoading}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      distribution: applyEditionDistributionUpdate(
                        p.distribution,
                        "district",
                        e.target.value,
                        statesMeta,
                        districtsMeta
                      ),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100"
                >
                  <option value="">
                    {districtsLoading
                      ? "Loading districts..."
                      : editForm.distribution?.state
                        ? "All Districts / Not Specified"
                        : "Select State First"}
                  </option>
                  {districtsMeta.map((dist) => (
                    <option key={dist.code || dist.name} value={dist.name}>
                      {dist.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  City
                </label>
                <input
                  type="text"
                  value={editForm.distribution?.city || ""}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      distribution: applyEditionDistributionUpdate(
                        p.distribution,
                        "city",
                        e.target.value,
                        statesMeta,
                        districtsMeta
                      ),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Area Label
                </label>
                <input
                  type="text"
                  value={editForm.distribution?.areaLabel || ""}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      distribution: applyEditionDistributionUpdate(
                        p.distribution,
                        "areaLabel",
                        e.target.value,
                        statesMeta,
                        districtsMeta
                      ),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Region
                </label>
                <input
                  type="text"
                  value={editForm.region}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, region: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Timezone
                </label>
                <input
                  type="text"
                  required
                  value={editForm.timezone}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, timezone: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white"
              >
                {busy ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={archiveConfirm}
        title="Archive Edition"
        message={`Archive "${edition.name}" (${edition.editionCode})?`}
        confirmLabel="Archive Edition"
        destructive
        loading={busy}
        onCancel={() => setArchiveConfirm(false)}
        onConfirm={handleConfirmArchive}
      />
    </div>
  );
};

export default EditionDetailPage;
