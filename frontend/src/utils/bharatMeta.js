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
        String(x.name || "").toLowerCase() === String(value || "").toLowerCase()
    );
    nextDist.district = d?.name || value;
    nextDist.districtCode = d?.code || "";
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
      d.code === dist.districtCode ||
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
      districtCode: String(selectedDistrict?.code || dist.districtCode || "").trim(),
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

