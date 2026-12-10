import { useEffect, useMemo, useState } from "react";
import { FilePlus2, Globe, ImagePlus, Loader2, MapPin, X } from "lucide-react";
import MediaAssetPicker from "./MediaAssetPicker.jsx";
import SafeMediaImage from "../common/SafeMediaImage.jsx";
import { createDashboardArticle } from "../../services/dashboardService.js";
import {
  fetchNewspaperCategories,
  fetchNewspapers,
} from "../../services/newspaperService.js";
import { fetchIndiaDistricts, fetchIndiaStates, fetchLanguages } from "../../services/metaService.js";
import {
  FALLBACK_LANGUAGES,
  buildArticleCreatePayload,
  languageLabel,
  resolveLanguageSelection,
} from "../../utils/bharatMeta.js";
import { useOrganization } from "../../hooks/useOrganization.js";

const SECTIONS = ["General", "World", "Markets", "Policy", "Technology", "Culture"];

const CreateArticleModal = ({ open, onClose, onCreated }) => {
  const { activeOrganization } = useOrganization();
  const [title, setTitle] = useState("");
  const [section, setSection] = useState("General");
  const [language, setLanguage] = useState("English");
  const [languageTouched, setLanguageTouched] = useState(false);
  const [newspaperId, setNewspaperId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [featuredImage, setFeaturedImage] = useState({
    url: "",
    caption: "",
    altText: "",
  });
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [status, setStatus] = useState("Draft");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [newspapers, setNewspapers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [statesMeta, setStatesMeta] = useState([]);
  const [districtsMeta, setDistrictsMeta] = useState([]);
  const [languagesMeta, setLanguagesMeta] = useState([]);

  useEffect(() => {
    if (!open || !activeOrganization?.id) return;
    let active = true;
    setLanguageTouched(false);
    Promise.all([
      fetchNewspapers({ limit: 50 }),
      fetchIndiaStates().catch(() => null),
      fetchLanguages().catch(() => null),
    ])
      .then(([npRes, statesRes, languagesRes]) => {
        if (!active) return;
        const list = (npRes?.data?.newspapers || []).filter(
          (n) => n.status !== "Archived"
        );
        setNewspapers(list);
        setStatesMeta(statesRes?.data?.states || []);
        setLanguagesMeta(languagesRes?.data?.languages || []);
      })
      .catch(() => {
        if (active) setNewspapers([]);
      });
    return () => {
      active = false;
    };
  }, [open, activeOrganization?.id]);

  useEffect(() => {
    if (!open || !stateFilter) {
      setDistrictsMeta([]);
      return;
    }
    const stObj = statesMeta.find(
      (s) => s.name === stateFilter || s.code === stateFilter
    );
    const stateCode = stObj?.code || stateFilter;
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
  }, [open, stateFilter, statesMeta]);

  const filteredNewspapers = useMemo(() => {
    return newspapers.filter((np) => {
      if (stateFilter) {
        const st = String(np?.distribution?.state || "").toLowerCase();
        if (st !== stateFilter.toLowerCase()) return false;
      }
      if (districtFilter) {
        const dist = String(np?.distribution?.district || "").toLowerCase();
        if (dist !== districtFilter.toLowerCase()) return false;
      }
      return true;
    });
  }, [newspapers, stateFilter, districtFilter]);

  const selectedNewspaper = useMemo(
    () => newspapers.find((n) => n.id === newspaperId) || null,
    [newspapers, newspaperId]
  );

  useEffect(() => {
    if (selectedNewspaper && !languageTouched && selectedNewspaper.language) {
      setLanguage(selectedNewspaper.language);
    }
  }, [selectedNewspaper, languageTouched]);

  useEffect(() => {
    if (!newspaperId) {
      setCategories([]);
      setCategoryId("");
      return;
    }
    let active = true;
    fetchNewspaperCategories(newspaperId, { status: "active" })
      .then((res) => {
        if (!active) return;
        const list = res?.data?.categories || [];
        setCategories(list);
        setCategoryId("");
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, [newspaperId]);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (title.trim().length < 3) {
      setError("Article headline must be at least 3 characters.");
      return;
    }

    const selectedCat = categories.find((c) => c.id === categoryId);
    const { language: resolvedLanguage, languageCode: resolvedLanguageCode } =
      resolveLanguageSelection(
        language,
        languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES
      );

    setSubmitting(true);
    try {
      const response = await createDashboardArticle(
        buildArticleCreatePayload({
          title,
          section: selectedCat ? selectedCat.name : section,
          language: resolvedLanguage,
          languageCode: resolvedLanguageCode,
          newspaperId,
          categoryId,
          summary,
          content,
          featuredImage,
          status,
        })
      );
      setTitle("");
      setSummary("");
      setContent("");
      setFeaturedImage({ url: "", caption: "", altText: "" });
      setMediaPickerOpen(false);
      setStatus("Draft");
      setLanguage("English");
      setLanguageTouched(false);
      setStateFilter("");
      setDistrictFilter("");
      setNewspaperId("");
      setCategoryId("");
      onCreated?.(response?.data?.article);
      onClose();
    } catch (err) {
      setError(err.message || "Failed to create article.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-article-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="create-article-title"
                className="font-serif text-xl font-semibold text-[#0B132B]"
              >
                Create Newsroom Article
              </h2>
              <p className="text-xs text-slate-500">
                Saved directly to the active organization in MongoDB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="article-title"
              className="block text-xs font-semibold text-slate-700"
            >
              Headline *
            </label>
            <input
              id="article-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Central Banks Outline Cross-Border Liquidity Protocol"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              required
            />
          </div>

          {newspapers.length > 0 && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              {statesMeta.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="article-geo-state"
                      className="block text-[11px] font-semibold text-slate-600"
                    >
                      Filter Newspaper by State / UT
                    </label>
                    <select
                      id="article-geo-state"
                      value={stateFilter}
                      onChange={(e) => {
                        setStateFilter(e.target.value);
                        setDistrictFilter("");
                        setNewspaperId("");
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0B132B]"
                    >
                      <option value="">All States / UTs</option>
                      {statesMeta.map((st) => (
                        <option key={st.code} value={st.name}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="article-geo-district"
                      className="block text-[11px] font-semibold text-slate-600"
                    >
                      Filter by District
                    </label>
                    <select
                      id="article-geo-district"
                      value={districtFilter}
                      disabled={!stateFilter}
                      onChange={(e) => {
                        setDistrictFilter(e.target.value);
                        setNewspaperId("");
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0B132B] disabled:bg-slate-100 disabled:text-slate-400"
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
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="article-newspaper"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Newspaper (Optional)
                  </label>
                  <select
                    id="article-newspaper"
                    value={newspaperId}
                    onChange={(e) => setNewspaperId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
                  >
                    <option value="">Organization-wide</option>
                    {filteredNewspapers.map((np) => (
                      <option key={np.id} value={np.id}>
                        {np.name}
                        {np.distribution?.state ? ` (${np.distribution.state})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="article-category"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Newspaper Category
                  </label>
                  <select
                    id="article-category"
                    disabled={!newspaperId || categories.length === 0}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B] disabled:bg-slate-50"
                  >
                    <option value="">
                      {categories.length === 0
                        ? "No categories for selection"
                        : "Select category..."}
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedNewspaper && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1 font-medium text-[#0B132B]">
                    <MapPin className="h-3 w-3 text-[#2A9D8F]" />
                    {[
                      selectedNewspaper.distribution?.city,
                      selectedNewspaper.distribution?.district,
                      selectedNewspaper.distribution?.state,
                    ]
                      .filter(Boolean)
                      .join(", ") || "All Regions"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Globe className="h-3 w-3" />
                    Publication Primary: {selectedNewspaper.language || "English"}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {!categoryId && (
              <div>
                <label
                  htmlFor="article-section"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Section
                </label>
                <select
                  id="article-section"
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
                >
                  {SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="article-language"
                className="block text-xs font-semibold text-slate-700"
              >
                Primary Language{" "}
                {resolveLanguageSelection(language, languagesMeta).languageCode && (
                  <span className="ml-1 font-mono text-[10px] uppercase text-slate-500">
                    ({resolveLanguageSelection(language, languagesMeta).languageCode})
                  </span>
                )}
              </label>
              <select
                id="article-language"
                value={language}
                onChange={(e) => {
                  setLanguageTouched(true);
                  setLanguage(e.target.value);
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              >
                {(languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES).map((lang) => (
                  <option key={lang.code || lang.name} value={lang.name}>
                    {languageLabel(lang) || lang.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="article-status"
                className="block text-xs font-semibold text-slate-700"
              >
                Initial Status
              </label>
              <select
                id="article-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              >
                <option value="Draft">Draft</option>
                <option value="Submitted">Submit for Editorial Review</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="article-summary"
              className="block text-xs font-semibold text-slate-700"
            >
              Deck / Summary
            </label>
            <input
              id="article-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Concise two-line editorial summary for copy desk review..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Featured Image
                </h3>
                <p className="text-xs text-slate-500">
                  Optional article thumbnail and lead image.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMediaPickerOpen(true)}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
              >
                <ImagePlus size={15} />
                Choose Image
              </button>
            </div>

            {featuredImage.url && (
              <div className="space-y-2">
                <SafeMediaImage
                  src={featuredImage.url}
                  alt={featuredImage.altText || "Article featured image"}
                  className="max-h-48 w-full rounded-lg border border-slate-200 object-cover"
                  fallbackClassName="flex h-36 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400"
                  fallbackLabel="Featured image unavailable"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFeaturedImage({ url: "", caption: "", altText: "" })
                  }
                  className="text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  Remove image
                </button>
              </div>
            )}

            <div>
              <label
                htmlFor="article-image-caption"
                className="block text-xs font-semibold text-slate-700"
              >
                Image Caption
              </label>
              <input
                id="article-image-caption"
                type="text"
                maxLength={300}
                value={featuredImage.caption}
                onChange={(event) =>
                  setFeaturedImage((current) => ({
                    ...current,
                    caption: event.target.value,
                  }))
                }
                placeholder="Write an image caption..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="article-image-alt"
                className="block text-xs font-semibold text-slate-700"
              >
                Image Alt Text
              </label>
              <input
                id="article-image-alt"
                type="text"
                maxLength={240}
                value={featuredImage.altText}
                onChange={(event) =>
                  setFeaturedImage((current) => ({
                    ...current,
                    altText: event.target.value,
                  }))
                }
                placeholder="Describe the image for accessibility..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="article-content"
              className="block text-xs font-semibold text-slate-700"
            >
              Story Copy
            </label>
            <textarea
              id="article-content"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Draft body copy..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? "Saving..." : "Save Article"}</span>
            </button>
          </div>
        </form>
      </div>

      {mediaPickerOpen && (
        <MediaAssetPicker
          onSelect={setFeaturedImage}
          onClose={() => setMediaPickerOpen(false)}
        />
      )}
    </div>
  );
};

export default CreateArticleModal;
