import {
  LANGUAGES,
  LANGUAGES_BY_CODE,
  LANGUAGES_BY_NAME,
  DEFAULT_LANGUAGE_CODE,
} from "../constants/languages.js";

const norm = (value) => String(value ?? "").trim().toLowerCase();

const normalizeToken = (value) =>
  norm(value)
    .replace(/_/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const CODE_ALIASES = Object.freeze({
  // Common BCP-47 / legacy / name variants
  in: "hi", // legacy Indonesian/Indian confusion guard only when explicitly mapped by name; kept out of auto-map
  he: "he",
  iw: "he",
  "zh-cn": "zh",
  "zh-hans": "zh",
  "zh-hant": "zh",
  nb: "no",
  nn: "no",
});

// Explicit name aliases (lowercased) -> canonical code
const NAME_ALIASES = Object.freeze({
  english: "en",
  hindi: "hi",
  gujarati: "gu",
  marathi: "mr",
  bengali: "bn",
  bangla: "bn",
  tamil: "ta",
  telugu: "te",
  kannada: "kn",
  malayalam: "ml",
  punjabi: "pa",
  panjabi: "pa",
  odia: "or",
  oriya: "or",
  assamese: "as",
  urdu: "ur",
  sanskrit: "sa",
  kashmiri: "ks",
  konkani: "kok",
  manipuri: "mni",
  "meitei": "mni",
  "meiteilon": "mni",
  nepali: "ne",
  bodo: "brx",
  dogri: "doi",
  maithili: "mai",
  santali: "sat",
  spanish: "es",
  french: "fr",
  german: "de",
  arabic: "ar",
  portuguese: "pt",
});

const DEFAULT_FONT_STACK = "Inter, 'Segoe UI', Arial, Helvetica, sans-serif";
const DEFAULT_RTL_FONT_STACK = "'Noto Sans Arabic', Tahoma, Arial, sans-serif";

const stripRegion = (code) => {
  const token = normalizeToken(code);
  if (!token) return "";
  // Handle BCP-47 like en-IN, gu_IN, zh-Hans-CN -> primary language subtag
  const primary = token.split("-")[0];
  return primary || token;
};

/**
 * Normalize a language code or name to a canonical registry code.
 * Accepts: code ("en", "gu-IN", "en_US"), English name ("Gujarati"), native name.
 * Returns canonical lowercase code, or "" for empty/unknown.
 */
export const normalizeLanguageCode = (input) => {
  const raw = normalizeToken(input);
  if (!raw) return "";

  // Direct code match (exact)
  if (LANGUAGES_BY_CODE[raw]) return LANGUAGES_BY_CODE[raw].code;

  // Name alias
  if (NAME_ALIASES[raw]) return NAME_ALIASES[raw];

  // Direct English name match
  if (LANGUAGES_BY_NAME[raw]) return LANGUAGES_BY_NAME[raw].code;

  // Native name match
  const byNative = LANGUAGES.find((l) => norm(l.nativeName) === raw);
  if (byNative) return byNative.code;

  // BCP-47 primary subtag (en-IN -> en)
  const primary = stripRegion(raw);
  if (primary && LANGUAGES_BY_CODE[primary]) return LANGUAGES_BY_CODE[primary].code;
  if (primary && NAME_ALIASES[primary]) return NAME_ALIASES[primary];

  // Alias map
  if (CODE_ALIASES[raw]) return CODE_ALIASES[raw];
  if (primary && CODE_ALIASES[primary]) return CODE_ALIASES[primary];

  return "";
};

/**
 * Look up a language registry entry by code or name.
 * Returns the language object or null.
 */
export const getLanguageByCode = (codeOrName) => {
  const code = normalizeLanguageCode(codeOrName);
  if (!code) {
    // Try direct name lookup as last resort for unknown-but-named inputs
    const byName = LANGUAGES_BY_NAME[norm(codeOrName)];
    return byName || null;
  }
  return LANGUAGES_BY_CODE[code] || null;
};

/**
 * Return the recommended CSS font-family stack for a language code/name.
 * Falls back to a sensible default (RTL-aware when direction is known).
 */
export const getFontStackForLanguage = (codeOrName) => {
  const lang = getLanguageByCode(codeOrName);
  if (lang?.fontStack) return lang.fontStack;
  // Unknown language: return neutral default
  return DEFAULT_FONT_STACK;
};

/**
 * Return text direction for a language code/name ("ltr" or "rtl").
 */
export const getLanguageDirection = (codeOrName) => {
  const lang = getLanguageByCode(codeOrName);
  return lang?.direction === "rtl" ? "rtl" : "ltr";
};

/**
 * Whether a language code/name is a supported registry entry.
 */
export const isSupportedLanguage = (codeOrName) => Boolean(getLanguageByCode(codeOrName));

/**
 * Whether a language is marked as Indian.
 */
export const isIndianLanguage = (codeOrName) => Boolean(getLanguageByCode(codeOrName)?.isIndian);

/**
 * List languages, optionally filtered.
 */
export const listLanguages = ({ indianOnly = false, internationalOnly = false } = {}) => {
  if (indianOnly) return LANGUAGES.filter((l) => l.isIndian);
  if (internationalOnly) return LANGUAGES.filter((l) => !l.isIndian);
  return [...LANGUAGES];
};

/**
 * Resolve a user-facing language value (code or name) to a canonical record.
 * Useful for backward compat where older records store "English" not "en".
 */
export const resolveLanguage = (input) => {
  const lang = getLanguageByCode(input);
  if (!lang) {
    return {
      code: "",
      name: String(input ?? "").trim(),
      nativeName: "",
      script: "",
      direction: "ltr",
      fontStack: DEFAULT_FONT_STACK,
      isIndian: false,
      known: false,
    };
  }
  return { ...lang, known: true };
};

/**
 * Resolve canonical article { language, languageCode } from incoming inputs.
 * Throws if an explicit non-empty languageCode is invalid/unsupported.
 */
export const resolveArticleLanguageFields = ({
  language,
  languageCode,
  fallbackLanguage = "English",
} = {}) => {
  const baseLanguage =
    String(language || fallbackLanguage || "English").trim() || "English";
  const explicitCode = String(languageCode || "").trim();
  const normalizedCode = explicitCode
    ? normalizeLanguageCode(explicitCode)
    : normalizeLanguageCode(baseLanguage);
  const lang = normalizedCode ? getLanguageByCode(normalizedCode) : null;
  if (explicitCode && !lang) {
    const err = new Error("Unsupported language code.");
    err.statusCode = 400;
    throw err;
  }
  return {
    language: lang?.name || baseLanguage,
    languageCode: lang?.code || "",
  };
};

/**
 * Format rich language metadata string for AI prompts (name, code, script, direction).
 */
export const formatLanguagePromptContext = (codeOrName = "English") => {
  const resolved = resolveLanguage(codeOrName || "English");
  const name = resolved.name || String(codeOrName || "English").trim() || "English";
  if (!resolved.known) {
    return name;
  }
  const dirLabel = resolved.direction === "rtl" ? "RTL" : "LTR";
  return `${name} (code: ${resolved.code}, script: ${resolved.script}, direction: ${dirLabel})`;
};

export const LANGUAGE_DEFAULTS = Object.freeze({
  DEFAULT_LANGUAGE_CODE,
  DEFAULT_FONT_STACK,
  DEFAULT_RTL_FONT_STACK,
});
