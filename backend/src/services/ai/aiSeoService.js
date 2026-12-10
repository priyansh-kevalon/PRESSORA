import crypto from "node:crypto";
import {
  formatLanguagePromptContext,
  resolveLanguage,
} from "../../utils/languageUtils.js";
import {
  ensureNonEmptyString,
  ensureStringArray,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

const toAsciiSlug = (text = "") =>
  String(text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 160);

/**
 * Produces a guaranteed non-empty lowercase ASCII slug even when
 * titles, keywords, and raw model slugs use non-Latin scripts
 * (Gujarati, Hindi, Marathi, Arabic, Urdu, etc.).
 */
export const buildAsciiSeoSlug = ({
  rawSlug = "",
  seoTitle = "",
  title = "",
  focusKeyword = "",
  secondaryKeywords = [],
  languageCode = "",
} = {}) => {
  const candidates = [
    rawSlug,
    seoTitle,
    focusKeyword,
    Array.isArray(secondaryKeywords) ? secondaryKeywords.join("-") : "",
    title,
  ];

  for (const candidate of candidates) {
    const ascii = toAsciiSlug(candidate);
    if (ascii) {
      return ascii;
    }
  }

  const prefix = toAsciiSlug(languageCode) || "news";
  const seed = `${title}|${seoTitle}|${focusKeyword}|${rawSlug}`;
  const hash = crypto
    .createHash("sha256")
    .update(seed || "pressora-article")
    .digest("hex")
    .slice(0, 8);

  return `${prefix}-story-${hash}`;
};

const buildSeoRubric = ({ seoTitle, metaDescription, focusKeyword, content }) => {
  const titleLen = seoTitle.length;
  const descLen = metaDescription.length;
  const wordCount = String(content || "").trim().split(/\s+/).filter(Boolean).length;
  const lowerContent = String(content || "").toLowerCase();
  const lowerKeyword = String(focusKeyword || "").toLowerCase().trim();

  const criteria = [
    {
      label: "SEO Title Length (45-65 chars optimal)",
      points: titleLen >= 45 && titleLen <= 65 ? 25 : titleLen >= 25 && titleLen <= 75 ? 15 : 5,
      maxPoints: 25,
    },
    {
      label: "Meta Description Length (120-160 chars optimal)",
      points: descLen >= 120 && descLen <= 160 ? 25 : descLen >= 70 && descLen <= 175 ? 15 : 5,
      maxPoints: 25,
    },
    {
      label: "Focus Keyword Relevance in Body",
      points: lowerKeyword && lowerContent.includes(lowerKeyword) ? 25 : lowerKeyword ? 10 : 0,
      maxPoints: 25,
    },
    {
      label: "Article Depth (>= 300 words)",
      points: wordCount >= 300 ? 25 : wordCount >= 120 ? 15 : 8,
      maxPoints: 25,
    },
  ];

  const totalScore = criteria.reduce((sum, item) => sum + item.points, 0);
  return {
    totalScore,
    criteria,
    disclaimer:
      "Score measures editorial metadata completeness and readability heuristics only; it does not guarantee search engine rankings.",
  };
};

export const optimizeArticleSeo = async ({
  title,
  summary = "",
  content,
  language = "English",
  targetKeyword = "",
}) => {
  const langMeta = resolveLanguage(language);
  const languageLabel = formatLanguagePromptContext(language);

  const systemPrompt = `You are a digital newsroom SEO strategist for PRESSORA.
Optimize editorial headlines, meta descriptions, slugs, and readability strictly from article content without clickbait or ranking guarantees.
Keep "seoTitle", "metaDescription", "focusKeyword", "secondaryKeywords", "readabilitySuggestions", and "headlineSuggestions" in ${languageLabel}.
CRITICAL SLUG RULE: "suggestedSlug" MUST ALWAYS be a lowercase ASCII URL slug containing only a-z, 0-9, and hyphens (romanize/transliterate or concisely translate non-Latin scripts such as Gujarati, Hindi, Arabic, or Urdu into ASCII). Output strict JSON only.`;

  const userPrompt = `Optimize SEO metadata in ${languageLabel}.
Current Headline: ${title}
Current Summary: ${summary || "None"}
Target Keyword Hint: ${targetKeyword || "Derive best topic keyword from text"}

Article Content:
${content}

Return strict JSON:
{
  "seoTitle": "50-65 char descriptive SEO title in ${langMeta.name || language}",
  "metaDescription": "130-158 char informative meta summary in ${langMeta.name || language}",
  "focusKeyword": "primary search phrase",
  "secondaryKeywords": ["4-6 related topic keywords"],
  "suggestedSlug": "lowercase-ascii-hyphenated-url-slug",
  "readabilitySuggestions": ["actionable structure/clarity tips"],
  "headlineSuggestions": ["alternative high-clarity headlines"]
}`;

  const result = await invokeStructuredAi({
    operationType: "seo_optimization",
    systemPrompt,
    userPrompt,
    temperature: 0.25,
    validateOutput: (raw) => {
      const seoTitle = ensureNonEmptyString(raw.seoTitle, "seoTitle").slice(0, 120);
      const metaDescription = ensureNonEmptyString(
        raw.metaDescription,
        "metaDescription"
      ).slice(0, 320);
      const focusKeyword =
        stripUnsafeHtmlAndCode(raw.focusKeyword) ||
        stripUnsafeHtmlAndCode(targetKeyword) ||
        "news";
      const secondaryKeywords = ensureStringArray(raw.secondaryKeywords, [], 10);
      const suggestedSlug = buildAsciiSeoSlug({
        rawSlug: stripUnsafeHtmlAndCode(raw.suggestedSlug),
        seoTitle,
        title,
        focusKeyword,
        secondaryKeywords,
        languageCode: langMeta.code || "news",
      });

      return {
        seoTitle,
        metaDescription,
        focusKeyword,
        secondaryKeywords,
        suggestedSlug,
        readabilitySuggestions: ensureStringArray(
          raw.readabilitySuggestions,
          [],
          8
        ),
        headlineSuggestions: ensureStringArray(raw.headlineSuggestions, [], 6),
        scoring: buildSeoRubric({
          seoTitle,
          metaDescription,
          focusKeyword,
          content,
        }),
      };
    },
  });

  return result;
};
