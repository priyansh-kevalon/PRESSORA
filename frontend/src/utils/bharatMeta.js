export const FALLBACK_LANGUAGES = [
  { code: "en", name: "English", nativeName: "English", script: "Latin", direction: "ltr", fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif", isIndian: false },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif", isIndian: true },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", script: "Gujarati", direction: "ltr", fontStack: "'Noto Sans Gujarati', 'Noto Serif Gujarati', Shruti, 'Gujarati MT', sans-serif", isIndian: true },
  { code: "mr", name: "Marathi", nativeName: "मराठी", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif", isIndian: true },
  { code: "bn", name: "Bengali", nativeName: "বাংলা", script: "Bengali", direction: "ltr", fontStack: "'Noto Sans Bengali', 'Noto Serif Bengali', Vrinda, 'Bangla MN', sans-serif", isIndian: true },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", script: "Tamil", direction: "ltr", fontStack: "'Noto Sans Tamil', 'Noto Serif Tamil', Latha, 'Tamil MN', sans-serif", isIndian: true },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", script: "Telugu", direction: "ltr", fontStack: "'Noto Sans Telugu', 'Noto Serif Telugu', Gautami, 'Telugu MN', sans-serif", isIndian: true },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", script: "Kannada", direction: "ltr", fontStack: "'Noto Sans Kannada', 'Noto Serif Kannada', Tunga, 'Kannada MN', sans-serif", isIndian: true },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", script: "Malayalam", direction: "ltr", fontStack: "'Noto Sans Malayalam', 'Noto Serif Malayalam', Kartika, 'Malayalam MN', sans-serif", isIndian: true },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ", script: "Gurmukhi", direction: "ltr", fontStack: "'Noto Sans Gurmukhi', 'Noto Serif Gurmukhi', Raavi, 'Gurmukhi MN', sans-serif", isIndian: true },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ", script: "Odia", direction: "ltr", fontStack: "'Noto Sans Oriya', 'Noto Serif Oriya', Kalinga, 'Oriya MN', sans-serif", isIndian: true },
  { code: "as", name: "Assamese", nativeName: "অসমীয়া", script: "Bengali-Assamese", direction: "ltr", fontStack: "'Noto Sans Bengali', 'Noto Serif Bengali', Vrinda, sans-serif", isIndian: true },
  { code: "ur", name: "Urdu", nativeName: "اردو", script: "Arabic", direction: "rtl", fontStack: "'Noto Nastaliq Urdu', 'Noto Sans Arabic', 'Jameel Noori Nastaleeq', 'Urdu Typesetting', serif", isIndian: true },
  { code: "sa", name: "Sanskrit", nativeName: "संस्कृतम्", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif", isIndian: true },
  { code: "ks", name: "Kashmiri", nativeName: "कॉशुर / کٲشُر", script: "Devanagari/Arabic", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Nastaliq Urdu', 'Noto Sans Arabic', Mangal, serif", isIndian: true },
  { code: "kok", name: "Konkani", nativeName: "कोंकणी", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif", isIndian: true },
  { code: "mni", name: "Manipuri", nativeName: "মৈতৈলোন্", script: "Bengali/Meitei Mayek", direction: "ltr", fontStack: "'Noto Sans Meetei Mayek', 'Noto Sans Bengali', 'Noto Serif Bengali', sans-serif", isIndian: true },
  { code: "ne", name: "Nepali", nativeName: "नेपाली", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif", isIndian: true },
  { code: "brx", name: "Bodo", nativeName: "बड़ो", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif", isIndian: true },
  { code: "doi", name: "Dogri", nativeName: "डोगरी", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif", isIndian: true },
  { code: "mai", name: "Maithili", nativeName: "मैथिली", script: "Devanagari", direction: "ltr", fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif", isIndian: true },
  { code: "sat", name: "Santali", nativeName: "ᱥᱟᱱᱛᱟᱲᱤ", script: "Ol Chiki", direction: "ltr", fontStack: "'Noto Sans Ol Chiki', sans-serif", isIndian: true },
  { code: "es", name: "Spanish", nativeName: "Español", script: "Latin", direction: "ltr", fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif", isIndian: false },
  { code: "fr", name: "French", nativeName: "Français", script: "Latin", direction: "ltr", fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif", isIndian: false },
  { code: "de", name: "German", nativeName: "Deutsch", script: "Latin", direction: "ltr", fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif", isIndian: false },
  { code: "ar", name: "Arabic", nativeName: "العربية", script: "Arabic", direction: "rtl", fontStack: "'Noto Sans Arabic', 'Noto Naskh Arabic', Tahoma, Arial, sans-serif", isIndian: false },
  { code: "pt", name: "Portuguese", nativeName: "Português", script: "Latin", direction: "ltr", fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif", isIndian: false },
];

const LANGUAGE_NAME_ALIASES = {
  bangla: "bn",
  oriya: "or",
  panjabi: "pa",
  meitei: "mni",
  meiteilon: "mni",
};

export const normalizeBcp47Code = (code = "") => {
  const token = String(code || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  if (!token) return "";
  return token.split("-")[0] || token;
};

export const normalizeLanguageOption = (lang) => {
  if (!lang) return null;
  if (typeof lang === "string") {
    return { code: "", name: lang.trim(), nativeName: "", script: "", direction: "ltr", fontStack: "", isIndian: false };
  }
  const normalizedDirection = String(lang.direction || "").toLowerCase() === "rtl" ? "rtl" : "ltr";
  return {
    code: String(lang.code || "").trim().toLowerCase(),
    name: String(lang.name || "").trim(),
    nativeName: String(lang.nativeName || "").trim(),
    script: String(lang.script || "").trim(),
    direction: normalizedDirection,
    fontStack: String(lang.fontStack || "").trim(),
    isIndian: Boolean(lang.isIndian),
  };
};

export const languageLabel = (lang) => {
  const l = normalizeLanguageOption(lang);
  if (!l) return "";
  if (l.nativeName && l.nativeName !== l.name) return `${l.name} (${l.nativeName})`;
  return l.name || l.code || "";
};

export const coverageTypeOptions = [
  { value: "", label: "Select coverage type" },
  { value: "national", label: "National" },
  { value: "state", label: "State" },
  { value: "district", label: "District" },
  { value: "city", label: "City" },
  { value: "local", label: "Local" },
];

export const DEFAULT_DISTRIBUTION = {
  country: "India",
  state: "",
  stateCode: "",
  district: "",
  districtCode: "",
  city: "",
  coverageType: "",
  areaLabel: "",
};

export const slugifyNewspaper = (val = "") =>
  String(val)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const findMatchingLanguage = (value = "", languagesList = FALLBACK_LANGUAGES) => {
  const key = String(value || "").trim().toLowerCase();
  if (!key) return null;
  const list = Array.isArray(languagesList) && languagesList.length > 0 ? languagesList : FALLBACK_LANGUAGES;
  const primary = normalizeBcp47Code(key);
  const aliasCode = LANGUAGE_NAME_ALIASES[key] || "";
  return (
    list.find(
      (l) =>
        String(l.code || "").trim().toLowerCase() === key ||
        String(l.name || "").trim().toLowerCase() === key ||
        String(l.nativeName || "").trim().toLowerCase() === key ||
        (primary && normalizeBcp47Code(l.code) === primary) ||
        (aliasCode && String(l.code || "").trim().toLowerCase() === aliasCode)
    ) || null
  );
};

export const mapNewspaperToFormState = (initialNewspaper, initialFormTemplate) => {
  if (!initialNewspaper) {
    return {
      ...initialFormTemplate,
      distribution: { ...DEFAULT_DISTRIBUTION },
      supportedLanguages: [],
    };
  }

  const dist = initialNewspaper.distribution || {};
  const rawSupported = Array.isArray(initialNewspaper.supportedLanguages)
    ? initialNewspaper.supportedLanguages
    : [];

  const supported = rawSupported
    .map((l) => {
      if (typeof l === "string") {
        const matched = findMatchingLanguage(l);
        return matched?.code || l;
      }
      return l?.code || findMatchingLanguage(l?.name)?.code || l?.name || "";
    })
    .filter(Boolean);

  const matchedPrimary =
    findMatchingLanguage(initialNewspaper.languageCode || initialNewspaper.language) || null;

  return {
    name: initialNewspaper.name || "",
    slug: initialNewspaper.slug || "",
    description: initialNewspaper.description || "",
    logo: initialNewspaper.logo || "",
    coverImage: initialNewspaper.coverImage || "",
    language: initialNewspaper.language || matchedPrimary?.name || "English",
    languageCode: initialNewspaper.languageCode || matchedPrimary?.code || "",
    supportedLanguages: Array.from(new Set(supported)),
    timezone: initialNewspaper.timezone || "UTC",
    publicationFrequency: initialNewspaper.publicationFrequency || "Daily",
    publicationDays: Array.isArray(initialNewspaper.publicationDays)
      ? initialNewspaper.publicationDays
      : [],
    primaryColor: initialNewspaper.primaryColor || "#0B132B",
    secondaryColor: initialNewspaper.secondaryColor || "#1D4ED8",
    publisherName: initialNewspaper.publisherName || "",
    editorName: initialNewspaper.editorName || "",
    contactEmail: initialNewspaper.contactEmail || "",
    website: initialNewspaper.website || "",
    address: initialNewspaper.address || "",
    status: initialNewspaper.status || "Active",
    ...(initialNewspaper.region !== undefined ? { region: initialNewspaper.region } : {}),
    distribution: {
      country: dist.country || "India",
      state: dist.state || "",
      stateCode: dist.stateCode || "",
      district: dist.district || "",
      districtCode: dist.districtCode || "",
      city: dist.city || "",
      coverageType: dist.coverageType || "",
      areaLabel: dist.areaLabel || "",
    },
  };
};

export const applyDistributionUpdate = (
  prevDistribution = DEFAULT_DISTRIBUTION,
  field,
  value,
  states = [],
  districts = []
) => {
  const nextDist = { ...DEFAULT_DISTRIBUTION, ...prevDistribution, [field]: value };

  if (field === "stateCode") {
    const st = states.find((s) => s.code === value);
    nextDist.stateCode = value;
    nextDist.state = st?.name || "";
    nextDist.district = "";
    nextDist.districtCode = "";
  }

  if (field === "state") {
    const st = states.find(
      (s) => String(s.name || "").toLowerCase() === String(value || "").toLowerCase()
    );
    nextDist.state = st?.name || value;
    nextDist.stateCode = st?.code || "";
    nextDist.district = "";
    nextDist.districtCode = "";
  }

  if (field === "district") {
    const d = districts.find(
      (x) =>
        x.name === value ||
        x.code === value ||
        x.slug === value ||
        String(x.name || "").toLowerCase() === String(value || "").toLowerCase()
    );
    nextDist.district = d?.name || value;
    nextDist.districtCode = d?.code || d?.slug || "";
  }

  return nextDist;
};

export const buildNewspaperPayload = (
  form,
  { states = [], districts = [], languages = [] } = {}
) => {
  const langCatalog = languages.length ? languages : FALLBACK_LANGUAGES;
  const selectedLang =
    findMatchingLanguage(form.languageCode, langCatalog) ||
    findMatchingLanguage(form.language, langCatalog);

  const languageCode = (form.languageCode || selectedLang?.code || "").trim().toLowerCase();
  const language = (selectedLang?.name || form.language || "English").trim();

  const supportedLanguages = (form.supportedLanguages || [])
    .map((entry) => {
      const matched = findMatchingLanguage(entry, langCatalog);
      if (matched) {
        return {
          code: matched.code,
          name: matched.name,
          script: matched.script || "",
        };
      }
      const clean = String(entry || "").trim();
      return clean ? { code: clean.toLowerCase(), name: clean, script: "" } : null;
    })
    .filter((item) => item && (item.code || item.name));

  const dist = form.distribution || {};
  const selectedState =
    states.find((s) => s.code === dist.stateCode) ||
    states.find(
      (s) => String(s.name || "").toLowerCase() === String(dist.state || "").trim().toLowerCase()
    );
  const selectedDistrict = districts.find(
    (d) =>
      d.name === dist.district ||
      (dist.districtCode &&
        (d.code === dist.districtCode || d.slug === dist.districtCode)) ||
      String(d.name || "").toLowerCase() === String(dist.district || "").trim().toLowerCase()
  );

  const payload = {
    ...form,
    name: String(form.name || "").trim(),
    slug: slugifyNewspaper(form.slug || form.name),
    description: String(form.description || "").trim(),
    logo: String(form.logo || "").trim(),
    coverImage: String(form.coverImage || "").trim(),
    language,
    languageCode,
    supportedLanguages,
    timezone: String(form.timezone || "UTC").trim(),
    publisherName: String(form.publisherName || "").trim(),
    editorName: String(form.editorName || "").trim(),
    contactEmail: String(form.contactEmail || "").trim(),
    website: String(form.website || "").trim(),
    address: String(form.address || "").trim(),
    distribution: {
      country: String(dist.country || "India").trim(),
      state: String(selectedState?.name || dist.state || "").trim(),
      stateCode: String(selectedState?.code || dist.stateCode || "").trim(),
      district: String(selectedDistrict?.name || dist.district || "").trim(),
      districtCode: String(
        selectedDistrict?.code || selectedDistrict?.slug || dist.districtCode || ""
      ).trim(),
      city: String(dist.city || "").trim(),
      coverageType: String(dist.coverageType || "").trim(),
      areaLabel: String(dist.areaLabel || "").trim(),
    },
  };

  if (form.region !== undefined && String(form.region || "").trim()) {
    payload.region = String(form.region).trim();
  }

  return payload;
};

export const buildNewspaperListParams = ({
  search = "",
  status = "",
  language = "",
  state = "",
  district = "",
  page = 1,
  limit = 9,
} = {}) => {
  const params = { page, limit };
  if (String(search).trim()) params.search = String(search).trim();
  if (String(status).trim()) params.status = String(status).trim();
  if (String(language).trim()) params.language = String(language).trim();
  if (String(state).trim()) params.state = String(state).trim();
  if (String(district).trim()) params.district = String(district).trim();
  return params;
};

export const extractNewspapersListResponse = (res) => {
  const payload = res?.data && typeof res.data === "object" && !Array.isArray(res.data)
    ? res.data
    : res || {};
  const list = Array.isArray(payload.newspapers)
    ? payload.newspapers
    : Array.isArray(res?.data)
      ? res.data
      : [];

  return {
    newspapers: list.map((np) => ({ ...np, id: np.id || np._id })),
    stats: payload.stats || {
      totalNewspapers: list.length,
      activeNewspapers: 0,
      inactiveNewspapers: 0,
      archivedNewspapers: 0,
      languages: [],
    },
    pagination: payload.pagination || {
      total: list.length,
      page: 1,
      limit: 9,
      totalPages: 1,
    },
  };
};

export const formatCoverageSummary = (np = {}) => {
  const dist = np?.distribution || {};
  const state = dist.state || "";
  const district = dist.district || "";
  if (district && state) return `${district}, ${state}`;
  if (state) return state;
  if (dist.city) return dist.city;
  if (dist.country) return dist.country;
  if (np?.region) return np.region;
  return "All Regions";
};

export const formatSupportedLanguagesDisplay = (np = {}) => {
  const list = Array.isArray(np?.supportedLanguages) ? np.supportedLanguages : [];
  return list
    .map((item) => {
      if (!item) return "";
      if (typeof item === "string") {
        return findMatchingLanguage(item)?.name || item;
      }
      return item.name || findMatchingLanguage(item.code)?.name || item.code || "";
    })
    .filter(Boolean);
};

// --- Edition Management Bharat Multilingual & Geographic Helpers ---

export const DEFAULT_EDITION_DISTRIBUTION = {
  state: "",
  district: "",
  city: "",
  areaLabel: "",
};

export const mapEditionToFormState = (edition = null, fallbackNewspaper = null) => {
  if (!edition) {
    const npDist = fallbackNewspaper?.distribution || {};
    const matchedLang = findMatchingLanguage(
      fallbackNewspaper?.languageCode || fallbackNewspaper?.language || "English"
    );
    return {
      name: "",
      editionCode: "",
      publicationDate: new Date().toISOString().slice(0, 10),
      language: fallbackNewspaper?.language || matchedLang?.name || "English",
      languageCode: fallbackNewspaper?.languageCode || matchedLang?.code || "en",
      region: fallbackNewspaper?.region || npDist.state || "National",
      timezone: fallbackNewspaper?.timezone || "UTC",
      pageCount: 8,
      distribution: {
        state: npDist.state || "",
        district: npDist.district || "",
        city: npDist.city || "",
        areaLabel: npDist.areaLabel || "",
      },
    };
  }

  const dist = edition.distribution || {};
  const matchedLang = findMatchingLanguage(edition.languageCode || edition.language);

  return {
    name: edition.name || "",
    editionCode: edition.editionCode || "",
    publicationDate: edition.publicationDate
      ? new Date(edition.publicationDate).toISOString().slice(0, 10)
      : "",
    language: edition.language || matchedLang?.name || "English",
    languageCode: edition.languageCode || matchedLang?.code || "",
    region: edition.region || "National",
    timezone: edition.timezone || "UTC",
    pageCount: edition.pageCount || 8,
    distribution: {
      state: dist.state || "",
      district: dist.district || "",
      city: dist.city || "",
      areaLabel: dist.areaLabel || "",
    },
  };
};

export const applyEditionDistributionUpdate = (
  prevDistribution = DEFAULT_EDITION_DISTRIBUTION,
  field,
  value,
  states = [],
  districts = []
) => {
  const nextDist = { ...DEFAULT_EDITION_DISTRIBUTION, ...prevDistribution, [field]: value };

  if (field === "state") {
    const st = states.find(
      (s) =>
        s.name === value ||
        s.code === value ||
        String(s.name || "").toLowerCase() === String(value || "").trim().toLowerCase()
    );
    nextDist.state = st?.name || value;
    nextDist.district = "";
  }

  if (field === "district") {
    const d = districts.find(
      (x) =>
        x.name === value ||
        x.code === value ||
        String(x.name || "").toLowerCase() === String(value || "").trim().toLowerCase()
    );
    nextDist.district = d?.name || value;
  }

  return nextDist;
};

export const buildEditionPayload = (form = {}, { states = [], districts = [], languages = [] } = {}) => {
  const langCatalog = languages.length ? languages : FALLBACK_LANGUAGES;
  const selectedLang =
    findMatchingLanguage(form.languageCode, langCatalog) ||
    findMatchingLanguage(form.language, langCatalog);

  const languageCode = (form.languageCode || selectedLang?.code || "").trim().toLowerCase();
  const language = (selectedLang?.name || form.language || "English").trim();

  const dist = form.distribution || {};
  const matchedState = states.find(
    (s) =>
      s.name === dist.state ||
      s.code === dist.state ||
      String(s.name || "").toLowerCase() === String(dist.state || "").trim().toLowerCase()
  );
  const matchedDistrict = districts.find(
    (d) =>
      d.name === dist.district ||
      d.code === dist.district ||
      String(d.name || "").toLowerCase() === String(dist.district || "").trim().toLowerCase()
  );

  const stateName = String(matchedState?.name || dist.state || "").trim();
  const districtName = stateName
    ? String(matchedDistrict?.name || dist.district || "").trim()
    : "";

  const payload = {
    name: String(form.name || "").trim(),
    editionCode: String(form.editionCode || "").trim().toUpperCase(),
    publicationDate: form.publicationDate,
    language,
    languageCode,
    region: String(form.region || "").trim() || "National",
    timezone: String(form.timezone || "UTC").trim(),
    pageCount: Number(form.pageCount) || 8,
    distribution: {
      state: stateName,
      district: districtName,
      city: String(dist.city || "").trim(),
      areaLabel: String(dist.areaLabel || "").trim(),
    },
  };

  if (form.newspaperId) payload.newspaperId = form.newspaperId;
  if (Array.isArray(form.categories)) payload.categories = form.categories;
  if (Array.isArray(form.selectedArticleIds)) payload.selectedArticleIds = form.selectedArticleIds;

  return payload;
};

export const buildEditionListParams = ({
  search = "",
  newspaperId = "",
  status = "",
  language = "",
  state = "",
  district = "",
  page = 1,
  limit = 10,
} = {}) => {
  const params = { page, limit };
  if (String(search).trim()) params.search = String(search).trim();
  if (String(newspaperId).trim()) params.newspaperId = String(newspaperId).trim();
  if (String(status).trim()) params.status = String(status).trim();
  if (String(language).trim()) params.language = String(language).trim();
  if (String(state).trim()) params.state = String(state).trim();
  if (String(district).trim()) params.district = String(district).trim();
  return params;
};

export const extractEditionsListResponse = (res) => {
  const payload = res?.data && typeof res.data === "object" && !Array.isArray(res.data)
    ? res.data
    : res || {};
  const list = Array.isArray(payload.editions)
    ? payload.editions
    : Array.isArray(res?.data)
      ? res.data
      : [];

  return {
    editions: list.map((ed) => ({ ...ed, id: ed.id || ed._id })),
    stats: payload.stats || {
      totalEditions: list.length,
      draftEditions: 0,
      scheduledEditions: 0,
      publishedEditions: 0,
      languages: [],
    },
    pagination: payload.pagination || {
      total: list.length,
      page: 1,
      limit: 10,
      totalPages: 1,
    },
  };
};

export const formatEditionCoverageDisplay = (ed = {}) => {
  const dist = ed?.distribution || {};
  const parts = [dist.areaLabel, dist.city, dist.district, dist.state]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return ed?.region || "National";
};

// --- Article Management Bharat Multilingual & Geographic Context Helpers ---
// Note: Article backend schema supports `language`, `languageCode`, and `translations`.
// Article geography is derived cleanly from its linked Newspaper's `distribution` without
// sending unsupported `distribution`/`state`/`district` fields to `/api/articles`.

export const resolveLanguageSelection = (
  codeOrName = "",
  languagesList = FALLBACK_LANGUAGES
) => {
  const catalog = languagesList?.length ? languagesList : FALLBACK_LANGUAGES;
  const raw = String(codeOrName || "").trim();
  if (!raw) {
    return { language: "English", languageCode: "en" };
  }
  const matched = findMatchingLanguage(raw, catalog) || findMatchingLanguage(raw, FALLBACK_LANGUAGES);
  if (matched) {
    return {
      language: matched.name || raw,
      languageCode: matched.code || "",
    };
  }
  return {
    language: raw,
    languageCode: "",
  };
};

export const deriveArticleGeoContext = (article = {}, newspapersById = {}) => {
  const npRef = article?.newspaper;
  const npId = typeof npRef === "object" ? npRef?.id || npRef?._id : npRef;
  const lookup = npId ? newspapersById[String(npId)] : null;
  const resolvedNewspaper =
    lookup || (typeof npRef === "object" && npRef ? npRef : null);
  const dist = resolvedNewspaper?.distribution || {};

  const state = String(dist.state || "").trim();
  const district = String(dist.district || "").trim();
  const city = String(dist.city || "").trim();
  const country = String(dist.country || "").trim();
  const areaLabel = String(dist.areaLabel || "").trim();
  const regionFallback = String(resolvedNewspaper?.region || "").trim();

  const parts = [district, state].filter(Boolean);
  const summary =
    parts.join(", ") ||
    city ||
    regionFallback ||
    (resolvedNewspaper?.name ? `${resolvedNewspaper.name} (All Regions)` : "Organization-wide");

  return {
    hasNewspaper: Boolean(npId || resolvedNewspaper?.name),
    newspaperName: resolvedNewspaper?.name || "",
    country: country || (state || district ? "India" : ""),
    state,
    stateCode: String(dist.stateCode || "").trim().toUpperCase(),
    district,
    districtCode: String(dist.districtCode || "").trim(),
    city,
    areaLabel,
    summary,
  };
};

export const buildArticleQueryParams = ({
  search = "",
  status = "",
  mineOnly = false,
  newspaperId = "",
  categoryId = "",
  limit = 50,
} = {}) => {
  const params = { limit };
  if (String(search).trim()) params.search = String(search).trim();
  if (String(status).trim()) params.status = String(status).trim();
  if (mineOnly) params.mine = true;
  if (String(newspaperId).trim()) params.newspaperId = String(newspaperId).trim();
  if (String(categoryId).trim()) params.categoryId = String(categoryId).trim();
  return params;
};

export const buildArticleCreatePayload = ({
  title = "",
  section = "General",
  language = "English",
  languageCode = "",
  newspaperId = "",
  categoryId = "",
  summary = "",
  content = "",
  featuredImage,
  status = "Draft",
} = {}) => {
  const resolved = resolveLanguageSelection(languageCode || language);
  const cleanLanguage = String(language || resolved.language || "English").trim() || "English";
  const cleanCode = String(languageCode || resolved.languageCode || "")
    .trim()
    .toLowerCase();

  const payload = {
    title: String(title).trim(),
    section: String(section || "General").trim() || "General",
    language: cleanLanguage,
    summary: String(summary || "").trim(),
    content: String(content || "").trim(),
    status: status === "Submitted" ? "Submitted" : "Draft",
  };
  if (cleanCode) payload.languageCode = cleanCode;
  if (String(newspaperId || "").trim()) payload.newspaperId = String(newspaperId).trim();
  if (String(categoryId || "").trim()) payload.categoryId = String(categoryId).trim();
  if (featuredImage && typeof featuredImage === "object") {
    payload.featuredImage = featuredImage;
  }
  return payload;
};

export const buildArticleUpdatePayload = ({
  title = "",
  section = "General",
  language = "English",
  languageCode = "",
  summary = "",
  content = "",
  expectedVersion,
  newspaperId,
  categoryId,
} = {}) => {
  const resolved = resolveLanguageSelection(languageCode || language);
  const cleanLanguage = String(language || resolved.language || "English").trim() || "English";
  const cleanCode = String(languageCode || resolved.languageCode || "")
    .trim()
    .toLowerCase();

  const payload = {
    title: String(title).trim(),
    section: String(section || "General").trim() || "General",
    language: cleanLanguage,
    summary: String(summary || "").trim(),
    content: content ?? "",
  };
  if (cleanCode) payload.languageCode = cleanCode;
  if (expectedVersion !== undefined && expectedVersion !== null) {
    payload.expectedVersion = expectedVersion;
  }
  if (newspaperId !== undefined) payload.newspaperId = newspaperId;
  if (categoryId !== undefined) payload.categoryId = categoryId;
  return payload;
};

/**
 * Build payload for saving a new AI-assisted article (POST /api/ai/articles/save)
 * or updating an existing one (PATCH /api/ai/articles/:articleId) without sending status on PATCH.
 */
export const buildAiArticleSavePayload = (
  draft = {},
  { targetStatus = "Draft", languageOptions = FALLBACK_LANGUAGES } = {}
) => {
  const langMeta = resolveLanguageMetadata(
    draft.language || "English",
    languageOptions
  );
  const basePayload = {
    title: String(draft.title || "").trim(),
    summary: String(draft.summary || "").trim(),
    content: draft.content || "",
    language: langMeta.name || draft.language || "English",
    languageCode: langMeta.code || draft.languageCode || "",
    section: draft.section || "General",
    newspaperId: draft.newspaperId || null,
    categoryId: draft.categoryId || null,
    sourceInfo: draft.sourceInfo || {},
    aiMetadata: draft.aiMetadata || {},
    seoMetadata: draft.seoMetadata || {},
    featuredImage: draft.featuredImage || {},
    translations: Array.isArray(draft.translations) ? draft.translations : [],
  };

  if (draft.savedArticleId) {
    return {
      ...basePayload,
      ...(Number.isInteger(draft.workflowVersion)
        ? { expectedVersion: draft.workflowVersion }
        : {}),
    };
  }

  return {
    ...basePayload,
    status: targetStatus === "Submitted" ? "Submitted" : "Draft",
  };
};

/**
 * Build PATCH payload for saving a single translation entry to an existing AI article.
 */
export const buildTranslationPatchPayload = (
  translated = {},
  draft = {},
  languageOptions = FALLBACK_LANGUAGES
) => {
  const targetLang = translated.targetLanguage || translated.language || "";
  const langMeta = resolveLanguageMetadata(targetLang, languageOptions);

  return {
    ...(Number.isInteger(draft?.workflowVersion)
      ? { expectedVersion: draft.workflowVersion }
      : {}),
    translation: {
      language: langMeta.name || targetLang,
      languageCode:
        translated.targetLanguageCode ||
        translated.languageCode ||
        langMeta.code ||
        "",
      title: translated.headline || translated.title || "",
      summary: translated.summary || "",
      content: translated.content || "",
      seoTitle: translated.seoTitle || "",
      seoDescription: translated.seoDescription || "",
      status: translated.status || "draft",
      provider: translated.provider || "",
      model: translated.model || "",
    },
  };
};

/**
 * Coordinates create/update + optional canonical workflow submit for AI Newsroom drafts.
 * Immediately syncs updated article state after PATCH so failed canonical submits preserve workflowVersion.
 */
export const persistAiEditorDraft = async ({
  draft = {},
  targetStatus = "Draft",
  languageOptions = FALLBACK_LANGUAGES,
  saveAiArticle,
  updateAiArticle,
  submitWorkflowArticle,
  onSyncSaved,
}) => {
  const payload = buildAiArticleSavePayload(draft, {
    targetStatus,
    languageOptions,
  });

  if (!draft.savedArticleId) {
    const res = await saveAiArticle(payload);
    const created = res?.data?.article;
    if (created) {
      onSyncSaved?.(created, payload, targetStatus);
    }
    return created;
  }

  const res = await updateAiArticle(draft.savedArticleId, payload);
  let saved = res?.data?.article;
  if (saved) {
    onSyncSaved?.(saved, payload, targetStatus);
  }

  const currentStatus = saved?.status || draft.savedStatus || "Draft";
  if (
    targetStatus === "Submitted" &&
    (saved?.id || saved?._id) &&
    ["Draft", "Changes Requested", ""].includes(currentStatus)
  ) {
    const submitId = saved.id || saved._id;
    const submitRes = await submitWorkflowArticle(submitId, {
      expectedVersion: saved.workflowVersion,
    });
    const submitted =
      submitRes?.data?.article || {
        ...saved,
        status: "Submitted",
        workflowVersion:
          typeof saved.workflowVersion === "number"
            ? saved.workflowVersion + 1
            : saved.workflowVersion,
      };
    onSyncSaved?.(submitted, payload, targetStatus);
    saved = submitted;
  }

  return saved;
};

export const filterArticlesByBharatMeta = (
  articles = [],
  { language = "", state = "", district = "", newspapersById = {} } = {}
) => {
  const langNeedle = String(language || "").trim().toLowerCase();
  const stateNeedle = String(state || "").trim().toLowerCase();
  const distNeedle = String(district || "").trim().toLowerCase();

  return (articles || []).filter((art) => {
    if (langNeedle) {
      const artLang = String(art?.language || "English").trim().toLowerCase();
      const matchedCatalog = findMatchingLanguage(artLang);
      const langMatches =
        artLang === langNeedle ||
        (matchedCatalog?.code && matchedCatalog.code.toLowerCase() === langNeedle);
      if (!langMatches) return false;
    }

    if (stateNeedle || distNeedle) {
      const geo = deriveArticleGeoContext(art, newspapersById);
      if (stateNeedle) {
        const stateMatch =
          geo.state.toLowerCase() === stateNeedle ||
          geo.stateCode.toLowerCase() === stateNeedle;
        if (!stateMatch) return false;
      }
      if (distNeedle) {
        const distMatch =
          geo.district.toLowerCase() === distNeedle ||
          geo.districtCode.toLowerCase() === distNeedle;
        if (!distMatch) return false;
      }
    }

    return true;
  });
};

export const DEFAULT_SOURCE_LOCATION = {
  country: "India",
  state: "",
  stateCode: "",
  district: "",
  districtCode: "",
  city: "",
  label: "",
};

export const buildSourceLocationLabel = ({
  city = "",
  district = "",
  state = "",
  country = "",
} = {}) => {
  const seen = new Set();
  const uniqueParts = [];
  for (const part of [city, district, state, country]) {
    const clean = String(part || "").trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      uniqueParts.push(clean);
    }
  }
  return uniqueParts.join(", ");
};

export const resolveSourceLanguageInfo = (
  value = "English",
  languagesList = FALLBACK_LANGUAGES
) => {
  const raw = String(value || "").trim() || "English";
  const matched = findMatchingLanguage(raw, languagesList);
  if (matched) {
    return {
      name: matched.name || raw,
      code: matched.code || "",
      nativeName: matched.nativeName || "",
      label: matched.code ? `${languageLabel(matched)} [${matched.code}]` : languageLabel(matched),
    };
  }
  return {
    name: raw,
    code: "",
    nativeName: "",
    label: raw,
  };
};

export const mapNewsSourceToFormState = (
  initialSource = null,
  languagesList = FALLBACK_LANGUAGES
) => {
  const loc = initialSource?.location || {};
  const langInfo = resolveSourceLanguageInfo(
    initialSource?.language || "English",
    languagesList
  );

  return {
    name: initialSource?.name || "",
    sourceType: initialSource?.sourceType || "rss",
    feedUrl: initialSource?.feedUrl || "",
    websiteUrl: initialSource?.websiteUrl || "",
    category: initialSource?.category || "General",
    language: langInfo.name || "English",
    languageCode: langInfo.code || "",
    country: loc.country || "India",
    state: loc.state || "",
    stateCode: String(loc.stateCode || "").trim().toUpperCase(),
    district: loc.district || "",
    districtCode: String(loc.districtCode || "").trim(),
    city: loc.city || "",
    locationLabel: loc.label || "",
    fetchIntervalMinutes: initialSource?.fetchIntervalMinutes || 60,
    autoFetchEnabled:
      initialSource?.autoFetchEnabled !== undefined
        ? initialSource.autoFetchEnabled
        : true,
    isActive:
      initialSource?.isActive !== undefined ? initialSource.isActive : true,
    description: initialSource?.description || "",
  };
};

export const applySourceLocationStateChange = (
  form,
  selectedStateValue = "",
  states = []
) => {
  const needle = String(selectedStateValue || "").trim();
  const matchedState = states.find(
    (s) =>
      String(s.code || "").toUpperCase() === needle.toUpperCase() ||
      String(s.name || "").toLowerCase() === needle.toLowerCase()
  );

  const nextState = matchedState?.name || needle;
  const nextStateCode = matchedState?.code
    ? String(matchedState.code).toUpperCase()
    : needle.length <= 4
      ? needle.toUpperCase()
      : "";

  const prevAutoLabel = buildSourceLocationLabel({
    city: form?.city,
    district: form?.district,
    state: form?.state,
    country: form?.country,
  });
  const keepCustomLabel =
    Boolean(String(form?.locationLabel || "").trim()) &&
    String(form?.locationLabel || "").trim() !== prevAutoLabel;

  return {
    ...form,
    state: nextState,
    stateCode: nextState ? nextStateCode : "",
    district: "",
    districtCode: "",
    locationLabel: keepCustomLabel ? form.locationLabel : "",
  };
};

export const applySourceLocationDistrictChange = (
  form,
  selectedDistrictValue = "",
  districts = []
) => {
  const needle = String(selectedDistrictValue || "").trim();
  const matchedDistrict = districts.find(
    (d) =>
      String(d.code || "").toLowerCase() === needle.toLowerCase() ||
      String(d.name || "").toLowerCase() === needle.toLowerCase()
  );

  const nextDistrict = matchedDistrict?.name || needle;
  const nextDistrictCode = matchedDistrict?.code ? String(matchedDistrict.code) : "";

  const prevAutoLabel = buildSourceLocationLabel({
    city: form?.city,
    district: form?.district,
    state: form?.state,
    country: form?.country,
  });
  const keepCustomLabel =
    Boolean(String(form?.locationLabel || "").trim()) &&
    String(form?.locationLabel || "").trim() !== prevAutoLabel;

  return {
    ...form,
    district: nextDistrict,
    districtCode: nextDistrict ? nextDistrictCode : "",
    locationLabel: keepCustomLabel ? form.locationLabel : "",
  };
};

export const buildNewsSourcePayload = (
  form = {},
  languagesList = FALLBACK_LANGUAGES
) => {
  const langInfo = resolveSourceLanguageInfo(form.language || "English", languagesList);
  const country = String(form.country || "").trim();
  const state = String(form.state || "").trim();
  const stateCode = state ? String(form.stateCode || "").trim().toUpperCase() : "";
  const district = String(form.district || "").trim();
  const districtCode = district ? String(form.districtCode || "").trim() : "";
  const city = String(form.city || "").trim();
  const computedLabel = buildSourceLocationLabel({
    city,
    district,
    state,
    country,
  });
  const label = String(form.locationLabel || "").trim() || computedLabel;

  return {
    name: String(form.name || "").trim(),
    sourceType: form.sourceType || "rss",
    feedUrl: String(form.feedUrl || "").trim() || undefined,
    websiteUrl: String(form.websiteUrl || "").trim() || undefined,
    category: String(form.category || "").trim() || "General",
    language: langInfo.name || "English",
    location: {
      country,
      state,
      stateCode,
      district,
      districtCode,
      city,
      label,
    },
    fetchIntervalMinutes: Number.parseInt(form.fetchIntervalMinutes, 10) || 60,
    autoFetchEnabled: Boolean(form.autoFetchEnabled),
    isActive: form.isActive !== undefined ? Boolean(form.isActive) : true,
    description: String(form.description || "").trim(),
  };
};

export const buildNewsSourcesQueryParams = ({
  search = "",
  sourceType = "",
  reliabilityRating = "",
  isActive = "",
  sortBy = "",
  sortOrder = "",
  page = 1,
  limit = 10,
} = {}) => {
  const params = { page, limit };
  if (String(search || "").trim()) params.search = String(search).trim();
  if (String(sourceType || "").trim()) params.sourceType = String(sourceType).trim();
  if (String(reliabilityRating || "").trim()) {
    params.reliabilityRating = String(reliabilityRating).trim();
  }
  if (isActive !== "" && isActive !== null && isActive !== undefined) {
    params.isActive = isActive;
  }
  if (String(sortBy || "").trim()) params.sortBy = String(sortBy).trim();
  if (String(sortOrder || "").trim()) params.sortOrder = String(sortOrder).trim();
  return params;
};

export const buildCollectedNewsQueryParams = (filters = {}) => {
  const allowedKeys = [
    "search",
    "sourceId",
    "category",
    "language",
    "location",
    "dateFrom",
    "dateTo",
    "verificationStatus",
    "importStatus",
    "duplicateStatus",
    "sortBy",
    "sortOrder",
    "page",
    "limit",
  ];
  const params = {};
  for (const key of allowedKeys) {
    const val = filters[key];
    if (val !== "" && val !== null && val !== undefined) {
      params[key] = typeof val === "string" ? val.trim() : val;
    }
  }
  return params;
};

export const deriveSourceGeoContext = (source = {}) => {
  const loc = source?.location || {};
  const country = String(loc.country || "").trim();
  const state = String(loc.state || "").trim();
  const stateCode = String(loc.stateCode || "").trim().toUpperCase();
  const district = String(loc.district || "").trim();
  const districtCode = String(loc.districtCode || "").trim();
  const city = String(loc.city || "").trim();
  const explicitLabel = String(loc.label || "").trim();
  const computed = buildSourceLocationLabel({ city, district, state, country });
  const coverageSummary = explicitLabel || computed;

  return {
    country,
    state,
    stateCode,
    district,
    districtCode,
    city,
    label: explicitLabel || computed,
    coverageSummary,
  };
};

export const deriveCollectedNewsGeoContext = (
  item = {},
  sourcesById = {},
  languagesList = FALLBACK_LANGUAGES
) => {
  const linkedSourceId =
    typeof item?.source === "string"
      ? item.source
      : item?.source?._id || item?.source?.id || "";
  const fallbackSource = (linkedSourceId && sourcesById[linkedSourceId]) || null;
  const itemLoc = item?.location || {};
  const srcLoc = item?.source?.location || fallbackSource?.location || {};

  const country = String(itemLoc.country || srcLoc.country || "").trim();
  const state = String(itemLoc.state || srcLoc.state || "").trim();
  const stateCode = String(
    itemLoc.stateCode || srcLoc.stateCode || ""
  )
    .trim()
    .toUpperCase();
  const district = String(itemLoc.district || srcLoc.district || "").trim();
  const districtCode = String(
    itemLoc.districtCode || srcLoc.districtCode || ""
  ).trim();
  const city = String(itemLoc.city || srcLoc.city || "").trim();
  const explicitLabel = String(itemLoc.label || srcLoc.label || "").trim();
  const computed = buildSourceLocationLabel({ city, district, state, country });
  const coverageSummary = explicitLabel || computed;

  const langInfo = resolveSourceLanguageInfo(
    item?.language || item?.source?.language || fallbackSource?.language || "English",
    languagesList
  );

  return {
    sourceName:
      item?.source?.name ||
      fallbackSource?.name ||
      item?.sourceNameSnapshot ||
      "Desk Import",
    language: langInfo.name,
    languageCode: langInfo.code,
    languageLabel: langInfo.label,
    country,
    state,
    stateCode,
    district,
    districtCode,
    city,
    label: explicitLabel || computed,
    coverageSummary,
  };
};

export const filterNewsSourcesByBharatMeta = (
  sources = [],
  { language = "", state = "", district = "" } = {},
  languagesList = FALLBACK_LANGUAGES
) => {
  const langNeedle = String(language || "").trim().toLowerCase();
  const stateNeedle = String(state || "").trim().toLowerCase();
  const distNeedle = String(district || "").trim().toLowerCase();

  return (sources || []).filter((src) => {
    if (langNeedle) {
      const langInfo = resolveSourceLanguageInfo(src?.language || "English", languagesList);
      const rawLang = String(src?.language || "").trim().toLowerCase();
      const langMatch =
        rawLang === langNeedle ||
        langInfo.name.toLowerCase() === langNeedle ||
        (langInfo.code && langInfo.code.toLowerCase() === langNeedle);
      if (!langMatch) return false;
    }

    if (stateNeedle || distNeedle) {
      const geo = deriveSourceGeoContext(src);
      if (stateNeedle) {
        const stateMatch =
          geo.state.toLowerCase() === stateNeedle ||
          geo.stateCode.toLowerCase() === stateNeedle;
        if (!stateMatch) return false;
      }
      if (distNeedle) {
        const distMatch =
          geo.district.toLowerCase() === distNeedle ||
          geo.districtCode.toLowerCase() === distNeedle;
        if (!distMatch) return false;
      }
    }

    return true;
  });
};

export const filterCollectedNewsByBharatMeta = (
  items = [],
  { language = "", state = "", district = "", sourcesById = {} } = {},
  languagesList = FALLBACK_LANGUAGES
) => {
  const langNeedle = String(language || "").trim().toLowerCase();
  const stateNeedle = String(state || "").trim().toLowerCase();
  const distNeedle = String(district || "").trim().toLowerCase();

  return (items || []).filter((item) => {
    const geo = deriveCollectedNewsGeoContext(item, sourcesById, languagesList);

    if (langNeedle) {
      const rawLang = String(item?.language || geo.language || "").trim().toLowerCase();
      const langMatch =
        rawLang === langNeedle ||
        geo.language.toLowerCase() === langNeedle ||
        (geo.languageCode && geo.languageCode.toLowerCase() === langNeedle);
      if (!langMatch) return false;
    }

    if (stateNeedle) {
      const stateMatch =
        geo.state.toLowerCase() === stateNeedle ||
        geo.stateCode.toLowerCase() === stateNeedle;
      if (!stateMatch) return false;
    }

    if (distNeedle) {
      const distMatch =
        geo.district.toLowerCase() === distNeedle ||
        geo.districtCode.toLowerCase() === distNeedle;
      if (!distMatch) return false;
    }

    return true;
  });
};

// --- Dashboard & Organization Management Bharat Analytics Helpers ---

export const buildNewspapersByIdMap = (newspapers = []) => {
  const map = {};
  for (const np of newspapers || []) {
    const id = np?.id || np?._id;
    if (id) map[String(id)] = np;
  }
  return map;
};

export const filterNewspapersByBharatMeta = (
  newspapers = [],
  { language = "", state = "", district = "" } = {},
  languagesList = FALLBACK_LANGUAGES
) => {
  const langNeedle = String(language || "").trim().toLowerCase();
  const stateNeedle = String(state || "").trim().toLowerCase();
  const distNeedle = String(district || "").trim().toLowerCase();

  return (newspapers || []).filter((np) => {
    if (langNeedle) {
      const primary = resolveSourceLanguageInfo(
        np?.languageCode || np?.language || "English",
        languagesList
      );
      const rawLang = String(np?.language || "").trim().toLowerCase();
      const rawCode = String(np?.languageCode || "").trim().toLowerCase();
      const supported = Array.isArray(np?.supportedLanguages)
        ? np.supportedLanguages
        : [];
      const primaryMatches =
        rawLang === langNeedle ||
        rawCode === langNeedle ||
        primary.name.toLowerCase() === langNeedle ||
        (primary.code && primary.code.toLowerCase() === langNeedle);

      const supportedMatches = supported.some((entry) => {
        const val = typeof entry === "string" ? entry : entry?.code || entry?.name || "";
        const info = resolveSourceLanguageInfo(val, languagesList);
        return (
          String(val).trim().toLowerCase() === langNeedle ||
          info.name.toLowerCase() === langNeedle ||
          (info.code && info.code.toLowerCase() === langNeedle)
        );
      });

      if (!primaryMatches && !supportedMatches) return false;
    }

    if (stateNeedle || distNeedle) {
      const dist = np?.distribution || {};
      const stName = String(dist.state || "").trim().toLowerCase();
      const stCode = String(dist.stateCode || "").trim().toLowerCase();
      const dtName = String(dist.district || "").trim().toLowerCase();
      const dtCode = String(dist.districtCode || "").trim().toLowerCase();

      if (stateNeedle && stName !== stateNeedle && stCode !== stateNeedle) {
        return false;
      }
      if (distNeedle && dtName !== distNeedle && dtCode !== distNeedle) {
        return false;
      }
    }

    return true;
  });
};

export const buildAdminBharatSummary = (
  newspapers = [],
  languagesList = FALLBACK_LANGUAGES
) => {
  const stateMap = new Map();
  const primaryLangMap = new Map();
  const supportedLangMap = new Map();
  const districtSet = new Set();

  for (const np of newspapers || []) {
    const dist = np?.distribution || {};
    const rawState = String(dist.state || "").trim();
    const stateCode = String(dist.stateCode || "").trim().toUpperCase();
    const rawDistrict = String(dist.district || "").trim();
    const fallbackLabel = String(np?.region || "").trim();
    const stateBucket = rawState || fallbackLabel || "Unassigned / Legacy";

    const stEntry = stateMap.get(stateBucket) || {
      state: stateBucket,
      stateCode,
      hasExplicitState: Boolean(rawState),
      count: 0,
      districts: new Set(),
      languages: new Set(),
    };
    stEntry.count += 1;
    if (rawState) stEntry.hasExplicitState = true;
    if (stateCode && !stEntry.stateCode) stEntry.stateCode = stateCode;
    if (rawDistrict) {
      stEntry.districts.add(rawDistrict);
      districtSet.add(`${rawState || stateBucket}::${rawDistrict}`);
    }

    const langInfo = resolveSourceLanguageInfo(
      np?.languageCode || np?.language || "English",
      languagesList
    );
    const langKey = langInfo.name || "English";
    stEntry.languages.add(langKey);
    stateMap.set(stateBucket, stEntry);

    const pEntry = primaryLangMap.get(langKey) || {
      language: langKey,
      code: langInfo.code,
      nativeName: langInfo.nativeName,
      label: langInfo.label,
      count: 0,
    };
    pEntry.count += 1;
    primaryLangMap.set(langKey, pEntry);

    const allSupported = [
      ...(Array.isArray(np?.supportedLanguages) ? np.supportedLanguages : []),
      langKey,
    ];
    const seenOnPaper = new Set();
    for (const rawEntry of allSupported) {
      const val =
        typeof rawEntry === "string"
          ? rawEntry
          : rawEntry?.code || rawEntry?.name || "";
      if (!val) continue;
      const info = resolveSourceLanguageInfo(val, languagesList);
      const sKey = (info.code || info.name).toLowerCase();
      if (!sKey || seenOnPaper.has(sKey)) continue;
      seenOnPaper.add(sKey);

      const sExisting = supportedLangMap.get(sKey) || {
        language: info.name,
        code: info.code,
        nativeName: info.nativeName,
        label: info.label,
        newspaperCount: 0,
      };
      sExisting.newspaperCount += 1;
      supportedLangMap.set(sKey, sExisting);
    }
  }

  const newspapersByState = Array.from(stateMap.values())
    .map((row) => ({
      ...row,
      districts: Array.from(row.districts).sort(),
      languages: Array.from(row.languages).sort(),
    }))
    .sort((a, b) => b.count - a.count || a.state.localeCompare(b.state));

  const newspapersByLanguage = Array.from(primaryLangMap.values()).sort(
    (a, b) => b.count - a.count || a.language.localeCompare(b.language)
  );

  const supportedLanguages = Array.from(supportedLangMap.values()).sort(
    (a, b) => b.newspaperCount - a.newspaperCount || a.language.localeCompare(b.language)
  );

  const namedStatesCount = newspapersByState.filter(
    (s) => s.hasExplicitState
  ).length;

  return {
    totalNewspapers: (newspapers || []).length,
    coveredStatesCount: namedStatesCount,
    coveredDistrictsCount: districtSet.size,
    newspapersByState,
    newspapersByLanguage,
    supportedLanguages,
    coverageSummaryText:
      (newspapers || []).length === 0
        ? "No newspapers configured yet"
        : `${namedStatesCount} State${namedStatesCount === 1 ? "" : "s"} · ${districtSet.size} District${districtSet.size === 1 ? "" : "s"} · ${supportedLanguages.length} Language${supportedLanguages.length === 1 ? "" : "s"}`,
  };
};

export const buildEditorialBharatBreakdown = (
  articles = [],
  newspapers = [],
  languagesList = FALLBACK_LANGUAGES
) => {
  const newspapersById = buildNewspapersByIdMap(newspapers);
  const langMap = new Map();
  const stateMap = new Map();
  const districtSet = new Set();

  for (const art of articles || []) {
    const langInfo = resolveSourceLanguageInfo(
      art?.languageCode || art?.language || "English",
      languagesList
    );
    const lKey = langInfo.name || "English";
    const lRow = langMap.get(lKey) || {
      language: lKey,
      code: langInfo.code,
      nativeName: langInfo.nativeName,
      label: langInfo.label,
      total: 0,
      awaitingReview: 0,
      approved: 0,
      published: 0,
      drafts: 0,
    };
    lRow.total += 1;
    if (art?.status === "Submitted" || art?.status === "Under Review") {
      lRow.awaitingReview += 1;
    } else if (art?.status === "Approved") {
      lRow.approved += 1;
    } else if (art?.status === "Published") {
      lRow.published += 1;
    } else if (art?.status === "Draft" || art?.status === "Changes Requested") {
      lRow.drafts += 1;
    }
    langMap.set(lKey, lRow);

    const geo = deriveArticleGeoContext(art, newspapersById);
    const stateBucket = geo.state || (geo.newspaperName ? `${geo.newspaperName} (Legacy)` : "Organization-wide");
    const stRow = stateMap.get(stateBucket) || {
      state: stateBucket,
      stateCode: geo.stateCode || "",
      count: 0,
      districts: new Set(),
    };
    stRow.count += 1;
    if (geo.district) {
      stRow.districts.add(geo.district);
      districtSet.add(`${geo.state || stateBucket}::${geo.district}`);
    }
    stateMap.set(stateBucket, stRow);
  }

  return {
    totalArticles: (articles || []).length,
    byLanguage: Array.from(langMap.values()).sort(
      (a, b) => b.total - a.total || a.language.localeCompare(b.language)
    ),
    byState: Array.from(stateMap.values())
      .map((s) => ({ ...s, districts: Array.from(s.districts).sort() }))
      .sort((a, b) => b.count - a.count || a.state.localeCompare(b.state)),
    coveredDistrictsCount: districtSet.size,
  };
};

export const buildJournalistBharatInsights = (
  myArticles = [],
  newspapers = [],
  languagesList = FALLBACK_LANGUAGES
) => {
  const base = buildEditorialBharatBreakdown(myArticles, newspapers, languagesList);
  const writingLangMap = new Map();

  // Collect supported writing languages ONLY from newspapers the journalist writes for
  // (or available org newspapers if the journalist has no linked newspapers yet).
  const myNewspaperIds = new Set();
  for (const art of myArticles || []) {
    const npRef = art?.newspaper;
    const npId = typeof npRef === "object" ? npRef?.id || npRef?._id : npRef;
    if (npId) myNewspaperIds.add(String(npId));

    const info = resolveSourceLanguageInfo(
      art?.languageCode || art?.language || "English",
      languagesList
    );
    writingLangMap.set((info.code || info.name).toLowerCase(), info);
  }

  const relevantPapers =
    myNewspaperIds.size > 0
      ? (newspapers || []).filter((n) => myNewspaperIds.has(String(n.id || n._id)))
      : newspapers || [];

  for (const np of relevantPapers) {
    const allSupported = [
      np?.languageCode || np?.language,
      ...(Array.isArray(np?.supportedLanguages) ? np.supportedLanguages : []),
    ];
    for (const rawEntry of allSupported) {
      const val =
        typeof rawEntry === "string"
          ? rawEntry
          : rawEntry?.code || rawEntry?.name || "";
      if (!val) continue;
      const info = resolveSourceLanguageInfo(val, languagesList);
      writingLangMap.set((info.code || info.name).toLowerCase(), info);
    }
  }

  return {
    ...base,
    supportedWritingLanguages: Array.from(writingLangMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
  };
};

export const buildOrganizationBharatProfile = (
  newspapers = [],
  languagesList = FALLBACK_LANGUAGES
) => {
  const summary = buildAdminBharatSummary(newspapers, languagesList);
  const dominantLanguage = summary.newspapersByLanguage[0] || null;
  return {
    ...summary,
    defaultPrimaryLanguage: dominantLanguage
      ? dominantLanguage.label
      : "English [en] (Default Fallback)",
    hasMultiLanguageSupport: summary.supportedLanguages.length > 1,
  };
};

// --- Translation Studio Dynamic Language Helpers ---

export const buildDynamicLanguageOptions = (
  languagesList = [],
  fallbackList = FALLBACK_LANGUAGES,
  { includeLegacy = [] } = {}
) => {
  const source =
    Array.isArray(languagesList) && languagesList.length > 0
      ? languagesList
      : fallbackList;

  const out = [];
  const seenCodes = new Set();
  const seenNames = new Set();

  for (const raw of source || []) {
    const norm = normalizeLanguageOption(raw);
    if (!norm || (!norm.name && !norm.code)) continue;

    const canonicalCode = normalizeBcp47Code(norm.code);
    const matchedFallback =
      findMatchingLanguage(canonicalCode || norm.name, fallbackList) || null;

    const merged = {
      code: canonicalCode || matchedFallback?.code || "",
      name: norm.name || matchedFallback?.name || norm.code,
      nativeName: norm.nativeName || matchedFallback?.nativeName || "",
      script: norm.script || matchedFallback?.script || "",
      direction:
        norm.direction === "rtl" || matchedFallback?.direction === "rtl"
          ? "rtl"
          : "ltr",
      fontStack: norm.fontStack || matchedFallback?.fontStack || "",
      isIndian: Boolean(norm.isIndian || matchedFallback?.isIndian),
    };

    const nameKey = merged.name.trim().toLowerCase();
    if (merged.code && seenCodes.has(merged.code)) continue;
    if (nameKey && seenNames.has(nameKey)) continue;

    if (merged.code) seenCodes.add(merged.code);
    if (nameKey) seenNames.add(nameKey);
    out.push(merged);
  }

  for (const legacyVal of includeLegacy || []) {
    const clean = String(legacyVal || "").trim();
    if (!clean) continue;
    const existing = findMatchingLanguage(clean, out);
    if (existing) continue;
    const fbMatch = findMatchingLanguage(clean, fallbackList);
    if (fbMatch) {
      const codeKey = normalizeBcp47Code(fbMatch.code);
      const nameKey = fbMatch.name.trim().toLowerCase();
      if (!seenCodes.has(codeKey) && !seenNames.has(nameKey)) {
        if (codeKey) seenCodes.add(codeKey);
        seenNames.add(nameKey);
        out.push({ ...fbMatch });
      }
      continue;
    }
    const lower = clean.toLowerCase();
    if (!seenNames.has(lower)) {
      seenNames.add(lower);
      out.push({
        code: "",
        name: clean,
        nativeName: "",
        script: "",
        direction: "ltr",
        fontStack: "",
        isIndian: false,
      });
    }
  }

  return out;
};

export const resolveLanguageMetadata = (
  value = "",
  languagesList = FALLBACK_LANGUAGES
) => {
  const options = buildDynamicLanguageOptions(languagesList, FALLBACK_LANGUAGES);
  const raw = String(value || "").trim();
  const matched = raw ? findMatchingLanguage(raw, options) : null;
  if (matched) {
    return {
      ...matched,
      label: languageLabel(matched),
    };
  }
  return {
    code: "",
    name: raw || "English",
    nativeName: "",
    script: "",
    direction: "ltr",
    fontStack: "",
    isIndian: false,
    label: raw || "English",
  };
};

export const filterLanguageOptions = (
  options = [],
  query = "",
  preserveValues = []
) => {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return options;

  const preserveSet = new Set(
    (preserveValues || [])
      .map((v) => String(v || "").trim().toLowerCase())
      .filter(Boolean)
  );

  return (options || []).filter((opt) => {
    const code = String(opt?.code || "").toLowerCase();
    const name = String(opt?.name || "").toLowerCase();
    const nativeName = String(opt?.nativeName || "").toLowerCase();
    const script = String(opt?.script || "").toLowerCase();
    if (preserveSet.has(code) || preserveSet.has(name)) {
      return true;
    }
    return (
      name.includes(needle) ||
      nativeName.includes(needle) ||
      code.includes(needle) ||
      script.includes(needle)
    );
  });
};



