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

