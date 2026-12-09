import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FilePlus2, Search } from "lucide-react";
import RecentArticlesTable from "../components/dashboard/RecentArticlesTable.jsx";
import CreateArticleModal from "../components/dashboard/CreateArticleModal.jsx";
import EditorialActionModal from "../components/dashboard/EditorialActionModal.jsx";
import WorkflowAlertBanner from "../components/dashboard/WorkflowAlertBanner.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import { useEditorialWorkflowActions } from "../hooks/useEditorialWorkflowActions.js";
import { fetchWorkflowArticles } from "../services/articleWorkflowService.js";
import { fetchNewspapers } from "../services/newspaperService.js";
import { fetchIndiaDistricts, fetchIndiaStates, fetchLanguages } from "../services/metaService.js";
import { fetchOrganizationMembers } from "../services/organizationService.js";
import {
  FALLBACK_LANGUAGES,
  buildArticleQueryParams,
  filterArticlesByBharatMeta,
} from "../utils/bharatMeta.js";
import {
  ARTICLE_STATUS_FILTERS,
  EDITORIAL_REVIEWER_ROLES,
} from "../utils/articleWorkflowHelpers.js";

const DashboardArticlesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const queryStatus = searchParams.get("status") || "";
  const initialStatus = ARTICLE_STATUS_FILTERS.includes(queryStatus)
    ? queryStatus
    : "";
  const { user } = useAuth();
  const { activeOrganization, activeRole } = useOrganization();

  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [newspaperFilter, setNewspaperFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [articles, setArticles] = useState([]);
  const [newspapers, setNewspapers] = useState([]);
  const [statesMeta, setStatesMeta] = useState([]);
  const [districtsMeta, setDistrictsMeta] = useState([]);
  const [languagesMeta, setLanguagesMeta] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    setSearch(searchParams.get("search") || "");
    const nextStatus = searchParams.get("status") || "";
    if (ARTICLE_STATUS_FILTERS.includes(nextStatus)) {
      setStatusFilter(nextStatus);
    }
  }, [searchParams]);

  const loadArticles = useCallback(async () => {
    if (!activeOrganization?.id) {
      setArticles([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");
    try {
      const res = await fetchWorkflowArticles(
        buildArticleQueryParams({
          search,
          status: statusFilter,
          mineOnly,
          newspaperId: newspaperFilter,
          limit: 50,
        })
      );
      setArticles(res?.data?.articles || []);
    } catch (err) {
      setLoadError(err.message || "Failed to load articles.");
    } finally {
      setLoading(false);
    }
  }, [activeOrganization?.id, mineOnly, newspaperFilter, search, statusFilter]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  useEffect(() => {
    if (!activeOrganization?.id) return;
    let active = true;
    Promise.all([
      fetchNewspapers({ limit: 50 }).catch(() => null),
      fetchIndiaStates().catch(() => null),
      fetchLanguages().catch(() => null),
    ]).then(([npRes, statesRes, langsRes]) => {
      if (!active) return;
      setNewspapers(npRes?.data?.newspapers || []);
      setStatesMeta(statesRes?.data?.states || []);
      setLanguagesMeta(langsRes?.data?.languages || []);
    });
    return () => {
      active = false;
    };
  }, [activeOrganization?.id]);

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

  const newspapersById = useMemo(
    () =>
      newspapers.reduce((acc, np) => {
        if (np?.id || np?._id) acc[np.id || np._id] = np;
        return acc;
      }, {}),
    [newspapers]
  );

  const visibleArticles = useMemo(
    () =>
      filterArticlesByBharatMeta(articles, {
        language: languageFilter,
        state: stateFilter,
        district: districtFilter,
        newspapersById,
      }),
    [articles, languageFilter, stateFilter, districtFilter, newspapersById]
  );

  const languageOptions = useMemo(() => {
    const names = new Set([
      ...(languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES).map((l) => l.name),
      ...articles.map((a) => a.language).filter(Boolean),
    ]);
    return Array.from(names).sort();
  }, [languagesMeta, articles]);

  useEffect(() => {
    if (
      !activeOrganization?.id ||
      !EDITORIAL_REVIEWER_ROLES.has(activeRole)
    ) {
      setMembers([]);
      return;
    }

    let active = true;
    fetchOrganizationMembers(activeOrganization.id)
      .then((res) => {
        if (active) setMembers(res?.data?.members || []);
      })
      .catch(() => {
        if (active) setMembers([]);
      });
    return () => {
      active = false;
    };
  }, [activeOrganization?.id, activeRole]);

  const {
    submittingArticleId,
    feedbackBanner,
    setFeedbackBanner,
    clearFeedbackBanner,
    triggerWorkflowAction,
    modalProps,
  } = useEditorialWorkflowActions({
    onRefresh: loadArticles,
    members,
  });

  const isPrivileged = EDITORIAL_REVIEWER_ROLES.has(activeRole);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#0B132B]">
            Articles Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {activeOrganization
              ? `Managing editorial submissions inside ${activeOrganization.name}`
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

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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

          {isPrivileged && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={mineOnly}
                onChange={(e) => setMineOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>My authored articles only</span>
            </label>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label="Filter articles by newspaper"
            value={newspaperFilter}
            onChange={(e) => setNewspaperFilter(e.target.value)}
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
            aria-label="Filter articles by language"
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
          >
            <option value="">All Languages</option>
            {languageOptions.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter articles by state"
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setDistrictFilter("");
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
            aria-label="Filter articles by district"
            value={districtFilter}
            disabled={!stateFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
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

        <div className="flex flex-wrap gap-1.5">
          {ARTICLE_STATUS_FILTERS.map((st) => (
            <button
              key={st || "all"}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                const next = {};
                if (search) next.search = search;
                if (st) next.status = st;
                setSearchParams(next);
              }}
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

      {loadError && (
        <WorkflowAlertBanner
          banner={{ tone: "error", text: loadError }}
          onDismiss={() => setLoadError("")}
        />
      )}

      <WorkflowAlertBanner
        banner={feedbackBanner}
        onDismiss={clearFeedbackBanner}
      />

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading organization articles..." />
        </div>
      ) : (
        <RecentArticlesTable
          articles={visibleArticles}
          role={activeRole}
          currentUserId={user?.id || ""}
          hasOrganization={Boolean(activeOrganization)}
          newspapersById={newspapersById}
          onWorkflowAction={triggerWorkflowAction}
          busyArticleId={submittingArticleId}
          onCreateClick={() => setCreateOpen(true)}
        />
      )}

      <CreateArticleModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setFeedbackBanner({
            tone: "success",
            text: "New article created.",
          });
          loadArticles();
        }}
      />

      <EditorialActionModal {...modalProps} />
    </div>
  );
};

export default DashboardArticlesPage;
