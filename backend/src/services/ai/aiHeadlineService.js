import ApiError from "../../utils/ApiError.js";
import { formatLanguagePromptContext } from "../../utils/languageUtils.js";
import {
  ensureStringArray,
  invokeStructuredAi,
} from "./aiProvider.js";

export const generateAiHeadlines = async ({
  content,
  language = "English",
  headlineStyle = "Newspaper Front-Page",
  targetAudience = "General readership",
}) => {
  const languageLabel = formatLanguagePromptContext(language);
  const systemPrompt = `You are a veteran print and digital copy chief at PRESSORA.
Generate truthful, accurate headlines grounded strictly in the provided article content.
Never exaggerate, sensationalize unsupported claims, or invent facts. Output strict JSON only.`;

  const userPrompt = `Create headline sets in ${languageLabel} tailored for "${targetAudience}" with preferred style "${headlineStyle}".

Article Content:
${content}

Return strict JSON with keys:
{
  "alternativeHeadlines": ["5 distinct alternative headlines"],
  "shortHeadlines": ["3 punchy short headlines under 55 chars"],
  "seoHeadlines": ["3 search-intent headlines with clear topic terms"],
  "newspaperHeadlines": ["3 authoritative formal broadsheet headlines"]
}`;

  return invokeStructuredAi({
    operationType: "headline_generation",
    systemPrompt,
    userPrompt,
    temperature: 0.35,
    validateOutput: (raw) => {
      const alt = ensureStringArray(raw.alternativeHeadlines, [], 5);
      if (alt.length === 0) {
        throw new ApiError(502, "AI provider did not return alternativeHeadlines.");
      }
      return {
        alternativeHeadlines: alt,
        shortHeadlines: ensureStringArray(raw.shortHeadlines, [], 5),
        seoHeadlines: ensureStringArray(raw.seoHeadlines, [], 5),
        newspaperHeadlines: ensureStringArray(raw.newspaperHeadlines, [], 5),
      };
    },
  });
};
