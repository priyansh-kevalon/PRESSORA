/**
 * Central language registry for PRESSORA.
 * Codes use BCP-47 primary language tags where practical.
 * `fontStack` is a CSS font-family stack suitable for canvas/print rendering.
 */
export const LANGUAGES = Object.freeze([
  // --- Indian languages (Bharat Multilingual News Network) ---
  {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif",
    isIndian: true,
  },
  {
    code: "gu",
    name: "Gujarati",
    nativeName: "ગુજરાતી",
    script: "Gujarati",
    direction: "ltr",
    fontStack: "'Noto Sans Gujarati', 'Noto Serif Gujarati', Shruti, 'Gujarati MT', sans-serif",
    isIndian: true,
  },
  {
    code: "mr",
    name: "Marathi",
    nativeName: "मराठी",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif",
    isIndian: true,
  },
  {
    code: "bn",
    name: "Bengali",
    nativeName: "বাংলা",
    script: "Bengali",
    direction: "ltr",
    fontStack: "'Noto Sans Bengali', 'Noto Serif Bengali', Vrinda, 'Bangla MN', sans-serif",
    isIndian: true,
  },
  {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    script: "Tamil",
    direction: "ltr",
    fontStack: "'Noto Sans Tamil', 'Noto Serif Tamil', Latha, 'Tamil MN', sans-serif",
    isIndian: true,
  },
  {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    script: "Telugu",
    direction: "ltr",
    fontStack: "'Noto Sans Telugu', 'Noto Serif Telugu', Gautami, 'Telugu MN', sans-serif",
    isIndian: true,
  },
  {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    script: "Kannada",
    direction: "ltr",
    fontStack: "'Noto Sans Kannada', 'Noto Serif Kannada', Tunga, 'Kannada MN', sans-serif",
    isIndian: true,
  },
  {
    code: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    script: "Malayalam",
    direction: "ltr",
    fontStack: "'Noto Sans Malayalam', 'Noto Serif Malayalam', Kartika, 'Malayalam MN', sans-serif",
    isIndian: true,
  },
  {
    code: "pa",
    name: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    script: "Gurmukhi",
    direction: "ltr",
    fontStack: "'Noto Sans Gurmukhi', 'Noto Serif Gurmukhi', Raavi, 'Gurmukhi MN', sans-serif",
    isIndian: true,
  },
  {
    code: "or",
    name: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    script: "Odia",
    direction: "ltr",
    fontStack: "'Noto Sans Oriya', 'Noto Serif Oriya', Kalinga, 'Oriya MN', sans-serif",
    isIndian: true,
  },
  {
    code: "as",
    name: "Assamese",
    nativeName: "অসমীয়া",
    script: "Bengali-Assamese",
    direction: "ltr",
    fontStack: "'Noto Sans Bengali', 'Noto Serif Bengali', Vrinda, sans-serif",
    isIndian: true,
  },
  {
    code: "ur",
    name: "Urdu",
    nativeName: "اردو",
    script: "Arabic",
    direction: "rtl",
    fontStack: "'Noto Nastaliq Urdu', 'Noto Sans Arabic', 'Jameel Noori Nastaleeq', 'Urdu Typesetting', serif",
    isIndian: true,
  },
  {
    code: "sa",
    name: "Sanskrit",
    nativeName: "संस्कृतम्",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif",
    isIndian: true,
  },
  {
    code: "ks",
    name: "Kashmiri",
    nativeName: "कॉशुर / کٲشُر",
    script: "Devanagari/Arabic",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Nastaliq Urdu', 'Noto Sans Arabic', Mangal, serif",
    isIndian: true,
  },
  {
    code: "kok",
    name: "Konkani",
    nativeName: "कोंकणी",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif",
    isIndian: true,
  },
  {
    code: "mni",
    name: "Manipuri",
    nativeName: "মৈতৈলোন্",
    script: "Bengali/Meitei Mayek",
    direction: "ltr",
    fontStack: "'Noto Sans Meetei Mayek', 'Noto Sans Bengali', 'Noto Serif Bengali', sans-serif",
    isIndian: true,
  },
  {
    code: "ne",
    name: "Nepali",
    nativeName: "नेपाली",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, 'Kohinoor Devanagari', sans-serif",
    isIndian: true,
  },
  {
    code: "brx",
    name: "Bodo",
    nativeName: "बड़ो",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif",
    isIndian: true,
  },
  {
    code: "doi",
    name: "Dogri",
    nativeName: "डोगरी",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif",
    isIndian: true,
  },
  {
    code: "mai",
    name: "Maithili",
    nativeName: "मैथिली",
    script: "Devanagari",
    direction: "ltr",
    fontStack: "'Noto Sans Devanagari', 'Noto Serif Devanagari', Mangal, sans-serif",
    isIndian: true,
  },
  {
    code: "sat",
    name: "Santali",
    nativeName: "ᱥᱟᱱᱛᱟᱲᱤ",
    script: "Ol Chiki",
    direction: "ltr",
    fontStack: "'Noto Sans Ol Chiki', sans-serif",
    isIndian: true,
  },

  // --- Existing / international supported languages (preserved) ---
  {
    code: "en",
    name: "English",
    nativeName: "English",
    script: "Latin",
    direction: "ltr",
    fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif",
    isIndian: false,
  },
  {
    code: "es",
    name: "Spanish",
    nativeName: "Español",
    script: "Latin",
    direction: "ltr",
    fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif",
    isIndian: false,
  },
  {
    code: "fr",
    name: "French",
    nativeName: "Français",
    script: "Latin",
    direction: "ltr",
    fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif",
    isIndian: false,
  },
  {
    code: "de",
    name: "German",
    nativeName: "Deutsch",
    script: "Latin",
    direction: "ltr",
    fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif",
    isIndian: false,
  },
  {
    code: "ar",
    name: "Arabic",
    nativeName: "العربية",
    script: "Arabic",
    direction: "rtl",
    fontStack: "'Noto Sans Arabic', 'Noto Naskh Arabic', Tahoma, Arial, sans-serif",
    isIndian: false,
  },
  {
    code: "pt",
    name: "Portuguese",
    nativeName: "Português",
    script: "Latin",
    direction: "ltr",
    fontStack: "Inter, 'Segoe UI', Arial, Helvetica, sans-serif",
    isIndian: false,
  },
]);

export const LANGUAGES_BY_CODE = Object.freeze(
  LANGUAGES.reduce((acc, lang) => {
    acc[lang.code.toLowerCase()] = lang;
    return acc;
  }, {})
);

export const LANGUAGES_BY_NAME = Object.freeze(
  LANGUAGES.reduce((acc, lang) => {
    acc[lang.name.toLowerCase()] = lang;
    return acc;
  }, {})
);

export const INDIAN_LANGUAGES = Object.freeze(LANGUAGES.filter((l) => l.isIndian));
export const INTERNATIONAL_LANGUAGES = Object.freeze(LANGUAGES.filter((l) => !l.isIndian));

export const DEFAULT_LANGUAGE_CODE = "en";
