import { getAiConfig, invokeStructuredAi } from "../ai/aiProvider.js";

const CATEGORY_RULES = [
  {
    category: "Politics",
    keywords: [
      "parliament",
      "election",
      "minister",
      "government",
      "policy",
      "bill",
      "senate",
      "cabinet",
      "municipal",
      "gazette",
    ],
  },
  {
    category: "Business",
    keywords: [
      "market",
      "economy",
      "trade",
      "gdp",
      "inflation",
      "bank",
      "startup",
      "investment",
      "revenue",
      "stock",
      "export",
    ],
  },
  {
    category: "Technology",
    keywords: [
      "ai",
      "software",
      "cyber",
      "digital",
      "cloud",
      "semiconductor",
      "chip",
      "tech",
      "satellite",
      "broadband",
    ],
  },
  {
    category: "Health",
    keywords: [
      "hospital",
      "vaccine",
      "health",
      "medical",
      "clinic",
      "disease",
      "pharma",
      "who",
      "public health",
    ],
  },
  {
    category: "Environment",
    keywords: [
      "climate",
      "solar",
      "renewable",
      "flood",
      "monsoon",
      "emissions",
      "water",
      "energy",
      "wildlife",
    ],
  },
  {
    category: "Sports",
    keywords: [
      "cricket",
      "football",
      "olympic",
      "tournament",
      "championship",
      "match",
      "athlete",
      "league",
    ],
  },
  {
    category: "Education",
    keywords: [
      "university",
      "school",
      "exam",
      "curriculum",
      "scholarship",
      "student",
      "campus",
      "research",
    ],
  },
];

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "into",
  "over",
  "after",
  "under",
  "about",
  "have",
  "will",
  "more",
  "says",
  "new",
]);

export const detectLanguageHeuristic = (text = "", fallback = "English") => {
  const sample = String(text || "");
  if (/[\u0A80-\u0AFF]/.test(sample)) return "Gujarati";
  if (/[\u0900-\u097F]/.test(sample)) return "Hindi";
  return fallback || "English";
};

export const extractKeywordsHeuristic = (text = "", feedCategories = []) => {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

  const counts = new Map();
  for (const word of words) {
    counts.set(word, (counts.get(word) || 0) + 1);
  }

  const sorted = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word);

  const merged = Array.from(
    new Set([
      ...feedCategories.map((c) => String(c).trim()).filter(Boolean),
      ...sorted,
    ])
  );

  return merged.slice(0, 6);
};

export const suggestCategoryHeuristic = ({
  headline = "",
  excerpt = "",
  sourceCategory = "General",
  feedCategories = [],
}) => {
  const combined = `${headline} ${excerpt} ${feedCategories.join(" ")}`.toLowerCase();

  let bestCategory = sourceCategory || "General";
  let bestHits = 0;

  for (const rule of CATEGORY_RULES) {
    let hits = 0;
    for (const kw of rule.keywords) {
      if (combined.includes(kw)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestCategory = rule.category;
    }
  }

  return bestCategory;
};

const buildShortSummaryHeuristic = (headline = "", excerpt = "") => {
  const base = (excerpt || headline || "").replace(/\s+/g, " ").trim();
  if (base.length <= 280) return base;
  return `${base.slice(0, 277).trim()}...`;
};

export const enrichCollectedNewsMetadata = async ({
  headline = "",
  excerpt = "",
  content = "",
  sourceCategory = "General",
  sourceLanguage = "English",
  sourceLocation = {},
  feedCategories = [],
  useAiEnrichment = true,
}) => {
  const textSample = `${headline} ${excerpt || content.slice(0, 800)}`.trim();
  const heuristicCategory = suggestCategoryHeuristic({
    headline,
    excerpt,
    sourceCategory,
    feedCategories,
  });
  const heuristicKeywords = extractKeywordsHeuristic(textSample, feedCategories);
  const heuristicLanguage = detectLanguageHeuristic(textSample, sourceLanguage);
  const heuristicSummary = buildShortSummaryHeuristic(headline, excerpt || content);

  const baseLocation = {
    country: sourceLocation?.country || "",
    state: sourceLocation?.state || "",
    city: sourceLocation?.city || "",
    label:
      sourceLocation?.label ||
      [sourceLocation?.city, sourceLocation?.state, sourceLocation?.country]
        .filter(Boolean)
        .join(", "),
  };

  const aiCfg = getAiConfig();
  if (!useAiEnrichment || !aiCfg.configured) {
    return {
      category: heuristicCategory,
      suggestedCategory: heuristicCategory,
      suggestedKeywords: heuristicKeywords,
      language: heuristicLanguage,
      location: baseLocation,
      shortSummary: heuristicSummary,
      aiMetadata: {
        status: "unavailable",
        provider: "",
        model: "",
        suggestedByAi: false,
        note: "Rule-based categorization applied because AI provider is not configured.",
      },
    };
  }

  try {
    const aiResult = await invokeStructuredAi({
      operationType: "categorize",
      systemPrompt:
        "You are an editorial news intake classifier for a multi-language newsroom. Return strict JSON only with category, keywords, language, locationLabel, and shortSummary.",
      userPrompt: `Classify this news item conservatively using only provided facts.\nHeadline: ${headline}\nExcerpt: ${(excerpt || content).slice(0, 1000)}\nSource Default Category: ${sourceCategory}\nSource Default Language: ${sourceLanguage}\n\nReturn strict JSON: {\n  "suggestedCategory": "one short news category",\n  "suggestedKeywords": ["kw1", "kw2"],\n  "language": "English | Gujarati | Hindi | other",\n  "locationLabel": "City/Region or empty string",\n  "shortSummary": "1-2 neutral sentences under 280 chars"\n}`,
      temperature: 0.1,
    });

    const data = aiResult.data || {};
    const suggestedCategory = String(
      data.suggestedCategory || heuristicCategory
    )
      .trim()
      .slice(0, 60);
    const suggestedKeywords = Array.isArray(data.suggestedKeywords)
      ? data.suggestedKeywords
          .map((k) => String(k || "").trim())
          .filter(Boolean)
          .slice(0, 6)
      : heuristicKeywords;
    const language = String(data.language || heuristicLanguage)
      .trim()
      .slice(0, 60);
    const locationLabel = String(data.locationLabel || baseLocation.label)
      .trim()
      .slice(0, 140);
    const shortSummary = String(data.shortSummary || heuristicSummary)
      .trim()
      .slice(0, 600);

    return {
      category: suggestedCategory || heuristicCategory,
      suggestedCategory: suggestedCategory || heuristicCategory,
      suggestedKeywords:
        suggestedKeywords.length > 0 ? suggestedKeywords : heuristicKeywords,
      language: language || heuristicLanguage,
      location: {
        ...baseLocation,
        label: locationLabel || baseLocation.label,
      },
      shortSummary: shortSummary || heuristicSummary,
      aiMetadata: {
        status: "completed",
        provider: aiResult.provider,
        model: aiResult.model,
        suggestedByAi: true,
        note: "AI-assisted intake classification applied.",
      },
    };
  } catch (err) {
    return {
      category: heuristicCategory,
      suggestedCategory: heuristicCategory,
      suggestedKeywords: heuristicKeywords,
      language: heuristicLanguage,
      location: baseLocation,
      shortSummary: heuristicSummary,
      aiMetadata: {
        status: "failed",
        provider: aiCfg.provider || "",
        model: aiCfg.model || "",
        suggestedByAi: false,
        note: `Fallback rule-based categorization used (${err?.message || "AI error"}).`.slice(
          0,
          300
        ),
      },
    };
  }
};
