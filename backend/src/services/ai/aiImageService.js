import {
  ensureStringArray,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

export const suggestArticleImages = async ({
  headline,
  summary = "",
  category = "",
  language = "English",
}) => {
  const systemPrompt = `You are a photojournalism desk editor for PRESSORA.
Suggest ethical, rights-safe visual keywords, documentary photo descriptions, captions, and accessibility alt text.
NEVER direct journalists to use unlicensed or copyrighted third-party images.`;

  const userPrompt = `Create visual asset guidance in ${language} for this news story:
Headline: ${headline}
Category: ${category || "General"}
Summary: ${summary || "None"}

Return strict JSON:
{
  "searchKeywords": ["5-7 clean stock/archive search terms"],
  "suggestedDescriptions": ["3 visual composition ideas for licensed photojournalism or newsroom archives"],
  "suggestedCaptions": ["2 journalistic photo caption templates with placeholder attribution"],
  "suggestedAltText": "clear accessible alt-text description",
  "licensingReminder": "reminder to verify wire/public-domain/original photography rights"
}`;

  return invokeStructuredAi({
    operationType: "image_suggestion",
    systemPrompt,
    userPrompt,
    temperature: 0.3,
    validateOutput: (raw) => ({
      searchKeywords: ensureStringArray(raw.searchKeywords, [], 10),
      suggestedDescriptions: ensureStringArray(raw.suggestedDescriptions, [], 5),
      suggestedCaptions: ensureStringArray(raw.suggestedCaptions, [], 5),
      suggestedAltText:
        stripUnsafeHtmlAndCode(raw.suggestedAltText) ||
        `Editorial photograph illustrating ${stripUnsafeHtmlAndCode(headline)}`,
      licensingReminder:
        stripUnsafeHtmlAndCode(raw.licensingReminder) ||
        "Verify commercial editorial license, wire rights, or upload original newsroom media before publication.",
    }),
  });
};
