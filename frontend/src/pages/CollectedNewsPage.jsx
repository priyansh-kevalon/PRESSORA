import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CopyCheck,
  Download,
  ExternalLink,
  Eye,
  Filter,
  MapPin,
  Newspaper,
  RotateCcw,
  Rss,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchIndiaDistricts,
  fetchIndiaStates,
  fetchLanguages,
} from "../services/metaService.js";
import {
  fetchCollectedDuplicateGroups,
  fetchCollectedNews,
  fetchCollectedNewsById,
  fetchNewsSources,
  reviewCollectedNews,
  sendCollectedNewsToAiNewsroom,
} from "../services/newsSourceService.js";
import {
  FALLBACK_LANGUAGES,
  buildCollectedNewsQueryParams,
  deriveCollectedNewsGeoContext,
  filterCollectedNewsByBharatMeta,
  languageLabel,
} from "../utils/bharatMeta.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const VERIFY_BADGES = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
  needs_review: "bg-indigo-50 text-indigo-700 border-indigo-200",
};

const DUP_BADGES = {
  unique: "bg-slate-100 text-slate-600",
  possible_duplicate: "bg-amber-100 text-amber-800",
  confirmed_duplicate: "bg-red-100 text-red-700",
  reviewed_distinct: "bg-emerald-100 text-emerald-700",
};

const CATEGORY_OPTIONS = [
  "General",
  "Politics",
  "Business",
  "Technology",
  "Health",
  "Environment",
  "Sports",
  "Education",
  "Local",
  "World",
  "Culture",
];

const buildDefaultFilters = (initialSourceId = "") => ({
  search: "",
  sourceId: initialSourceId,
  category: "",
  language: "",
  state: "",
  district: "",
  location: "",
  dateFrom: "",
  dateTo: "",
  verificationStatus: "",
  importStatus: "",
  duplicateStatus: "",
  sortBy: "createdAt",
  sortOrder: "desc",
});

