import Newspaper from "../../models/Newspaper.js";
import NewspaperCategory from "../../models/NewspaperCategory.js";
import ApiError from "../../utils/ApiError.js";
import { formatLanguagePromptContext } from "../../utils/languageUtils.js";
import {
  ensureNonEmptyString,
  ensureStringArray,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

export const categorizeNewsArticle = async ({
  organizationId,
  newspaperId = "",
  title = "",
  content,
  language = "English",
}) => {
  let availableCategories = [];
  let newspaperName = "Organization Desk";

  if (newspaperId) {
    const newspaper = await Newspaper.findOne({
      _id: newspaperId,
      organization: organizationId,
    });
    if (!newspaper) {
      throw new ApiError(404, "Selected newspaper not found in this organization.");
    }
    newspaperName = newspaper.name;
    availableCategories = await NewspaperCategory.find({
      newspaper: newspaper._id,
      organization: organizationId,
      status: "active",
    }).sort({ displayOrder: 1, name: 1 });
  } else {
    availableCategories = await NewspaperCategory.find({
      organization: organizationId,
      status: "active",
    })
      .sort({ displayOrder: 1, name: 1 })
      .limit(40);
  }

  const categoryNames = Array.from(
    new Set(availableCategories.map((c) => c.name))
  );

  const systemPrompt = `You are a newsroom taxonomy specialist for PRESSORA.
Classify the article strictly from its content and select the single best category from the provided list when available. Output strict JSON only.`;

  const languageLabel = formatLanguagePromptContext(language);
  const userPrompt = `Categorize this ${languageLabel} article for "${newspaperName}".
Available Categories: ${categoryNames.length > 0 ? categoryNames.join(", ") : "Politics, National, International, Business, Sports, Technology, Entertainment, Education, Health, Editorial"}

Headline: ${title || "Untitled"}
Content:
${content}

Return strict JSON:
{
  "mainCategory": "best matching category name",
  "relevantTags": ["3-6 editorial tags"],
  "keywords": ["4-8 topical keywords"],
  "newsTopic": "concise topic classification",
  "geographicRelevance": "Local | Regional | National | International | City/Country name",
  "reasoning": "brief explanation"
}`;

  const result = await invokeStructuredAi({
    operationType: "categorization",
    systemPrompt,
    userPrompt,
    temperature: 0.2,
    validateOutput: (raw) => {
      const suggested = ensureNonEmptyString(raw.mainCategory, "mainCategory");
      const matched = availableCategories.find(
        (cat) => cat.name.toLowerCase() === suggested.toLowerCase()
      );

      return {
        mainCategory: matched ? matched.name : suggested,
        matchedCategoryId: matched ? matched._id.toString() : null,
        availableCategories: availableCategories.map((c) => ({
          id: c._id.toString(),
          name: c.name,
          slug: c.slug,
        })),
        relevantTags: ensureStringArray(raw.relevantTags, [], 8),
        keywords: ensureStringArray(raw.keywords, [], 10),
        newsTopic: stripUnsafeHtmlAndCode(raw.newsTopic) || "General News",
        geographicRelevance:
          stripUnsafeHtmlAndCode(raw.geographicRelevance) || "National",
        reasoning: stripUnsafeHtmlAndCode(raw.reasoning) || "",
      };
    },
  });

  return result;
};
