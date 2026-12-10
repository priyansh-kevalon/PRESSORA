import { formatLanguagePromptContext } from "../../utils/languageUtils.js";
import {
  ensureNonEmptyString,
  ensureStringArray,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

export const rewriteNewsArticle = async ({
  title = "",
  content,
  language = "English",
  writingTone = "Professional",
  instructions = "",
}) => {
  const languageLabel = formatLanguagePromptContext(language);
  const systemPrompt = `You are a senior copy editor for PRESSORA.
Rewrite articles for clarity, structure, flow, and tone while strictly preserving ALL names, dates, numbers, quotations, attributions, and factual claims from the original text. Output strict JSON only.`;

  const userPrompt = `Rewrite this article in ${languageLabel} using a ${writingTone} journalistic tone.
Additional editorial instructions: ${instructions || "Improve clarity, simplify dense sentences, improve paragraph structure, and reduce repetition."}
Original Title: ${title || "Untitled"}

Original Content:
${content}

Return strict JSON:
{
  "rewrittenTitle": "string",
  "rewrittenContent": "clean multi-paragraph rewritten article",
  "improvementsMade": ["summary of structural/readability edits"],
  "factPreservationNotes": ["confirmations of preserved names, figures, and quotes"]
}`;

  return invokeStructuredAi({
    operationType: "rewrite",
    systemPrompt,
    userPrompt,
    temperature: 0.25,
    validateOutput: (raw) => ({
      rewrittenTitle:
        stripUnsafeHtmlAndCode(raw.rewrittenTitle) || stripUnsafeHtmlAndCode(title),
      rewrittenContent: ensureNonEmptyString(
        raw.rewrittenContent,
        "rewrittenContent"
      ),
      improvementsMade: ensureStringArray(raw.improvementsMade, [], 10),
      factPreservationNotes: ensureStringArray(raw.factPreservationNotes, [], 10),
    }),
  });
};
