import { formatLanguagePromptContext } from "../../utils/languageUtils.js";
import {
  ensureNonEmptyString,
  ensureStringArray,
  invokeStructuredAi,
} from "./aiProvider.js";

export const summarizeNewsArticle = async ({
  content,
  targetLanguage = "English",
  summaryLength = "Medium",
}) => {
  const languageLabel = formatLanguagePromptContext(targetLanguage);
  const systemPrompt = `You are an editorial precision summarizer for PRESSORA.
Preserve the original meaning strictly. Never introduce any external fact, quote, date, or assumption not directly present in the article text. Output strict JSON only.`;

  const userPrompt = `Summarize the following article in ${languageLabel} (depth preference: ${summaryLength}).

Article Content:
${content}

Return strict JSON:
{
  "oneLineSummary": "single clear sentence",
  "shortSummary": "2-3 concise sentences",
  "detailedSummary": "detailed executive summary paragraph",
  "keyPoints": ["bullet key takeaways strictly from text"],
  "importantFacts": ["explicit verified names, dates, numbers, and factual statements from text"]
}`;

  return invokeStructuredAi({
    operationType: "summarization",
    systemPrompt,
    userPrompt,
    temperature: 0.2,
    validateOutput: (raw) => ({
      oneLineSummary: ensureNonEmptyString(raw.oneLineSummary, "oneLineSummary"),
      shortSummary: ensureNonEmptyString(raw.shortSummary, "shortSummary"),
      detailedSummary: ensureNonEmptyString(raw.detailedSummary, "detailedSummary"),
      keyPoints: ensureStringArray(raw.keyPoints, [], 10),
      importantFacts: ensureStringArray(raw.importantFacts, [], 12),
    }),
  });
};
