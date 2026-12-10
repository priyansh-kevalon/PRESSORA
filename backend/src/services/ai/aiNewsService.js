import Newspaper from "../../models/Newspaper.js";
import NewspaperCategory from "../../models/NewspaperCategory.js";
import ApiError from "../../utils/ApiError.js";
import {
  formatLanguagePromptContext,
  resolveLanguage,
} from "../../utils/languageUtils.js";
import { fetchSafeSourceContent } from "./urlFetcher.js";
import {
  ensureNonEmptyString,
  ensureStringArray,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

const LENGTH_GUIDANCE = {
  Short: "approximately 250-350 words (concise news brief)",
  Medium: "approximately 500-700 words (standard news report)",
  Long: "approximately 900-1200 words (in-depth feature report)",
};

export const generateAiNewsArticle = async ({
  organizationId,
  topic,
  sourceContent = "",
  sourceUrl = "",
  newspaperId = "",
  categoryId = "",
  language = "English",
  articleLength = "Medium",
  writingTone = "Professional",
  targetAudience = "General news readers",
  additionalInstructions = "",
}) => {
  let fetchedSourceText = "";
  let resolvedSourceUrl = sourceUrl.trim();

  if (resolvedSourceUrl) {
    const fetched = await fetchSafeSourceContent(resolvedSourceUrl);
    resolvedSourceUrl = fetched.finalUrl;
    fetchedSourceText = fetched.extractedText;
  }

  const combinedSource = [sourceContent.trim(), fetchedSourceText]
    .filter(Boolean)
    .join("\n\n---\nExtracted from Source URL:\n");

  let newspaperName = "";
  let categoryName = "";
  let availableCategoryNames = [];

  if (newspaperId) {
    const newspaper = await Newspaper.findOne({
      _id: newspaperId,
      organization: organizationId,
    });
    if (!newspaper) {
      throw new ApiError(404, "Selected newspaper not found in this organization.");
    }
    newspaperName = newspaper.name;

    const cats = await NewspaperCategory.find({
      newspaper: newspaper._id,
      organization: organizationId,
      status: "active",
    }).sort({ displayOrder: 1 });
    availableCategoryNames = cats.map((c) => c.name);

    if (categoryId) {
      const cat = cats.find((c) => c._id.toString() === categoryId);
      if (!cat) {
        throw new ApiError(
          400,
          "Selected category does not belong to the chosen newspaper."
        );
      }
      categoryName = cat.name;
    }
  }

  const langMeta = resolveLanguage(language);
  const languageLabel = formatLanguagePromptContext(language);

  const systemPrompt = `You are a senior newsroom journalist for PRESSORA.
STRICT FACTUAL ACCURACY RULES:
1. Rely ONLY on supplied source material and facts explicitly provided by the user.
2. NEVER invent quotes, statistics, dates, locations, official titles, organizations, or factual claims.
3. If supplied source material lacks key context needed for a complete article, explicitly list those gaps inside "missingInformation" instead of fabricating details.
4. Distinguish clearly between supplied facts ("suppliedFacts"), AI-composed prose, and any claims requiring verification ("unverifiedClaims").
5. Write headline, summary, content, SEO title, SEO description, and keywords naturally in ${languageLabel}, using proper ${langMeta.script || "target"} script and ${langMeta.direction === "rtl" ? "right-to-left (RTL)" : "left-to-right (LTR)"} newsroom conventions.
6. Output ONLY valid JSON matching the exact schema requested.`;

  const userPrompt = `Draft a news article in ${languageLabel}.
Topic: ${topic}
Newspaper Context: ${newspaperName || "Organization Desk"}
Requested Category: ${categoryName || "Suggest best fit"}
Available Newspaper Categories: ${availableCategoryNames.join(", ") || "General News, Business, Politics, Technology"}
Article Length: ${articleLength} (${LENGTH_GUIDANCE[articleLength] || LENGTH_GUIDANCE.Medium})
Writing Tone: ${writingTone}
Target Audience: ${targetAudience}
Additional Instructions: ${additionalInstructions || "None"}
Source URL: ${resolvedSourceUrl || "None provided"}

Supplied Source Material:
${combinedSource || "No full source article supplied—rely strictly on the topic statement and mark missing facts clearly."}

Return strict JSON with keys:
{
  "headline": "string",
  "alternativeHeadlines": ["string", "..."],
  "summary": "2-3 sentence editorial summary",
  "content": "multi-paragraph news article body separated by blank lines",
  "suggestedCategory": "string",
  "suggestedKeywords": ["string"],
  "seoTitle": "string <= 70 chars",
  "seoDescription": "string <= 160 chars",
  "sourceAttribution": "string",
  "suppliedFacts": ["string"],
  "missingInformation": ["string"],
  "unverifiedClaims": ["string"]
}`;

  const aiResult = await invokeStructuredAi({
    operationType: "news_generation",
    systemPrompt,
    userPrompt,
    temperature: 0.25,
    validateOutput: (raw) => ({
      headline: ensureNonEmptyString(raw.headline, "headline"),
      alternativeHeadlines: ensureStringArray(raw.alternativeHeadlines, [], 6),
      summary: ensureNonEmptyString(raw.summary, "summary"),
      content: ensureNonEmptyString(raw.content, "content"),
      suggestedCategory:
        stripUnsafeHtmlAndCode(raw.suggestedCategory) ||
        categoryName ||
        "General",
      suggestedKeywords: ensureStringArray(raw.suggestedKeywords, [], 10),
      seoTitle:
        stripUnsafeHtmlAndCode(raw.seoTitle) ||
        ensureNonEmptyString(raw.headline, "headline").slice(0, 70),
      seoDescription:
        stripUnsafeHtmlAndCode(raw.seoDescription) ||
        ensureNonEmptyString(raw.summary, "summary").slice(0, 160),
      sourceAttribution:
        stripUnsafeHtmlAndCode(raw.sourceAttribution) ||
        (resolvedSourceUrl
          ? `Based on source: ${resolvedSourceUrl}`
          : "Based on user-supplied newsroom notes"),
      suppliedFacts: ensureStringArray(raw.suppliedFacts, [], 15),
      missingInformation: ensureStringArray(raw.missingInformation, [], 15),
      unverifiedClaims: ensureStringArray(raw.unverifiedClaims, [], 15),
      requiresHumanVerification: true,
      isAiGenerated: true,
    }),
  });

  return {
    ...aiResult,
    resolvedSourceUrl,
  };
};
