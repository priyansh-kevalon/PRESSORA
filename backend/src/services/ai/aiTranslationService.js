import {
  ensureNonEmptyString,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

export const SUPPORTED_TRANSLATION_LANGUAGES = Object.freeze([
  { code: "en", name: "English", script: "Latin" },
  { code: "gu", name: "Gujarati", script: "Gujarati" },
  { code: "hi", name: "Hindi", script: "Devanagari" },
  { code: "mr", name: "Marathi", script: "Devanagari" },
  { code: "es", name: "Spanish", script: "Latin" },
  { code: "fr", name: "French", script: "Latin" },
  { code: "de", name: "German", script: "Latin" },
  { code: "ar", name: "Arabic", script: "Arabic" },
]);

export const translateNewsArticle = async ({
  headline,
  summary = "",
  content,
  seoTitle = "",
  seoDescription = "",
  sourceLanguage = "English",
  targetLanguage,
}) => {
  const systemPrompt = `You are a professional multilingual newsroom translator for PRESSORA.
Translate accurately from ${sourceLanguage} into ${targetLanguage}.
STRICT RULES:
1. Preserve paragraph structure (blank-line separation).
2. Preserve proper nouns, official names, dates, currencies, statistics, and quoted attributions faithfully.
3. Never omit source attribution or add external facts.
4. Keep the original source meaning intact and output strict JSON only.`;

  const userPrompt = `Translate the following news article package from ${sourceLanguage} to ${targetLanguage}.

Headline: ${headline}
Summary: ${summary || "(empty)"}
SEO Title: ${seoTitle || "(empty)"}
SEO Description: ${seoDescription || "(empty)"}

Full Article Content:
${content}

Return strict JSON:
{
  "headline": "translated headline",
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
      sourceLanguage,
      targetLanguage,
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
