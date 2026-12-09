import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  fetchIndiaDistricts,
  fetchIndiaStates,
  fetchLanguages,
} from "../../services/metaService.js";
import {
  FALLBACK_LANGUAGES,
  applySourceLocationDistrictChange,
  applySourceLocationStateChange,
  buildNewsSourcePayload,
  buildSourceLocationLabel,
  languageLabel,
  mapNewsSourceToFormState,
  resolveSourceLanguageInfo,
} from "../../utils/bharatMeta.js";

const SOURCE_TYPE_OPTIONS = [
  { value: "rss", label: "RSS Feed" },
  { value: "atom", label: "Atom Feed" },
  { value: "government", label: "Government / Official Feed" },
  { value: "trusted_website", label: "Trusted News Website" },
  { value: "local", label: "Local / Regional Source" },
  { value: "manual_url", label: "Manual URL Collection" },
  { value: "manual_entry", label: "Manual Desk Entry" },
];

const NewsSourceFormModal = ({
  initialSource = null,
  onClose,
  onSubmit,
  submitting = false,
  error = "",
}) => {
  const isEditing = Boolean(initialSource?._id);
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);
  const [loadingStates, setLoadingStates] = useState(true);
  const [loadingDistricts, setLoadingDistricts] = useState(false);

  const [form, setForm] = useState(() =>
    mapNewsSourceToFormState(initialSource, FALLBACK_LANGUAGES)
  );
  const languagesRef = useRef(languages);
  languagesRef.current = languages;

  useEffect(() => {
    setForm(mapNewsSourceToFormState(initialSource, languagesRef.current));
  }, [initialSource]);

  useEffect(() => {
    let active = true;
    setLoadingStates(true);
    Promise.allSettled([fetchIndiaStates(), fetchLanguages()]).then(
      ([statesRes, langRes]) => {
        if (!active) return;
        const loadedStates = statesRes.value?.data?.states;
        if (Array.isArray(loadedStates) && loadedStates.length > 0) {
          setStates(loadedStates);
          setForm((prev) => {
            if (prev.state && !prev.stateCode) {
              const matched = loadedStates.find(
                (s) =>
                  String(s.name || "").toLowerCase() ===
                  prev.state.toLowerCase()
              );
              if (matched?.code) {
                return {
                  ...prev,
                  state: matched.name,
                  stateCode: String(matched.code).toUpperCase(),
                };
              }
            }
            return prev;
          });
        }
        const loadedLanguages = langRes.value?.data?.languages;
        if (Array.isArray(loadedLanguages) && loadedLanguages.length > 0) {
          setLanguages(loadedLanguages);
        }
        setLoadingStates(false);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const isIndiaCountry =
    !form.country.trim() || form.country.trim().toLowerCase() === "india";

  useEffect(() => {
    const code = form.stateCode?.trim();
    if (!code || !isIndiaCountry) {
      setDistricts([]);
      return;
    }
    let active = true;
    setLoadingDistricts(true);
    fetchIndiaDistricts(code)
      .then((res) => {
        if (!active) return;
        const list = res?.data?.districts || [];
        setDistricts(list);
        setForm((prev) => {
          if (prev.district && !prev.districtCode) {
            const matched = list.find(
              (d) =>
                String(d.name || "").toLowerCase() ===
                prev.district.toLowerCase()
            );
            if (matched?.code) {
              return { ...prev, districtCode: String(matched.code) };
            }
          }
          return prev;
        });
      })
      .catch(() => {
        if (active) setDistricts([]);
      })
      .finally(() => {
        if (active) setLoadingDistricts(false);
      });
    return () => {
      active = false;
    };
  }, [form.stateCode, isIndiaCountry]);

  const selectedLanguageInfo = useMemo(
    () => resolveSourceLanguageInfo(form.language, languages),
    [form.language, languages]
  );

  const hasLegacyLanguageOption = useMemo(
    () =>
      Boolean(form.language) &&
      !languages.some(
        (l) =>
          String(l.name || "").toLowerCase() ===
            form.language.toLowerCase() ||
          String(l.code || "").toLowerCase() === form.language.toLowerCase()
      ),
    [form.language, languages]
  );

  const autoLocationLabel = useMemo(
    () =>
      buildSourceLocationLabel({
        city: form.city,
        district: form.district,
        state: form.state,
        country: form.country,
      }),
    [form.city, form.district, form.state, form.country]
  );

  const handleStateChange = (value) => {
    setForm((prev) => applySourceLocationStateChange(prev, value, states));
  };

  const handleDistrictChange = (value) => {
    setForm((prev) =>
      applySourceLocationDistrictChange(prev, value, districts)
    );
  };

  const handleLanguageChange = (value) => {
    const info = resolveSourceLanguageInfo(value, languages);
    setForm((prev) => ({
      ...prev,
      language: info.name,
      languageCode: info.code,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(buildNewsSourcePayload(form, languages));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B132B]/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0B132B]">
              {isEditing ? "Edit News Source" : "Add News Source"}
            </h2>
            <p className="text-xs text-slate-500">
              Configure RSS/Atom feeds or editorial intake sources. New sources
              start as Pending reliability verification.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B132B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Source Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Press Information Bureau (PIB)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Source Type *
              </label>
              <select
                value={form.sourceType}
                onChange={(e) =>
                  setForm({ ...form, sourceType: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {SOURCE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                RSS / Atom Feed URL{" "}
                {(form.sourceType === "rss" || form.sourceType === "atom") &&
                  "*"}
              </label>
              <input
                type="url"
                required={
                  form.sourceType === "rss" || form.sourceType === "atom"
                }
                value={form.feedUrl}
                onChange={(e) => setForm({ ...form, feedUrl: e.target.value })}
                placeholder="https://example.org/rss.xml"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Official Website URL
              </label>
              <input
                type="url"
                value={form.websiteUrl}
                onChange={(e) =>
                  setForm({ ...form, websiteUrl: e.target.value })
                }
                placeholder="https://example.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Default Category
              </label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Politics, Business, Local"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="source-language"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Source Language
                </label>
                {selectedLanguageInfo.code && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-600">
                    Code: {selectedLanguageInfo.code}
                  </span>
                )}
              </div>
              <select
                id="source-language"
                value={form.language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {hasLegacyLanguageOption && (
                  <option value={form.language}>{form.language}</option>
                )}
                {languages.map((lang) => (
                  <option key={lang.code || lang.name} value={lang.name}>
                    {languageLabel(lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="source-fetch-interval"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Fetch Interval (min)
              </label>
              <input
                id="source-fetch-interval"
                type="number"
                min={5}
                max={10080}
                value={form.fetchIntervalMinutes}
                onChange={(e) =>
                  setForm({ ...form, fetchIntervalMinutes: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0B132B]">
                Geographic Coverage (India / Regional)
              </p>
              {(form.stateCode || form.districtCode) && (
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-600">
                  {form.stateCode && (
                    <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200">
                      State Code: {form.stateCode}
                    </span>
                  )}
                  {form.districtCode && (
                    <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200">
                      District Code: {form.districtCode}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="source-country"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Country
                </label>
                <input
                  id="source-country"
                  type="text"
                  value={form.country}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      country: e.target.value,
                      district:
                        e.target.value.trim().toLowerCase() !== "india" &&
                        e.target.value.trim()
                          ? ""
                          : prev.district,
                      districtCode:
                        e.target.value.trim().toLowerCase() !== "india" &&
                        e.target.value.trim()
                          ? ""
                          : prev.districtCode,
                    }))
                  }
                  placeholder="India"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="source-state"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  State / UT
                </label>
                {isIndiaCountry && states.length > 0 ? (
                  <select
                    id="source-state"
                    value={form.stateCode || form.state}
                    disabled={loadingStates}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="">
                      {loadingStates ? "Loading states..." : "Select State / UT"}
                    </option>
                    {form.state &&
                      !form.stateCode &&
                      !states.some(
                        (s) =>
                          String(s.name || "").toLowerCase() ===
                          form.state.toLowerCase()
                      ) && (
                        <option value={form.state}>{form.state}</option>
                      )}
                    {states.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="source-state"
                    type="text"
                    value={form.state}
                    onChange={(e) => handleStateChange(e.target.value)}
                    placeholder="Gujarat"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="source-district"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  District
                </label>
                {isIndiaCountry && states.length > 0 ? (
                  <select
                    id="source-district"
                    value={form.districtCode || form.district}
                    disabled={!form.stateCode || loadingDistricts}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="">
                      {!form.stateCode
                        ? "Select state first"
                        : loadingDistricts
                          ? "Loading districts..."
                          : "All / State-wide"}
                    </option>
                    {form.district &&
                      !districts.some(
                        (d) =>
                          String(d.code || "").toLowerCase() ===
                            String(form.districtCode || "").toLowerCase() ||
                          String(d.name || "").toLowerCase() ===
                            form.district.toLowerCase()
                      ) && (
                        <option value={form.district}>{form.district}</option>
                      )}
                    {districts.map((dist) => (
                      <option key={dist.code || dist.name} value={dist.code || dist.name}>
                        {dist.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="source-district"
                    type="text"
                    value={form.district}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    placeholder="District"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="source-city"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  City / Town
                </label>
                <input
                  id="source-city"
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Ahmedabad"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="source-location-label"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Coverage Label (Optional)
                </label>
                <input
                  id="source-location-label"
                  type="text"
                  maxLength={140}
                  value={form.locationLabel}
                  onChange={(e) =>
                    setForm({ ...form, locationLabel: e.target.value })
                  }
                  placeholder={autoLocationLabel || "e.g., Ahmedabad, Gujarat, India"}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Editorial Description / Beat Notes
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Official press releases and municipal notifications..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.autoFetchEnabled}
                onChange={(e) =>
                  setForm({ ...form, autoFetchEnabled: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Enable Scheduled Auto-Fetch
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Source Active
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0B132B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Create Source"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default NewsSourceFormModal;
