import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Globe,
  Rss,
} from "lucide-react";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchIndiaDistricts,
  fetchIndiaStates,
  fetchLanguages,
} from "../services/metaService.js";
import {
  fetchNewsSources,
  importManualNews,
  importNewsFromRss,
  importNewsFromUrl,
} from "../services/newsSourceService.js";
import {
  FALLBACK_LANGUAGES,
  applySourceLocationDistrictChange,
  applySourceLocationStateChange,
  buildSourceLocationLabel,
  languageLabel,
  resolveSourceLanguageInfo,
} from "../utils/bharatMeta.js";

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

const isValidHttpUrl = (raw) => {
  try {
    const parsed = new URL(String(raw || "").trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const NewsImportPage = () => {
  const { activeOrganization } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const [activeTab, setActiveTab] = useState("url");
  const [sources, setSources] = useState([]);
  const [states, setStates] = useState([]);
  const [manualDistricts, setManualDistricts] = useState([]);
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);
  const [submitting, setSubmitting] = useState(false);
  const [resultBanner, setResultBanner] = useState({ type: "", message: "" });

  const [urlForm, setUrlForm] = useState({
    url: "",
    headline: "",
    sourceId: "",
    category: "",
    language: "English",
  });

  const [rssForm, setRssForm] = useState({
    feedUrl: "",
    sourceName: "",
    limit: 10,
    category: "General",
    language: "English",
  });

  const [manualForm, setManualForm] = useState({
    headline: "",
    excerpt: "",
    content: "",
    author: "",
    originalUrl: "",
    sourceId: "",
    category: "General",
    language: "English",
    city: "",
    district: "",
    districtCode: "",
    state: "",
    stateCode: "",
    country: "India",
  });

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

  const isManualIndiaCountry =
    !manualForm.country.trim() ||
    manualForm.country.trim().toLowerCase() === "india";

  useEffect(() => {
    const code = manualForm.stateCode?.trim();
    if (!code || !isManualIndiaCountry) {
      setManualDistricts([]);
      return;
    }
    let active = true;
    fetchIndiaDistricts(code)
      .then((res) => {
        if (active) setManualDistricts(res?.data?.districts || []);
      })
      .catch(() => {
        if (active) setManualDistricts([]);
      });
    return () => {
      active = false;
    };
  }, [manualForm.stateCode, isManualIndiaCountry]);

  useEffect(() => {
    if (!orgId) return;
    fetchNewsSources({ limit: 50 })
      .then((res) => setSources(res?.data?.sources || []))
      .catch(() => setSources([]));
  }, [orgId]);

  const handleUrlSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const cleanUrl = urlForm.url.trim();
    if (!isValidHttpUrl(cleanUrl)) {
      setResultBanner({
        type: "error",
        message: "Please provide a valid HTTP or HTTPS article URL.",
      });
      return;
    }

    setSubmitting(true);
    setResultBanner({ type: "", message: "" });
    try {
      const res = await importNewsFromUrl({
        url: cleanUrl,
        ...(urlForm.headline.trim() && { headline: urlForm.headline.trim() }),
        ...(urlForm.sourceId && { sourceId: urlForm.sourceId }),
        ...(urlForm.category.trim() && { category: urlForm.category.trim() }),
        language: urlForm.language,
      });
      setResultBanner({
        type: "success",
        message: `Imported "${res?.data?.item?.headline}" to Collected News.`,
      });
      setUrlForm({
        url: "",
        headline: "",
        sourceId: "",
        category: "",
        language: "English",
      });
    } catch (err) {
      setResultBanner({
        type: "error",
        message: err?.message || "Failed to import from Article URL.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRssSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const cleanFeedUrl = rssForm.feedUrl.trim();
    if (!isValidHttpUrl(cleanFeedUrl)) {
      setResultBanner({
        type: "error",
        message: "Please provide a valid HTTP or HTTPS RSS/Atom feed URL.",
      });
      return;
    }

    const parsedLimit = Number.parseInt(rssForm.limit, 10);
    if (Number.isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      setResultBanner({
        type: "error",
        message: "Max items to import must be between 1 and 50.",
      });
      return;
    }

    setSubmitting(true);
    setResultBanner({ type: "", message: "" });
    try {
      const res = await importNewsFromRss({
        feedUrl: cleanFeedUrl,
        ...(rssForm.sourceName.trim() && {
          sourceName: rssForm.sourceName.trim(),
        }),
        limit: parsedLimit,
        category: rssForm.category,
        language: rssForm.language,
      });
      setResultBanner({
        type: "success",
        message: `Imported ${res?.data?.itemsImported || 0} items (${res?.data?.duplicatesSkipped || 0} duplicates skipped) from "${res?.data?.feedTitle || "RSS"}".`,
      });
      setRssForm((p) => ({ ...p, feedUrl: "" }));
    } catch (err) {
      setResultBanner({
        type: "error",
        message: err?.message || "Failed to import RSS feed URL.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const cleanHeadline = manualForm.headline.trim();
    if (cleanHeadline.length < 3) {
      setResultBanner({
        type: "error",
        message: "Headline must be at least 3 characters long.",
      });
      return;
    }

    const cleanOriginalUrl = manualForm.originalUrl.trim();
    if (cleanOriginalUrl && !isValidHttpUrl(cleanOriginalUrl)) {
      setResultBanner({
        type: "error",
        message: "Reference URL must begin with http:// or https://.",
      });
      return;
    }

    setSubmitting(true);
    setResultBanner({ type: "", message: "" });
    try {
      const locationLabel = buildSourceLocationLabel({
        city: manualForm.city,
        district: manualForm.district,
        state: manualForm.state,
        country: manualForm.country,
      });

      const res = await importManualNews({
        headline: cleanHeadline,
        excerpt: manualForm.excerpt.trim(),
        content: manualForm.content.trim(),
        author: manualForm.author.trim(),
        ...(cleanOriginalUrl && {
          originalUrl: cleanOriginalUrl,
        }),
        ...(manualForm.sourceId && { sourceId: manualForm.sourceId }),
        category: manualForm.category,
        language: resolveSourceLanguageInfo(manualForm.language, languages).name,
        location: {
          city: manualForm.city.trim(),
          district: manualForm.district.trim(),
          districtCode: manualForm.districtCode.trim(),
          state: manualForm.state.trim(),
          stateCode: manualForm.stateCode.trim(),
          country: manualForm.country.trim(),
          label: locationLabel,
        },
      });
      setResultBanner({
        type: "success",
        message: `Collected manual story "${res?.data?.item?.headline}".`,
      });
      setManualForm({
        headline: "",
        excerpt: "",
        content: "",
        author: "",
        originalUrl: "",
        sourceId: "",
        category: "General",
        language: "English",
        city: "",
        district: "",
        districtCode: "",
        state: "",
        stateCode: "",
        country: "India",
      });
    } catch (err) {
      setResultBanner({
        type: "error",
        message: err?.message || "Failed to save manual news entry.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:flex-row sm:items-center">
        <div>
          <Link
            to="/dashboard/news-sources"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B132B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to News Sources
          </Link>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B]">
            Manual &amp; URL News Import
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Safely ingest article metadata, on-demand RSS feeds, or field
            reporter submissions into your organization&apos;s Collected News
            queue.
          </p>
        </div>

        <Link
          to="/dashboard/collected-news"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
        >
          View Collected Queue →
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "url", label: "Import Article URL", icon: Globe },
          { id: "rss", label: "Import RSS Feed URL", icon: Rss },
          { id: "manual", label: "Manual News Entry", icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setResultBanner({ type: "", message: "" });
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                active
                  ? "bg-[#0B132B] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {resultBanner.message && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            resultBanner.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {resultBanner.type === "success" && (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {resultBanner.message}
          </span>
          <Link
            to="/dashboard/collected-news"
            className="font-semibold underline"
          >
            Open Collected News
          </Link>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        {activeTab === "url" && (
          <form onSubmit={handleUrlSubmit} className="space-y-4">
            <p className="text-xs text-slate-500">
              Extracts headline, meta description/excerpt, author, and canonical
              link cleanly with SSRF protection (never scrapes paywalled full
              text).
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="import-article-url"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Public Article URL *
                </label>
                <input
                  id="import-article-url"
                  type="url"
                  required
                  value={urlForm.url}
                  onChange={(e) =>
                    setUrlForm((p) => ({ ...p, url: e.target.value }))
                  }
                  placeholder="https://example.org/news/policy-update"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="import-url-headline"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Headline Override (Optional)
                </label>
                <input
                  id="import-url-headline"
                  type="text"
                  value={urlForm.headline}
                  onChange={(e) =>
                    setUrlForm((p) => ({ ...p, headline: e.target.value }))
                  }
                  placeholder="Leave blank to extract from page title"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="import-url-source"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Associate Registered Source (Optional)
                </label>
                <select
                  id="import-url-source"
                  value={urlForm.sourceId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const chosen = sources.find((s) => s._id === nextId);
                    setUrlForm((p) => ({
                      ...p,
                      sourceId: nextId,
                      ...(chosen?.language && {
                        language: resolveSourceLanguageInfo(
                          chosen.language,
                          languages
                        ).name,
                      }),
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Auto-detect hostname</option>
                  {sources.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                      {s.location?.state ? ` (${s.location.state})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="import-url-category"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Category Hint
                </label>
                <input
                  id="import-url-category"
                  type="text"
                  value={urlForm.category}
                  onChange={(e) =>
                    setUrlForm((p) => ({ ...p, category: e.target.value }))
                  }
                  placeholder="Optional (auto-categorized if blank)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="import-url-language"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Language
                </label>
                <select
                  id="import-url-language"
                  value={urlForm.language}
                  onChange={(e) =>
                    setUrlForm((p) => ({ ...p, language: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {languages.map((lang) => (
                    <option key={lang.code || lang.name} value={lang.name}>
                      {languageLabel(lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0B132B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting ? "Importing..." : "Import URL Metadata"}
            </button>
          </form>
        )}

        {activeTab === "rss" && (
          <form onSubmit={handleRssSubmit} className="space-y-4">
            <p className="text-xs text-slate-500">
              Import items directly from a valid public RSS 2.0 or Atom feed URL
              with duplicate skipping and automatic category classification.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="import-rss-feed-url"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  RSS / Atom Feed URL *
                </label>
                <input
                  id="import-rss-feed-url"
                  type="url"
                  required
                  value={rssForm.feedUrl}
                  onChange={(e) =>
                    setRssForm((p) => ({ ...p, feedUrl: e.target.value }))
                  }
                  placeholder="https://example.org/rss.xml"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="import-rss-source-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Source Label (Optional)
                </label>
                <input
                  id="import-rss-source-name"
                  type="text"
                  maxLength={160}
                  value={rssForm.sourceName}
                  onChange={(e) =>
                    setRssForm((p) => ({ ...p, sourceName: e.target.value }))
                  }
                  placeholder="Regional Wire Feed"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="import-rss-limit"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Max Items to Import *
                </label>
                <input
                  id="import-rss-limit"
                  type="number"
                  required
                  min={1}
                  max={50}
                  value={rssForm.limit}
                  onChange={(e) =>
                    setRssForm((p) => ({ ...p, limit: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="import-rss-category"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Default Category
                </label>
                <select
                  id="import-rss-category"
                  value={rssForm.category}
                  onChange={(e) =>
                    setRssForm((p) => ({ ...p, category: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="import-rss-language"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Language
                </label>
                <select
                  id="import-rss-language"
                  value={rssForm.language}
                  onChange={(e) =>
                    setRssForm((p) => ({ ...p, language: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {languages.map((lang) => (
                    <option key={lang.code || lang.name} value={lang.name}>
                      {languageLabel(lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0B132B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting ? "Fetching & Importing Feed..." : "Import RSS Items"}
            </button>
          </form>
        )}

        {activeTab === "manual" && (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="manual-headline"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Headline *
                </label>
                <input
                  id="manual-headline"
                  type="text"
                  required
                  minLength={3}
                  maxLength={260}
                  value={manualForm.headline}
                  onChange={(e) =>
                    setManualForm((p) => ({ ...p, headline: e.target.value }))
                  }
                  placeholder="Municipal water pipeline upgrade announced..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="manual-excerpt"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Short Excerpt / Lead Summary
                </label>
                <textarea
                  id="manual-excerpt"
                  rows={2}
                  maxLength={2500}
                  value={manualForm.excerpt}
                  onChange={(e) =>
                    setManualForm((p) => ({ ...p, excerpt: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="manual-content"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Press Release / Field Notes Content
                </label>
                <textarea
                  id="manual-content"
                  rows={4}
                  maxLength={20000}
                  value={manualForm.content}
                  onChange={(e) =>
                    setManualForm((p) => ({ ...p, content: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-author"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Reporter / Attribution Author
                </label>
                <input
                  id="manual-author"
                  type="text"
                  maxLength={160}
                  value={manualForm.author}
                  onChange={(e) =>
                    setManualForm((p) => ({ ...p, author: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-original-url"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Reference URL (Optional)
                </label>
                <input
                  id="manual-original-url"
                  type="url"
                  value={manualForm.originalUrl}
                  onChange={(e) =>
                    setManualForm((p) => ({
                      ...p,
                      originalUrl: e.target.value,
                    }))
                  }
                  placeholder="https://example.org/release"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-category"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Category
                </label>
                <select
                  id="manual-category"
                  value={manualForm.category}
                  onChange={(e) =>
                    setManualForm((p) => ({ ...p, category: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="manual-language"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Language
                </label>
                <select
                  id="manual-language"
                  value={manualForm.language}
                  onChange={(e) =>
                    setManualForm((p) => ({ ...p, language: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {languages.map((lang) => (
                    <option key={lang.code || lang.name} value={lang.name}>
                      {languageLabel(lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="manual-country"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Country
                  </label>
                  <input
                    id="manual-country"
                    type="text"
                    maxLength={80}
                    value={manualForm.country}
                    onChange={(e) =>
                      setManualForm((p) => ({ ...p, country: e.target.value }))
                    }
                    placeholder="India"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-state"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    State / UT
                  </label>
                  {isManualIndiaCountry && states.length > 0 ? (
                    <select
                      id="manual-state"
                      value={manualForm.stateCode || manualForm.state}
                      onChange={(e) =>
                        setManualForm((p) =>
                          applySourceLocationStateChange(p, e.target.value, states)
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    >
                      <option value="">Select State / UT</option>
                      {states.map((st) => (
                        <option key={st.code} value={st.code}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="manual-state"
                      type="text"
                      maxLength={80}
                      value={manualForm.state}
                      onChange={(e) =>
                        setManualForm((p) =>
                          applySourceLocationStateChange(p, e.target.value, states)
                        )
                      }
                      placeholder="Gujarat"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label
                    htmlFor="manual-district"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    District
                  </label>
                  {isManualIndiaCountry && states.length > 0 ? (
                    <select
                      id="manual-district"
                      value={manualForm.districtCode || manualForm.district}
                      disabled={!manualForm.stateCode}
                      onChange={(e) =>
                        setManualForm((p) =>
                          applySourceLocationDistrictChange(
                            p,
                            e.target.value,
                            manualDistricts
                          )
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                    >
                      <option value="">
                        {manualForm.stateCode
                          ? "Select District"
                          : "Select state first"}
                      </option>
                      {manualDistricts.map((dist) => (
                        <option
                          key={dist.code || dist.name}
                          value={dist.code || dist.name}
                        >
                          {dist.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="manual-district"
                      type="text"
                      maxLength={120}
                      value={manualForm.district}
                      onChange={(e) =>
                        setManualForm((p) =>
                          applySourceLocationDistrictChange(
                            p,
                            e.target.value,
                            manualDistricts
                          )
                        )
                      }
                      placeholder="District"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label
                    htmlFor="manual-city"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    City (Optional)
                  </label>
                  <input
                    id="manual-city"
                    type="text"
                    maxLength={80}
                    value={manualForm.city}
                    onChange={(e) =>
                      setManualForm((p) => ({ ...p, city: e.target.value }))
                    }
                    placeholder="Surat"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0B132B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Submit Manual News Entry"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default NewsImportPage;
