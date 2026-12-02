import {
  ensureNonEmptyString,
  ensureStringArray,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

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
  const systemPrompt = `You are a digital newsroom SEO strategist for PRESSORA.
Optimize editorial headlines, meta descriptions, slugs, and readability strictly from article content without clickbait or ranking guarantees. Output strict JSON only.`;

  const userPrompt = `Optimize SEO metadata in ${language}.
Current Headline: ${title}
Current Summary: ${summary || "None"}
Target Keyword Hint: ${targetKeyword || "Derive best topic keyword from text"}

Article Content:
${content}

Return strict JSON:
{
  "seoTitle": "50-65 char descriptive SEO title",
  "metaDescription": "130-158 char informative meta summary",
  "focusKeyword": "primary search phrase",
  "secondaryKeywords": ["4-6 related topic keywords"],
  "suggestedSlug": "lowercase-hyphenated-url-slug",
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
      const rawSlug =
        stripUnsafeHtmlAndCode(raw.suggestedSlug) ||
        seoTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");

      return {
        seoTitle,
        metaDescription,
        focusKeyword,
        secondaryKeywords: ensureStringArray(raw.secondaryKeywords, [], 10),
        suggestedSlug: rawSlug
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 160),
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
