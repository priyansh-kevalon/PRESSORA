import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  addAudienceBookmark,
  fetchAudienceBookmarks,
  fetchAudienceHistory,
  fetchPublishedArticles,
  recordAudienceReading,
  removeAudienceBookmark,
  updateAudienceProfile,
} from "../services/audienceService.js";
import { useAudience } from "../hooks/useAudience.js";

const ArticleCard = ({ article, bookmarked, onBookmark, onRead }) => (
  <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="mb-3 flex items-center justify-between gap-3 text-xs text-slate-500">
      <span>{article.category}</span>
      <span>{article.publication?.region || article.organization?.name}</span>
    </div>
    <h2 className="text-lg font-semibold leading-snug text-slate-900">{article.title}</h2>
    <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">
      {article.summary || article.content}
    </p>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => onRead(article)}
        className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
      >
        Read article
      </button>
      <button
        type="button"
        onClick={() => onBookmark(article)}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        {bookmarked ? "Remove bookmark" : "Save article"}
      </button>
    </div>
  </article>
);

const AudienceDashboardPage = () => {
  const { account, setAccount } = useAudience();
  const location = useLocation();
  const section = location.pathname.endsWith("/bookmarks")
    ? "bookmarks"
    : location.pathname.endsWith("/history")
      ? "history"
      : location.pathname.endsWith("/profile")
        ? "profile"
        : "discover";
  const workspaceBase = account?.accountType === "Participant"
    ? "/dashboard/participant"
    : "/dashboard/reader";
  const [articles, setArticles] = useState([]);
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [history, setHistory] = useState([]);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [query, setQuery] = useState(() => ({
    search: "",
    category: "",
    language: account?.preferences?.language || "",
    region: account?.preferences?.region || "",
  }));
  const [formQuery, setFormQuery] = useState(query);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [profile, setProfile] = useState({
    fullName: account?.fullName || "",
    language: account?.preferences?.language || "",
    region: account?.preferences?.region || "",
    categories: (account?.preferences?.categories || []).join(", "),
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAudienceLists = useCallback(async () => {
    const [bookmarksResponse, historyResponse] = await Promise.all([
      fetchAudienceBookmarks(),
      fetchAudienceHistory(),
    ]);
    const savedArticles = bookmarksResponse?.data?.articles || [];
    const historyItems = historyResponse?.data?.history || [];
    setBookmarkedIds(new Set(savedArticles.map((article) => article.id)));
    setHistory(historyItems);
    return { savedArticles, historyItems };
  }, []);

  useEffect(() => {
    setError("");
    setNotice("");
    setSelectedArticle(null);
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        if (section === "discover") {
          const response = await fetchPublishedArticles({ ...query, page: pagination.page });
          if (active) {
            setArticles(response?.data?.articles || []);
            setPagination(response?.data?.pagination || { page: 1, pages: 1, total: 0 });
          }
          try {
            const bookmarksResponse = await fetchAudienceBookmarks();
            if (active) {
              const savedArticles = bookmarksResponse?.data?.articles || [];
              setBookmarkedIds(new Set(savedArticles.map((article) => article.id)));
            }
          } catch (bookmarkError) {
            if (active) {
              setError(bookmarkError.message || "Unable to load your saved articles.");
            }
          }
        } else if (section === "bookmarks" || section === "history") {
          const { savedArticles, historyItems } = await loadAudienceLists();
          if (active) {
            setArticles(section === "bookmarks" ? savedArticles : historyItems.map((item) => item.article));
          }
        } else {
          if (active) {
            setProfile({
              fullName: account?.fullName || "",
              language: account?.preferences?.language || "",
              region: account?.preferences?.region || "",
              categories: (account?.preferences?.categories || []).join(", "),
            });
          }
        }
      } catch (requestError) {
        if (active) setError(requestError.message || "Unable to load reader content.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [account, loadAudienceLists, pagination.page, query, section]);

  const title = useMemo(() => ({
    discover: "Discover published news",
    bookmarks: "Your bookmarks",
    history: "Reading history",
    profile:
      account?.accountType === "Participant"
        ? "Participant preferences"
        : "Reader preferences",
  }[section]), [account?.accountType, section]);

  const handleRead = async (article) => {
    setError("");
    setNotice("");
    try {
      await recordAudienceReading(article.id);
      setSelectedArticle(article);
      setNotice("Reading history updated.");
      const historyResponse = await fetchAudienceHistory();
      setHistory(historyResponse?.data?.history || []);
    } catch (requestError) {
      setError(requestError.message || "Unable to open this published article.");
    }
  };

  const handleBookmark = async (article) => {
    setError("");
    setNotice("");
    try {
      if (bookmarkedIds.has(article.id)) {
        await removeAudienceBookmark(article.id);
        setBookmarkedIds((current) => {
          const next = new Set(current);
          next.delete(article.id);
          return next;
        });
        setArticles((current) => section === "bookmarks"
          ? current.filter((item) => item.id !== article.id)
          : current);
        setNotice("Article removed from bookmarks.");
      } else {
        await addAudienceBookmark(article.id);
        setBookmarkedIds((current) => new Set([...current, article.id]));
        setNotice("Article saved to bookmarks.");
      }
    } catch (requestError) {
      setError(requestError.message || "Unable to update bookmarks.");
    }
  };

  const applyFilters = (event) => {
    event.preventDefault();
    setQuery({
      search: formQuery.search.trim(),
      category: formQuery.category.trim(),
      language: formQuery.language.trim(),
      region: formQuery.region.trim(),
    });
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await updateAudienceProfile({
        fullName: profile.fullName,
        preferences: {
          language: profile.language,
          region: profile.region,
          categories: profile.categories.split(",").map((item) => item.trim()).filter(Boolean),
        },
      });
      setAccount(response?.data?.account || account);
      setNotice("Your profile and preferences have been saved.");
    } catch (requestError) {
      setError(requestError.message || "Unable to save profile changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700">{account?.accountType} workspace</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse published stories and manage your personal reading library.
          </p>
        </div>
        {section === "discover" && (
          <Link to={`${workspaceBase}/profile`} className="text-sm font-semibold text-blue-700 hover:underline">
            Edit reading preferences
          </Link>
        )}
      </div>

      {account?.accountType === "Participant" && (
        <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
          Participant accounts currently include reader tools only; no separate participation program is configured.
        </div>
      )}
      {error && <div role="alert" className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {notice && <div role="status" className="mb-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      {section === "profile" ? (
        <form onSubmit={saveProfile} className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          {[
            ["fullName", "Name"],
            ["language", "Preferred language"],
            ["region", "Preferred region"],
            ["categories", "Preferred categories (comma separated)"],
          ].map(([field, label]) => (
            <label key={field} className="block text-sm font-medium text-slate-700">
              {label}
              <input
                value={profile[field]}
                onChange={(event) => setProfile((current) => ({ ...current, [field]: event.target.value }))}
                required={field === "fullName"}
                maxLength={field === "fullName" ? 100 : 200}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
              />
            </label>
          ))}
          <button disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2.5 font-semibold text-white disabled:opacity-60">
            {saving ? "Saving..." : "Save preferences"}
          </button>
        </form>
      ) : (
        <>
          {section === "discover" && (
            <form onSubmit={applyFilters} className="mb-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                ["search", "Search articles"],
                ["category", "Category"],
                ["language", "Language"],
                ["region", "Region"],
              ].map(([field, label]) => (
                <label key={field} className="text-xs font-semibold text-slate-600">
                  {label}
                  <input
                    value={formQuery[field]}
                    onChange={(event) => setFormQuery((current) => ({ ...current, [field]: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                  />
                </label>
              ))}
              <button className="self-end rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                Search
              </button>
            </form>
          )}

          {selectedArticle && (
            <article className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="mb-3 text-sm font-semibold text-blue-700 hover:underline"
              >
                Back to articles
              </button>
              <p className="text-sm text-slate-500">{selectedArticle.category} · {selectedArticle.language}</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">{selectedArticle.title}</h2>
              {selectedArticle.summary && <p className="mt-3 text-lg leading-7 text-slate-700">{selectedArticle.summary}</p>}
              <div className="mt-5 whitespace-pre-wrap text-base leading-7 text-slate-800">
                {selectedArticle.content}
              </div>
              <button
                type="button"
                onClick={() => handleBookmark(selectedArticle)}
                className="mt-6 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50"
              >
                {bookmarkedIds.has(selectedArticle.id) ? "Remove bookmark" : "Save article"}
              </button>
            </article>
          )}

          {loading ? (
            <div role="status" className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Loading articles...
            </div>
          ) : !selectedArticle && articles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              {section === "discover"
                ? "No published articles match these filters."
                : section === "bookmarks"
                  ? "You have not saved any articles yet."
                  : "Your reading history is empty."}
            </div>
          ) : !selectedArticle ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {articles.map((article) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  bookmarked={bookmarkedIds.has(article.id)}
                  onBookmark={handleBookmark}
                  onRead={handleRead}
                />
              ))}
            </div>
          ) : null}
          {section === "discover" && !selectedArticle && pagination.pages > 1 && (
            <div className="mt-6 flex items-center justify-between">
              <span className="text-sm text-slate-500">
                Page {pagination.page} of {pagination.pages} · {pagination.total} articles
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loading || pagination.page <= 1}
                  onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={loading || pagination.page >= pagination.pages}
                  onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
          {section === "history" && history.length > 0 && (
            <p className="mt-4 text-xs text-slate-500">Showing your latest {history.length} published stories.</p>
          )}
        </>
      )}
    </div>
  );
};

export default AudienceDashboardPage;