const CollectedNewsPage = () => {
  const [searchParams] = useSearchParams();
  const initialSourceParam = searchParams.get("sourceId") || "";
  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const canManageReview = hasRolePermission(
    activeRole,
    PERMISSIONS.COLLECTED_NEWS_MANAGE
  );
  const canSendToNewsroom =
    hasRolePermission(activeRole, PERMISSIONS.COLLECTED_NEWS_VIEW) &&
    hasRolePermission(activeRole, PERMISSIONS.ARTICLES_CREATE);

  const [items, setItems] = useState([]);
  const [sources, setSources] = useState([]);
  const [duplicateGroups, setDuplicateGroups] = useState([]);
  const [showDuplicatesPanel, setShowDuplicatesPanel] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
    actionUrl: "",
    actionLabel: "",
  });

  const [draftFilters, setDraftFilters] = useState(() =>
    buildDefaultFilters(initialSourceParam)
  );
  const [appliedFilters, setAppliedFilters] = useState(() => ({
    ...buildDefaultFilters(initialSourceParam),
    page: 1,
  }));

  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailGroupMembers, setDetailGroupMembers] = useState([]);
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);
  const [reviewForm, setReviewForm] = useState({
    verificationStatus: "pending",
    duplicateStatus: "unique",
    verificationNotes: "",
    category: "",
  });
  const [modalError, setModalError] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [sendingItemId, setSendingItemId] = useState("");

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
    const code = draftFilters.state.trim();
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
  }, [draftFilters.state]);

  const hasClientGeoFilter = Boolean(
    appliedFilters.state || appliedFilters.district
  );

  const loadData = useCallback(async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const cleanParams = buildCollectedNewsQueryParams({
        ...appliedFilters,
        page: hasClientGeoFilter ? 1 : appliedFilters.page || 1,
        limit: hasClientGeoFilter ? 50 : 12,
      });

      const [listRes, sourcesRes, dupRes] = await Promise.all([
        fetchCollectedNews(cleanParams),
        fetchNewsSources({ limit: 50 }),
        fetchCollectedDuplicateGroups(),
      ]);
      setItems(listRes?.data?.items || []);
      setPagination(
        listRes?.data?.pagination || { page: 1, pages: 1, total: 0 }
      );
      setSources(sourcesRes?.data?.sources || []);
      setDuplicateGroups(dupRes?.data?.groups || []);
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || "Failed to load collected news.",
        actionUrl: "",
        actionLabel: "",
      });
    } finally {
      setLoading(false);
    }
  }, [orgId, appliedFilters, hasClientGeoFilter]);

  const sourcesById = useMemo(
    () =>
      Object.fromEntries(
        (sources || []).map((s) => [s._id, s])
      ),
    [sources]
  );

  const visibleItems = useMemo(
    () =>
      filterCollectedNewsByBharatMeta(
        items,
        {
          language: appliedFilters.language,
          state: appliedFilters.state,
          district: appliedFilters.district,
          sourcesById,
        },
        languages
      ),
    [items, appliedFilters.language, appliedFilters.state, appliedFilters.district, sourcesById, languages]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApplyFilters = (e) => {
    e?.preventDefault();
    if (
      draftFilters.dateFrom &&
      draftFilters.dateTo &&
      draftFilters.dateFrom > draftFilters.dateTo
    ) {
      setFeedback({
        type: "error",
        message: "Date From cannot be later than Date To.",
        actionUrl: "",
        actionLabel: "",
      });
      return;
    }

    setFeedback({ type: "", message: "", actionUrl: "", actionLabel: "" });
    setAppliedFilters({
      ...draftFilters,
      page: 1,
    });
  };

  const handleClearFilters = () => {
    const reset = buildDefaultFilters("");
    setDraftFilters(reset);
    setAppliedFilters({
      ...reset,
      page: 1,
    });
    setFeedback({ type: "", message: "", actionUrl: "", actionLabel: "" });
  };

  const handleSortChange = (field, order) => {
    setDraftFilters((prev) => ({ ...prev, sortBy: field, sortOrder: order }));
    setAppliedFilters((prev) => ({
      ...prev,
      sortBy: field,
      sortOrder: order,
      page: 1,
    }));
  };

  const openDetailModal = async (item) => {
    setModalError("");
    try {
      const res = await fetchCollectedNewsById(item._id);
      const loaded = res?.data?.item || item;
      setSelectedDetail(loaded);
      setDetailGroupMembers(res?.data?.groupMembers || []);
      setReviewForm({
        verificationStatus: loaded.verificationStatus || "pending",
        duplicateStatus: loaded.duplicateStatus || "unique",
        verificationNotes: loaded.verificationNotes || "",
        category: loaded.category || "General",
      });
    } catch (err) {
      setSelectedDetail(item);
      setDetailGroupMembers([]);
      setModalError(err?.message || "Unable to refresh latest item details.");
    }
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!selectedDetail || savingReview) return;
    setSavingReview(true);
    setModalError("");
    try {
      await reviewCollectedNews(selectedDetail._id, reviewForm);
      setFeedback({
        type: "success",
        message: "Updated verification and duplicate review status.",
        actionUrl: "",
        actionLabel: "",
      });
      setSelectedDetail(null);
      await loadData();
    } catch (err) {
      setModalError(err?.message || "Failed to save review.");
    } finally {
      setSavingReview(false);
    }
  };

  const handleSendToNewsroom = async (item) => {
    if (!item?._id || sendingItemId) return;
    setSendingItemId(item._id);
    setModalError("");
    setFeedback({ type: "", message: "", actionUrl: "", actionLabel: "" });

    try {
      const res = await sendCollectedNewsToAiNewsroom(item._id);
      const payload = res?.data || {};
      const targetUrl =
        payload.newsroomUrl ||
        (payload.article?._id
          ? `/dashboard/ai-newsroom?articleId=${payload.article._id}`
          : "");
      const reused = Boolean(payload.reusedExistingDraft);

      if (selectedDetail?._id === item._id && payload.article) {
        setSelectedDetail((prev) =>
          prev
            ? {
                ...prev,
                importStatus:
                  payload.collectedNews?.importStatus || "draft_created",
                linkedArticle: payload.article,
              }
            : prev
        );
      }

      await loadData();

      setFeedback({
        type: "success",
        message: reused
          ? `Reused existing linked Draft for "${item.headline.slice(0, 70)}".`
          : `Created Draft in AI Newsroom for "${item.headline.slice(0, 70)}".`,
        actionUrl: targetUrl,
        actionLabel: reused ? "Open Existing Draft" : "Open Draft in Newsroom",
      });
    } catch (err) {
      const errMsg = err?.message || "Unable to send item to AI Newsroom.";
      setModalError(errMsg);
      setFeedback({
        type: "error",
        message: errMsg,
        actionUrl: "",
        actionLabel: "",
      });
    } finally {
      setSendingItemId("");
    }
  };

  if (!orgId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Select an active organization to browse collected news.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:flex-row lg:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            <Newspaper className="h-3.5 w-3.5" />
            Organization Wire &amp; Desk Inbox
          </span>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B]">
            Collected News Intake
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review RSS items, URL imports, AI category suggestions, and potential
            duplicates before drafting in AI Newsroom.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowDuplicatesPanel((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            <CopyCheck className="h-4 w-4" />
            Duplicates ({duplicateGroups.length})
          </button>

          <Link
            to="/dashboard/news-sources"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
          >
            <Rss className="h-4 w-4 text-blue-700" />
            Manage Sources
          </Link>

          <Link
            to="/dashboard/news-import"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132043]"
          >
            <Download className="h-4 w-4" />
            Import News
          </Link>
        </div>
      </div>

      {feedback.message && (
        <div
          role="status"
          className={`flex flex-col justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium sm:flex-row sm:items-center ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <span>{feedback.message}</span>
          <div className="flex items-center gap-3">
            {feedback.actionUrl && (
              <Link
                to={feedback.actionUrl}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#132043]"
              >
                <Sparkles className="h-3 w-3 text-blue-400" />
                {feedback.actionLabel || "Open Draft"}
              </Link>
            )}
            <button
              type="button"
              onClick={() =>
                setFeedback({
                  type: "",
                  message: "",
                  actionUrl: "",
                  actionLabel: "",
                })
              }
              className="underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {showDuplicatesPanel && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#0B132B]">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Detected Duplicate Groups (Advisory Review — Never Auto-Deleted)
            </h2>
            <button
              type="button"
              onClick={() => setShowDuplicatesPanel(false)}
              className="text-xs font-semibold text-slate-600 hover:underline"
            >
              Close
            </button>
          </div>
          {duplicateGroups.length === 0 ? (
            <p className="mt-2 text-xs text-slate-600">
              No duplicate clusters detected across your organization&apos;s
              collected stories.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {duplicateGroups.map((group) => (
                <div
                  key={group.groupId}
                  className="rounded-xl border border-amber-200 bg-white p-3.5 text-xs"
                >
                  <p className="font-semibold text-[#0B132B]">
                    {group.leadHeadline}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {group.count} related collected items · Group {group.groupId}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {group.items.map((gItem) => (
                      <button
                        key={gItem._id}
                        type="button"
                        onClick={() => openDetailModal(gItem)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                      >
                        {gItem.sourceNameSnapshot || "Item"} → Review
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Comprehensive Filter Bar */}
      <form
        onSubmit={handleApplyFilters}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="collected-search"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Search Headlines, Excerpts &amp; Authors
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                id="collected-search"
                type="text"
                maxLength={120}
                value={draftFilters.search}
                onChange={(e) =>
                  setDraftFilters((p) => ({ ...p, search: e.target.value }))
                }
                placeholder="Search keywords, headlines, authors..."
                className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="collected-source"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              News Source
            </label>
            <select
              id="collected-source"
              value={draftFilters.sourceId}
              onChange={(e) =>
                setDraftFilters((p) => ({ ...p, sourceId: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Sources</option>
              {sources.map((src) => (
                <option key={src._id} value={src._id}>
                  {src.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="collected-category"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Category
            </label>
            <select
              id="collected-category"
              value={draftFilters.category}
              onChange={(e) =>
                setDraftFilters((p) => ({ ...p, category: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Categories</option>
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

            <div>
              <label
                htmlFor="collected-language"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Language
              </label>
              <select
                id="collected-language"
                value={draftFilters.language}
                onChange={(e) =>
                  setDraftFilters((p) => ({ ...p, language: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Languages</option>
                {languages.map((lang) => (
                  <option key={lang.code || lang.name} value={lang.name}>
                    {languageLabel(lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="collected-state"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                State / UT
              </label>
              <select
                id="collected-state"
                value={draftFilters.state}
                onChange={(e) =>
                  setDraftFilters((p) => ({
                    ...p,
                    state: e.target.value,
                    district: "",
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              >
                <option value="">All States / UTs</option>
                {states.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="collected-district"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                District
              </label>
              <select
                id="collected-district"
                value={draftFilters.district}
                disabled={!draftFilters.state}
                onChange={(e) =>
                  setDraftFilters((p) => ({ ...p, district: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">
                  {draftFilters.state ? "All Districts" : "Select State First"}
                </option>
                {districts.map((dist) => (
                  <option key={dist.code || dist.name} value={dist.name}>
                    {dist.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="collected-location"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Location Text
              </label>
              <input
                id="collected-location"
                type="text"
                maxLength={140}
                value={draftFilters.location}
                onChange={(e) =>
                  setDraftFilters((p) => ({ ...p, location: e.target.value }))
                }
                placeholder="City, state, or country..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>

          <div>
            <label
              htmlFor="collected-date-from"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Date From
            </label>
            <input
              id="collected-date-from"
              type="date"
              value={draftFilters.dateFrom}
              onChange={(e) =>
                setDraftFilters((p) => ({ ...p, dateFrom: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="collected-date-to"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Date To
            </label>
            <input
              id="collected-date-to"
              type="date"
              value={draftFilters.dateTo}
              onChange={(e) =>
                setDraftFilters((p) => ({ ...p, dateTo: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="collected-verification"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Verification Status
            </label>
            <select
              id="collected-verification"
              value={draftFilters.verificationStatus}
              onChange={(e) =>
                setDraftFilters((p) => ({
                  ...p,
                  verificationStatus: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Verification</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="needs_review">Needs Review</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="collected-import-status"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Import Status
            </label>
            <select
              id="collected-import-status"
              value={draftFilters.importStatus}
              onChange={(e) =>
                setDraftFilters((p) => ({ ...p, importStatus: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Import States</option>
              <option value="collected">Collected</option>
              <option value="draft_created">Draft Created</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="collected-duplicate-status"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Duplicate Status
            </label>
            <select
              id="collected-duplicate-status"
              value={draftFilters.duplicateStatus}
              onChange={(e) =>
                setDraftFilters((p) => ({
                  ...p,
                  duplicateStatus: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Duplicate States</option>
              <option value="unique">Unique</option>
              <option value="possible_duplicate">Possible Duplicate</option>
              <option value="confirmed_duplicate">Confirmed Duplicate</option>
              <option value="reviewed_distinct">Reviewed Distinct</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="collected-sort"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Sort Results
            </label>
            <select
              id="collected-sort"
              value={`${draftFilters.sortBy}:${draftFilters.sortOrder}`}
              onChange={(e) => {
                const [field, order] = e.target.value.split(":");
                handleSortChange(field, order);
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="createdAt:desc">Collected Date (Newest)</option>
              <option value="createdAt:asc">Collected Date (Oldest)</option>
              <option value="publishedAt:desc">Published Date (Newest)</option>
              <option value="headline:asc">Headline (A → Z)</option>
              <option value="category:asc">Category (A → Z)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <span className="text-[11px] text-slate-500">
            Showing {visibleItems.length} of {pagination.total} collected stories
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear Filters
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
            >
              <Filter className="h-3.5 w-3.5" />
              Apply Filters
            </button>
          </div>
        </div>
      </form>

      {/* Items List */}
      {loading ? (
        <div className="flex justify-center py-14">
          <LoadingSpinner />
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Newspaper className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 font-serif text-lg font-semibold text-[#0B132B]">
            No collected news items found
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing filters, fetching from a configured RSS source, or
            importing a story manually.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleItems.map((item) => {
            const isSendingThis = sendingItemId === item._id;
            const geo = deriveCollectedNewsGeoContext(
              item,
              sourcesById,
              languages
            );
            const geoDisplay =
              [geo.district, geo.state].filter(Boolean).join(", ") ||
              geo.coverageSummary;
            return (
              <article
                key={item._id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-blue-200"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-semibold text-blue-700">
                      {geo.sourceName}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {item.category}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                      {geo.language}
                      {geo.languageCode ? ` (${geo.languageCode})` : ""}
                    </span>
                    {geoDisplay && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-600"
                        title={geo.coverageSummary || geoDisplay}
                      >
                        <MapPin className="h-3 w-3 text-slate-400" />
                        {geoDisplay}
                      </span>
                    )}
                    <span
                      className={`rounded-full border px-2 py-0.5 font-semibold capitalize ${
                        VERIFY_BADGES[item.verificationStatus] ||
                        VERIFY_BADGES.pending
                      }`}
                    >
                      {item.verificationStatus.replace("_", " ")}
                    </span>
                    {item.duplicateStatus !== "unique" && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold capitalize ${
                          DUP_BADGES[item.duplicateStatus] || DUP_BADGES.unique
                        }`}
                      >
                        {item.duplicateStatus.replace("_", " ")}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-2.5 font-serif text-base font-bold text-[#0B132B]">
                    {item.headline}
                  </h2>

                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                    {item.shortSummary ||
                      item.excerpt ||
                      "No excerpt available."}
                  </p>

                  {item.suggestedKeywords?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.suggestedKeywords.slice(0, 4).map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                        >
                          #{kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span className="text-[11px] text-slate-400">
                    {item.publishedAt
                      ? new Date(item.publishedAt).toLocaleDateString()
                      : new Date(item.createdAt).toLocaleDateString()}
                    {item.importStatus === "draft_created" &&
                      " · Draft in Newsroom"}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openDetailModal(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect
                    </button>

                    {item.linkedArticle?._id ? (
                      <Link
                        to={`/dashboard/ai-newsroom?articleId=${item.linkedArticle._id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Open Draft
                      </Link>
                    ) : (
                      canSendToNewsroom &&
                      item.verificationStatus !== "rejected" && (
                        <button
                          type="button"
                          disabled={Boolean(sendingItemId)}
                          onClick={() => handleSendToNewsroom(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                          {isSendingThis ? "Sending..." : "Send to AI Newsroom"}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs text-slate-600">
          <span>
            Page {pagination.page} of {pagination.pages} ({pagination.total}{" "}
            items)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() =>
                setAppliedFilters((p) => ({
                  ...p,
                  page: Math.max(1, p.page - 1),
                }))
              }
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.pages}
              onClick={() =>
                setAppliedFilters((p) => ({ ...p, page: p.page + 1 }))
              }
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Detail & Review Drawer/Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B132B]/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                  {selectedDetail.source?.name ||
                    selectedDetail.sourceNameSnapshot ||
                    "Collected Item"}{" "}
                  · {selectedDetail.importMethod?.toUpperCase()}
                </p>
                <h2 className="mt-1 font-serif text-xl font-bold text-[#0B132B]">
                  {selectedDetail.headline}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close detail modal"
                onClick={() => setSelectedDetail(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              {modalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                  {modalError}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-[#0B132B]">
                  Permitted Source Excerpt / Content
                </p>
                <p className="mt-2 leading-relaxed whitespace-pre-line text-slate-700">
                  {selectedDetail.content ||
                    selectedDetail.excerpt ||
                    selectedDetail.shortSummary}
                </p>
                {selectedDetail.originalUrl && (
                  <a
                    href={selectedDetail.originalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                  >
                    Original Source Link
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <p className="font-semibold text-[#0B132B]">
                  Intake Classification &amp; AI Metadata
                </p>
                {(() => {
                  const detailGeo = deriveCollectedNewsGeoContext(
                    selectedDetail,
                    sourcesById,
                    languages
                  );
                  return (
                    <>
                      <p className="mt-1 text-slate-600">
                        Source:{" "}
                        <strong>{detailGeo.sourceName}</strong> · Language:{" "}
                        <strong>{detailGeo.languageLabel}</strong>
                      </p>
                      <p className="mt-1 text-slate-600">
                        AI Enrichment Status:{" "}
                        <strong className="uppercase">
                          {selectedDetail.aiMetadata?.status || "unavailable"}
                        </strong>{" "}
                        · {selectedDetail.aiMetadata?.note}
                      </p>
                      {(detailGeo.coverageSummary ||
                        detailGeo.state ||
                        detailGeo.district) && (
                        <p className="mt-1 text-slate-600">
                          Geographic Coverage:{" "}
                          <strong>
                            {[
                              detailGeo.city,
                              detailGeo.district,
                              detailGeo.state,
                              detailGeo.country,
                            ]
                              .filter(Boolean)
                              .join(", ") || detailGeo.coverageSummary}
                          </strong>
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>

              {(selectedDetail.duplicateMatches?.length > 0 ||
                detailGroupMembers.length > 0) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <p className="font-semibold text-amber-900">
                    Potential Duplicate Matches
                  </p>
                  <ul className="mt-2 space-y-1 text-amber-800">
                    {selectedDetail.duplicateMatches.map((m, idx) => (
                      <li key={idx}>
                        • [{m.similarityScore}%] {m.title} ({m.reason})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Separate Send to AI Newsroom action block (Role-decoupled from Review Management) */}
              {canSendToNewsroom &&
                selectedDetail.verificationStatus !== "rejected" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                    <div>
                      <p className="font-semibold text-[#0B132B]">
                        Editorial Drafting Workspace
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {selectedDetail.linkedArticle?._id
                          ? "A linked Draft already exists in AI Newsroom."
                          : "Create a Draft article in AI Newsroom with preserved source attribution."}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedDetail.linkedArticle?._id ? (
                        <Link
                          to={`/dashboard/ai-newsroom?articleId=${selectedDetail.linkedArticle._id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Open Linked Draft
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(sendingItemId)}
                          onClick={() => handleSendToNewsroom(selectedDetail)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {sendingItemId === selectedDetail._id
                            ? "Sending to Newsroom..."
                            : "Send to AI Newsroom"}
                        </button>
                      )}
                    </div>
                  </div>
                )}

              {canManageReview && (
                <form
                  onSubmit={handleSaveReview}
                  className="space-y-3 border-t border-slate-200 pt-4"
                >
                  <h3 className="font-semibold text-[#0B132B]">
                    Editorial Review &amp; Duplicate Resolution
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="review-verification-status"
                        className="mb-1 block font-medium text-slate-600"
                      >
                        Verification
                      </label>
                      <select
                        id="review-verification-status"
                        value={reviewForm.verificationStatus}
                        onChange={(e) =>
                          setReviewForm((p) => ({
                            ...p,
                            verificationStatus: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      >
                        <option value="pending">Pending</option>
                        <option value="verified">Verified</option>
                        <option value="needs_review">Needs Review</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="review-duplicate-status"
                        className="mb-1 block font-medium text-slate-600"
                      >
                        Duplicate Status
                      </label>
                      <select
                        id="review-duplicate-status"
                        value={reviewForm.duplicateStatus}
                        onChange={(e) =>
                          setReviewForm((p) => ({
                            ...p,
                            duplicateStatus: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      >
                        <option value="unique">Unique</option>
                        <option value="possible_duplicate">
                          Possible Duplicate
                        </option>
                        <option value="confirmed_duplicate">
                          Confirmed Duplicate
                        </option>
                        <option value="reviewed_distinct">
                          Reviewed Distinct
                        </option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="review-category"
                        className="mb-1 block font-medium text-slate-600"
                      >
                        Category
                      </label>
                      <input
                        id="review-category"
                        type="text"
                        value={reviewForm.category}
                        onChange={(e) =>
                          setReviewForm((p) => ({
                            ...p,
                            category: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="review-notes"
                      className="mb-1 block font-medium text-slate-600"
                    >
                      Editorial Notes
                    </label>
                    <input
                      id="review-notes"
                      type="text"
                      value={reviewForm.verificationNotes}
                      onChange={(e) =>
                        setReviewForm((p) => ({
                          ...p,
                          verificationNotes: e.target.value,
                        }))
                      }
                      placeholder="Corroboration notes or rejection rationale..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingReview}
                      className="rounded-xl bg-[#0B132B] px-4 py-2 font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
                    >
                      {savingReview ? "Saving..." : "Save Review"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CollectedNewsPage;
