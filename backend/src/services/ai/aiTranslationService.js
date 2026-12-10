import { LANGUAGES } from "../../constants/languages.js";
import {
  formatLanguagePromptContext,
  resolveLanguage,
} from "../../utils/languageUtils.js";
import {
  ensureNonEmptyString,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

export const SUPPORTED_TRANSLATION_LANGUAGES = Object.freeze(
  LANGUAGES.map((lang) => ({
    code: lang.code,
    name: lang.name,
    nativeName: lang.nativeName,
    script: lang.script,
    direction: lang.direction,
    isIndian: Boolean(lang.isIndian),
  }))
);

export const translateNewsArticle = async ({
  headline,
  summary = "",
  content,
  seoTitle = "",
  seoDescription = "",
  sourceLanguage = "English",
  targetLanguage,
}) => {
  const sourceMeta = resolveLanguage(sourceLanguage);
  const targetMeta = resolveLanguage(targetLanguage);
  const sourceLabel = formatLanguagePromptContext(sourceLanguage);
  const targetLabel = formatLanguagePromptContext(targetLanguage);

  const systemPrompt = `You are a professional multilingual newsroom translator for PRESSORA.
Translate accurately from ${sourceLabel} into ${targetLabel}.
STRICT RULES:
1. Write fluent, natural journalistic prose in the target script (${targetMeta.script || "target script"}) with appropriate ${targetMeta.direction === "rtl" ? "right-to-left (RTL)" : "left-to-right (LTR)"} punctuation and phrasing.
2. Preserve paragraph structure (blank-line separation).
3. Preserve proper nouns, official names, dates, currencies, statistics, and quoted attributions faithfully.
4. Never omit source attribution or add external facts.
5. Keep the original source meaning intact and output strict JSON only.`;

  const userPrompt = `Translate the following news article package from ${sourceLabel} to ${targetLabel}.

Headline: ${headline}
Summary: ${summary || "(empty)"}
SEO Title: ${seoTitle || "(empty)"}
SEO Description: ${seoDescription || "(empty)"}

Full Article Content:
${content}

Return strict JSON:
{
  "headline": "translated headline in ${targetMeta.name || targetLanguage}",
  "summary": "translated summary",
  "content": "translated multi-paragraph content preserving breaks",
  "seoTitle": "translated SEO title <= 70 chars",
  "seoDescription": "translated SEO description <= 160 chars",
  "translationNotes": "notes on preserved terminology or proper names"
}`;

  const result = await invokeStructuredAi({
    operationType: "translation",
    systemPrompt,
    userPrompt,
    temperature: 0.15,
    validateOutput: (raw) => ({
      sourceLanguage: sourceMeta.name || sourceLanguage,
      sourceLanguageCode: sourceMeta.code || "",
      targetLanguage: targetMeta.name || targetLanguage,
      targetLanguageCode: targetMeta.code || "",
      languageCode: targetMeta.code || "",
      headline: ensureNonEmptyString(raw.headline, "headline"),
      summary: stripUnsafeHtmlAndCode(raw.summary) || "",
      content: ensureNonEmptyString(raw.content, "content"),
      seoTitle: stripUnsafeHtmlAndCode(raw.seoTitle) || "",
      seoDescription: stripUnsafeHtmlAndCode(raw.seoDescription) || "",
      translationNotes: stripUnsafeHtmlAndCode(raw.translationNotes) || "",
      status: "draft",
      preservesOriginal: true,
    }),
  });

  return result;
};
