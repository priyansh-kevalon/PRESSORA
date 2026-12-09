import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Newspaper,
  Search,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchNewspaperCategories,
  fetchNewspapers,
} from "../services/newspaperService.js";
import { createEdition } from "../services/editionService.js";
import { fetchRecentArticles } from "../services/dashboardService.js";
import { fetchIndiaStates, fetchIndiaDistricts, fetchLanguages } from "../services/metaService.js";
import {
  DEFAULT_EDITION_DISTRIBUTION,
  FALLBACK_LANGUAGES,
  applyEditionDistributionUpdate,
  buildEditionPayload,
  findMatchingLanguage,
  formatEditionCoverageDisplay,
  languageLabel,
} from "../utils/bharatMeta.js";

const STEPS = [
  { id: 1, label: "Select Newspaper" },
  { id: 2, label: "Name & Edition Code" },
  { id: 3, label: "Date, Region & Language" },
  { id: 4, label: "Select Categories" },
  { id: 5, label: "Select Articles" },
  { id: 6, label: "Review & Save" },
];

const CreateEditionPage = () => {
  const [searchParams] = useSearchParams();
  const initialNewspaperId = searchParams.get("newspaperId") || "";
  const navigate = useNavigate();
  const { activeOrganization } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const [step, setStep] = useState(1);
  const [loadingInit, setLoadingInit] = useState(true);
  const [newspapers, setNewspapers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [approvedArticles, setApprovedArticles] = useState([]);
  const [loadingStepData, setLoadingStepData] = useState(false);

  const [selectedNewspaperId, setSelectedNewspaperId] =
    useState(initialNewspaperId);
  const [name, setName] = useState("");
  const [editionCode, setEditionCode] = useState("");
  const [publicationDate, setPublicationDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [language, setLanguage] = useState("English");
  const [languageCode, setLanguageCode] = useState("en");
  const [region, setRegion] = useState("National");
  const [distribution, setDistribution] = useState({ ...DEFAULT_EDITION_DISTRIBUTION });
  const [timezone, setTimezone] = useState("UTC");
  const [pageCount, setPageCount] = useState(8);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedArticleIds, setSelectedArticleIds] = useState([]);
  const [articleSearch, setArticleSearch] = useState("");

  const [statesMeta, setStatesMeta] = useState([]);
  const [districtsMeta, setDistrictsMeta] = useState([]);
  const [languagesMeta, setLanguagesMeta] = useState([]);
  const [districtsLoading, setDistrictsLoading] = useState(false);

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!orgId) {
      setLoadingInit(false);
      return;
    }

    let active = true;
    setLoadingInit(true);
    Promise.all([
      fetchNewspapers({ limit: 50 }),
      fetchRecentArticles({
        organizationId: orgId,
        status: "Approved",
        limit: 50,
      }),
    ])
      .then(([npRes, artRes]) => {
        if (!active) return;
        const list = (npRes?.data?.newspapers || []).filter(
          (n) => n.status !== "Archived"
        );
        setNewspapers(list);
        setApprovedArticles(artRes?.data?.articles || []);
        const preselected =
          list.find((n) => n.id === initialNewspaperId) || list[0] || null;
        if (preselected && !selectedNewspaperId) {
          setSelectedNewspaperId(preselected.id);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load publications.");
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });

    return () => {
      active = false;
    };
  }, [orgId, initialNewspaperId, selectedNewspaperId]);

  const selectedNewspaper = useMemo(
    () => newspapers.find((n) => n.id === selectedNewspaperId) || null,
    [newspapers, selectedNewspaperId]
  );

  const loadCategoriesForNewspaper = useCallback(async (npId) => {
    if (!npId) {
      setCategories([]);
      return;
    }
    setLoadingStepData(true);
    try {
      const res = await fetchNewspaperCategories(npId, { status: "active" });
      const cats = res?.data?.categories || [];
      setCategories(cats);
      setSelectedCategories(cats.map((c) => c.id));
    } catch {
      setCategories([]);
    } finally {
      setLoadingStepData(false);
    }
  }, []);

  useEffect(() => {
    if (selectedNewspaper) {
      const matchedLang = findMatchingLanguage(
        selectedNewspaper.languageCode || selectedNewspaper.language || "English",
        languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES
      );
      setLanguage(selectedNewspaper.language || matchedLang?.name || "English");
      setLanguageCode(selectedNewspaper.languageCode || matchedLang?.code || "en");
      setTimezone(selectedNewspaper.timezone || "UTC");
      const npDist = selectedNewspaper.distribution || {};
      setRegion(selectedNewspaper.region || npDist.state || "National");
      setDistribution({
        state: npDist.state || "",
        district: npDist.district || "",
        city: npDist.city || "",
        areaLabel: npDist.areaLabel || "",
      });
      loadCategoriesForNewspaper(selectedNewspaper.id);
      setSelectedArticleIds([]);
    }
  }, [selectedNewspaper, loadCategoriesForNewspaper, languagesMeta]);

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
    const stateVal = (distribution.state || "").trim();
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
  }, [distribution.state, statesMeta]);

  const eligibleArticles = useMemo(() => {
    if (!selectedNewspaper) return [];
    const catIds = new Set(categories.map((c) => c.id));
    const catNames = new Set(categories.map((c) => c.name.toLowerCase()));
    const needle = articleSearch.trim().toLowerCase();

    return approvedArticles.filter((art) => {
      if (art.newspaper?.id && art.newspaper.id !== selectedNewspaper.id) {
        return false;
      }
      if (categories.length > 0) {
        const matchesCat =
          (art.category?.id && catIds.has(art.category.id)) ||
          (!art.category && catNames.has((art.section || "").toLowerCase()));
        if (!matchesCat) return false;
      }
      if (needle) {
        return (
          art.title.toLowerCase().includes(needle) ||
          (art.section || "").toLowerCase().includes(needle)
        );
      }
      return true;
    });
  }, [approvedArticles, selectedNewspaper, categories, articleSearch]);

  const toggleCategory = (catId) => {
    setSelectedCategories((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
        : [...prev, catId]
    );
  };

  const toggleArticle = (artId) => {
    setSelectedArticleIds((prev) =>
      prev.includes(artId)
        ? prev.filter((id) => id !== artId)
        : [...prev, artId]
    );
  };

  const validateCurrentStep = () => {
    if (step === 1 && !selectedNewspaperId) {
      return "Please select a newspaper for this edition.";
    }
    if (step === 2) {
      if (name.trim().length < 2) {
        return "Edition name must be at least 2 characters.";
      }
      const code = editionCode.trim().toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code)) {
        return "Edition code must be 2–40 characters using uppercase letters, numbers, hyphens, or underscores.";
      }
    }
    if (step === 3) {
      if (!publicationDate) return "Publication date is required.";
      if (!language.trim()) return "Language is required.";
      if (!timezone.trim()) return "Timezone is required.";
      if (distribution.district && !distribution.state) {
        return "Select a state before selecting a district.";
      }
    }
    return "";
  };

  const handleLanguageChange = (codeOrName) => {
    const catalog = languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES;
    const matched = findMatchingLanguage(codeOrName, catalog);
    if (matched) {
      setLanguageCode(matched.code);
      setLanguage(matched.name);
    } else {
      setLanguageCode(codeOrName);
    }
    if (error) setError("");
  };

  const handleDistributionChange = (field, value) => {
    setDistribution((prev) =>
      applyEditionDistributionUpdate(prev, field, value, statesMeta, districtsMeta)
    );
    if (error) setError("");
  };

  const handleNext = () => {
    const msg = validateCurrentStep();
    if (msg) {
      setError(msg);
      return;
    }
    setError("");
    setStep((prev) => Math.min(prev + 1, 6));
  };

  const handleSave = async () => {
    setSubmitting(true);
    setError("");
    try {
      const payload = buildEditionPayload(
        {
          newspaperId: selectedNewspaperId,
          name,
          editionCode,
          publicationDate,
          language,
          languageCode,
          region,
          distribution,
          timezone,
          pageCount,
          categories: selectedCategories,
          selectedArticleIds,
        },
        { states: statesMeta, districts: districtsMeta, languages: languagesMeta }
      );
      const res = await createEdition(payload);
      const created = res?.data?.edition || res?.edition;
      navigate(`/dashboard/editions/${created.id}`, { replace: true });
    } catch (err) {
      setError(err.message || "Unable to create edition.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <LoadingSpinner label="Preparing edition builder..." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/dashboard/editions"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B132B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Editions</span>
        </Link>
        <span className="text-xs font-semibold text-slate-500">
          Step {step} of 6 — {STEPS[step - 1].label}
        </span>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-[#0B132B] px-6 py-5 text-white">
          <h1 className="font-serif text-2xl font-bold">Create Newspaper Edition</h1>
          <p className="mt-1 text-xs text-slate-300">
            Configure publication schedule, newspaper sections, and initial approved articles.
          </p>
        </div>

        {/* Progress Bar */}
        <div className="border-b border-slate-100 bg-slate-50 px-6 py-3">
          <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {STEPS.map((item) => {
              const done = step > item.id;
              const active = step === item.id;
              return (
                <li key={item.id} className="flex items-center gap-1.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      done
                        ? "bg-emerald-600 text-white"
                        : active
                        ? "bg-[#0B132B] text-white"
                        : "border border-slate-300 bg-white text-slate-400"
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : item.id}
                  </span>
                  <span
                    className={`hidden truncate text-[11px] font-medium md:inline ${
                      active ? "text-[#0B132B]" : "text-slate-500"
                    }`}
                  >
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="p-6">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                1. Select Newspaper Masthead
              </h2>
              {newspapers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-600">
                  <Newspaper className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 font-semibold text-[#0B132B]">
                    No active newspapers available
                  </p>
                  <p className="mt-1">
                    Create an active newspaper before creating an edition.
                  </p>
                  <Link
                    to="/dashboard/newspapers"
                    className="mt-3 inline-block rounded-lg bg-[#0B132B] px-4 py-2 font-semibold text-white"
                  >
                    Go to Newspapers
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {newspapers.map((np) => {
                    const selected = np.id === selectedNewspaperId;
                    return (
                      <button
                        key={np.id}
                        type="button"
                        onClick={() => setSelectedNewspaperId(np.id)}
                        className={`rounded-xl border p-4 text-left transition ${
                          selected
                            ? "border-blue-700 bg-blue-50/50 ring-2 ring-blue-700/20"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <p className="font-serif text-base font-bold text-[#0B132B]">
                          {np.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {np.language} · {np.publicationFrequency} · {np.timezone}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                2. Edition Name & Edition Code
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ed-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Edition Name *
                  </label>
                  <input
                    id="ed-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Morning Metro Edition - Dec 2"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ed-code"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Edition Code *
                  </label>
                  <input
                    id="ed-code"
                    type="text"
                    value={editionCode}
                    onChange={(e) =>
                      setEditionCode(e.target.value.toUpperCase())
                    }
                    placeholder="e.g. MC-2026-1202-AM"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm uppercase text-[#0B132B]"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Unique identifier within {selectedNewspaper?.name}.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                3. Publication Date, Language, Region & Timezone
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ed-date"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Publication Date *
                  </label>
                  <input
                    id="ed-date"
                    type="date"
                    value={publicationDate}
                    onChange={(e) => setPublicationDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ed-pages"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Target Page Count
                  </label>
                  <input
                    id="ed-pages"
                    type="number"
                    min={1}
                    max={500}
                    value={pageCount}
                    onChange={(e) => setPageCount(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ed-lang"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Edition Language *
                  </label>
                  <select
                    id="ed-lang"
                    value={languageCode || ""}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0B132B]"
                  >
                    <option value="">Select edition language</option>
                    {(languagesMeta.length ? languagesMeta : FALLBACK_LANGUAGES).map((lang) => (
                      <option key={lang.code || lang.name} value={lang.code || lang.name}>
                        {languageLabel(lang) || lang.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="ed-lang-code"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Language Code
                  </label>
                  <input
                    id="ed-lang-code"
                    type="text"
                    value={languageCode}
                    onChange={(e) => setLanguageCode(e.target.value.toLowerCase())}
                    placeholder="e.g. hi, gu, mr, en"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ed-state"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    State / UT
                  </label>
                  <select
                    id="ed-state"
                    value={distribution.state}
                    onChange={(e) => handleDistributionChange("state", e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0B132B]"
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
                  <label
                    htmlFor="ed-district"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    District
                  </label>
                  <select
                    id="ed-district"
                    value={distribution.district}
                    disabled={!distribution.state || districtsLoading}
                    onChange={(e) => handleDistributionChange("district", e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0B132B] disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">
                      {districtsLoading
                        ? "Loading districts..."
                        : distribution.state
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
                  <label
                    htmlFor="ed-city"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    City
                  </label>
                  <input
                    id="ed-city"
                    type="text"
                    value={distribution.city}
                    onChange={(e) => handleDistributionChange("city", e.target.value)}
                    placeholder="e.g. Surat"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ed-area"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Area / Locality Label
                  </label>
                  <input
                    id="ed-area"
                    type="text"
                    value={distribution.areaLabel}
                    onChange={(e) => handleDistributionChange("areaLabel", e.target.value)}
                    placeholder="e.g. South Zone & Coastal"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ed-region"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Region / Distribution Zone
                  </label>
                  <input
                    id="ed-region"
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="e.g. National, Northeast Metro"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ed-tz"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Timezone *
                  </label>
                  <input
                    id="ed-tz"
                    type="text"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                4. Select Newspaper Categories
              </h2>
              {loadingStepData ? (
                <LoadingSpinner label="Loading newspaper categories..." />
              ) : categories.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-600">
                  No categories configured yet for {selectedNewspaper?.name}. You can still proceed and manage categories later in Newspaper Details.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {categories.map((cat) => {
                    const checked = selectedCategories.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-xs transition ${
                          checked
                            ? "border-[#0B132B] bg-slate-50"
                            : "border-slate-200 hover:bg-slate-50/50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat.id)}
                          className="h-4 w-4 rounded border-slate-300 text-[#0B132B]"
                        />
                        <div>
                          <p className="font-semibold text-[#0B132B]">
                            {cat.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            /{cat.slug}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                    5. Select Eligible Approved Articles ({selectedArticleIds.length}{" "}
                    selected)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Only Approved articles scoped to this organization and compatible with {selectedNewspaper?.name} appear below.
                  </p>
                </div>
                <div className="relative sm:w-64">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="search"
                    value={articleSearch}
                    onChange={(e) => setArticleSearch(e.target.value)}
                    placeholder="Filter approved articles..."
                    className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs"
                  />
                </div>
              </div>

              {eligibleArticles.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-5 text-xs text-slate-600">
                  No eligible Approved articles match this newspaper yet. You can save this Draft edition and attach Approved articles afterward in Edition Workspace.
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {eligibleArticles.map((art) => {
                    const checked = selectedArticleIds.includes(art.id);
                    return (
                      <label
                        key={art.id}
                        className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 text-xs ${
                          checked
                            ? "border-blue-700 bg-blue-50/50"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleArticle(art.id)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                          />
                          <div>
                            <p className="font-semibold text-[#0B132B]">
                              {art.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {art.category?.name || art.section} ·{" "}
                              {art.language || "English"} · By{" "}
                              {art.author?.fullName || "Author"}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                          {art.status}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4 text-xs">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                6. Review & Save Edition
              </h2>
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-slate-500">Newspaper</p>
                  <p className="font-semibold text-[#0B132B]">
                    {selectedNewspaper?.name}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Edition Name & Code</p>
                  <p className="font-semibold text-[#0B132B]">
                    {name} ({editionCode})
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Schedule, Language &amp; Coverage</p>
                  <p className="font-semibold text-[#0B132B]">
                    {publicationDate} · {language}
                    {languageCode ? ` (${languageCode})` : ""} · {timezone}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Coverage: {formatEditionCoverageDisplay({ distribution, region })} · Region: {region}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Configuration</p>
                  <p className="font-semibold text-[#0B132B]">
                    {selectedCategories.length} categories ·{" "}
                    {selectedArticleIds.length} approved articles · {pageCount}{" "}
                    pages
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              setError("");
              if (step > 1) setStep((s) => s - 1);
              else navigate("/dashboard/editions");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>{step > 1 ? "Back" : "Cancel"}</span>
          </button>

          {step < 6 ? (
            <button
              type="button"
              disabled={newspapers.length === 0}
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
            >
              <span>Next Step</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>{submitting ? "Creating Edition..." : "Save Draft Edition"}</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
};

export default CreateEditionPage;
