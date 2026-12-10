import { formatLanguagePromptContext } from "../../utils/languageUtils.js";
import {
  ensureNonEmptyString,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

export const correctArticleGrammar = async ({
  text,
  language = "English",
}) => {
  const languageLabel = formatLanguagePromptContext(language);
  const systemPrompt = `You are a newspaper copy-desk proofreader for PRESSORA.
Check grammar, spelling, punctuation, sentence clarity, and readability without changing meaning, facts, quotes, or numbers. Output strict JSON only.`;

  const userPrompt = `Proofread and correct the following text in ${languageLabel}.

Original Text:
${text}

Return strict JSON:
{
  "correctedText": "full corrected text",
  "readabilityNotes": "brief assessment of clarity and tone",
  "changes": [
    {
      "original": "exact snippet from original text",
      "corrected": "replacement snippet",
      "reason": "why it was changed",
      "category": "Grammar | Spelling | Punctuation | Clarity"
    }
  ]
}`;

  return invokeStructuredAi({
    operationType: "grammar_correction",
    systemPrompt,
    userPrompt,
    temperature: 0.1,
    validateOutput: (raw) => ({
      correctedText: ensureNonEmptyString(raw.correctedText, "correctedText"),
      readabilityNotes: stripUnsafeHtmlAndCode(raw.readabilityNotes) || "",
      changes: Array.isArray(raw.changes)
        ? raw.changes
            .slice(0, 25)
            .map((c, idx) => ({
              id: `chg-${idx + 1}`,
              original: stripUnsafeHtmlAndCode(c?.original),
              corrected: stripUnsafeHtmlAndCode(c?.corrected),
              reason: stripUnsafeHtmlAndCode(c?.reason) || "Editorial improvement",
              category: stripUnsafeHtmlAndCode(c?.category) || "Grammar",
            }))
            .filter((c) => c.original || c.corrected)
        : [],
    }),
  });
};
