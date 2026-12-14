import Newspaper from "../../models/Newspaper.js";
import NewspaperCategory from "../../models/NewspaperCategory.js";
import ApiError from "../../utils/ApiError.js";
import {
  formatLanguagePromptContext,
  resolveLanguage,
} from "../../utils/languageUtils.js";
import { normalizeWords } from "./aiDuplicateService.js";
import { fetchSafeSourceContent } from "./urlFetcher.js";
import {
  ensureNonEmptyString,
  ensureStringArray,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "./aiProvider.js";

const LENGTH_GUIDANCE = {
  Short: "up to 250-350 words (concise news brief)",
  Medium: "up to 500-700 words (standard news report)",
  Long: "up to 900-1200 words (in-depth feature report)",
};

const BRIEF_SOURCE_TOKEN_THRESHOLD = 120;

const DATE_MONTH_REGEX =
  /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/gi;

const EXTRAPOLATIVE_CUE_PATTERNS = [
  /\baccording to\b/i,
  /\bexperts?\s+(?:say|note|warn|predict|believe|estimate)\b/i,
  /\banalysts?\s+(?:say|note|project|expect|estimate)\b/i,
  /\b(?:studies|research|reports?|surveys?)\s+(?:show|indicate|suggest|found|reveal)\b/i,
  /\b(?:projected|expected|forecast(?:ed)?)\s+to\b/i,
  /\b(?:leading to|resulting in|because of|due to|as a result)\b/i,
  /\b(?:should|must)\s+(?:adopt|invest|implement|prioritize|expand)\b/i,
  /\b(?:e-?commerce|cashless|shortages?|stockouts?|market trend|consumer preference)\b/i,
];

const NON_ENTITY_CAPITALIZED_WORDS = new Set([
  "I",
  "The",
  "A",
  "An",
  "And",
  "Or",
  "But",
  "For",
  "With",
  "From",
  "Into",
  "Over",
  "Under",
  "After",
  "Before",
  "Between",
  "Through",
  "During",
  "Without",
  "Against",
  "Among",
  "Around",
  "Across",
  "Beyond",
  "However",
  "Meanwhile",
  "Furthermore",
  "Additionally",
  "Therefore",
  "Moreover",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "Today",
  "Yesterday",
  "Tomorrow",
  "English",
  "Hindi",
  "Gujarati",
  "Urdu",
  "Arabic",
]);

const normalizeUnicodeDigits = (text = "") =>
  String(text).replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u0AE6-\u0AEF]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    if (code >= 0x0ae6 && code <= 0x0aef) return String(code - 0x0ae6);
    return ch;
  });

const detectDominantScript = (text = "") => {
  const value = String(text || "");
  if (/[\u0A80-\u0AFF]/.test(value)) return "Gujarati";
  if (/[\u0900-\u097F]/.test(value)) return "Devanagari";
  if (/[\u0600-\u06FF]/.test(value)) return "Arabic";
  if (/[\u0980-\u09FF]/.test(value)) return "Bengali";
  if (/[\u0B80-\u0BFF]/.test(value)) return "Tamil";
  if (/[\u0C00-\u0C7F]/.test(value)) return "Telugu";
  if (/[\u0C80-\u0CFF]/.test(value)) return "Kannada";
  if (/[\u0D00-\u0D7F]/.test(value)) return "Malayalam";
  if (/[\u0A00-\u0A7F]/.test(value)) return "Gurmukhi";
  if (/[A-Za-z]/.test(value)) return "Latin";
  return "Other";
};

export const dedupeNormalizedStrings = (values = [], maxItems = 15) => {
  const cleaned = ensureStringArray(values, [], Math.max(maxItems * 2, 30));
  const seen = new Set();
  const result = [];
  for (const item of cleaned) {
    const key = item.toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= maxItems) break;
  }
  return result;
};

const splitIntoCheckableSegments = (text = "") =>
  String(text || "")
    .split(/(?<=[.!?।۔\n])\s+|\n+/)
    .map((segment) => segment.replace(/\s+/g, " ").trim())
    .filter((segment) => segment.length >= 6);

const extractNumericAndDateMarkers = (text = "") => {
  const normalized = normalizeUnicodeDigits(text);
  const markers = new Set();

  const numericMatches = normalized.match(
    /(?:[$₹€£]\s*)?\d+(?:[.,]\d+)*(?:\s*%|\s*(?:percent|million|billion|thousand|crore|lakh))?/gi
  );
  for (const match of numericMatches || []) {
    const compact = match.toLowerCase().replace(/\s+/g, "");
    if (compact) markers.add(compact);
  }

  const monthMatches = normalized.match(DATE_MONTH_REGEX);
  for (const month of monthMatches || []) {
    markers.add(month.toLowerCase().slice(0, 3));
  }

  return [...markers];
};

const escapeRegex = (value = "") => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isMarkerPresentInReference = (marker, referenceNormalized, referenceNumericSet) => {
  if (referenceNumericSet.has(marker)) return true;
  if (/^[a-z]{3}$/.test(marker)) {
    return new RegExp(`\\b${escapeRegex(marker)}[a-z]*\\b`, "i").test(referenceNormalized);
  }
  const bareDigits = marker.replace(/[^\d.]/g, "");
  if (bareDigits && marker === bareDigits) {
    return referenceNumericSet.has(bareDigits);
  }
  return false;
};

const isMostlyTitleCase = (segment = "") => {
  const alphaWords = String(segment || "")
    .split(/\s+/)
    .map((token) => token.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ""))
    .filter((token) => token.length >= 4);
  if (alphaWords.length < 3) return false;
  const capitalizedCount = alphaWords.filter((token) => /^[A-Z][a-z]+$/.test(token)).length;
  return capitalizedCount / alphaWords.length >= 0.7;
};

const extractMidSentenceLatinEntities = (segment = "", ignoredNames = []) => {
  const ignoredLower = new Set(
    ignoredNames
      .filter(Boolean)
      .flatMap((name) => String(name).split(/\s+/))
      .map((token) => token.toLowerCase())
  );

  const entities = new Set();
  const titleCaseMode = isMostlyTitleCase(segment);
  const tokens = String(segment || "").split(/\s+/);

  for (let idx = 0; idx < tokens.length; idx += 1) {
    const clean = tokens[idx].replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
    if (!clean) continue;

    const isUpperAcronym = /^[A-Z]{2,6}$/.test(clean) && !NON_ENTITY_CAPITALIZED_WORDS.has(clean);
    const isMidSentenceProperNoun =
      !titleCaseMode &&
      idx > 0 &&
      /^[A-Z][a-z]{2,}$/.test(clean) &&
      !NON_ENTITY_CAPITALIZED_WORDS.has(clean);

    if ((isUpperAcronym || isMidSentenceProperNoun) && !ignoredLower.has(clean.toLowerCase())) {
      entities.add(clean);
    }
  }

  return [...entities];
};

const findUngroundedReasons = (
  segment,
  {
    referenceLower,
    referenceNormalizedNumeric,
    referenceNumericSet,
    referenceTokens,
    sourceScript,
    hasSourceMaterial,
    ignoredEntityWords,
    checkLowOverlap = false,
  }
) => {
  const reasons = [];

  const markers = extractNumericAndDateMarkers(segment);
  const ungroundedMarkers = markers.filter(
    (marker) => !isMarkerPresentInReference(marker, referenceLower, referenceNumericSet)
  );
  if (ungroundedMarkers.length > 0) {
    reasons.push(`ungrounded number/date (${ungroundedMarkers.join(", ")})`);
  }

  const entities = extractMidSentenceLatinEntities(segment, ignoredEntityWords);
  const ungroundedEntities = entities.filter((entity) => {
    const pattern = new RegExp(`\\b${escapeRegex(entity.toLowerCase())}\\b`, "i");
    return !pattern.test(referenceLower);
  });
  if (ungroundedEntities.length > 0) {
    reasons.push(`ungrounded entity (${ungroundedEntities.join(", ")})`);
  }

  for (const cuePattern of EXTRAPOLATIVE_CUE_PATTERNS) {
    const match = segment.match(cuePattern);
    if (match && !cuePattern.test(referenceNormalizedNumeric)) {
      reasons.push(`unsupported causal/trend wording ("${match[0]}")`);
      break;
    }
  }

  const segmentScript = detectDominantScript(segment);
  const sameScript =
    sourceScript === "Other" ||
    segmentScript === "Other" ||
    sourceScript === segmentScript;

  if (checkLowOverlap && hasSourceMaterial && sameScript) {
    const segTokens = normalizeWords(segment);
    if (segTokens.length >= 6) {
      const overlapCount = segTokens.filter((token) => referenceTokens.has(token)).length;
      if (overlapCount <= 1 || overlapCount / segTokens.length < 0.15) {
        reasons.push("claim appears outside supplied source facts");
      }
    }
  }

  return reasons;
};

export const buildArticleLengthDirective = (
  articleLength = "Medium",
  { hasSourceMaterial = false, sourceTokenCount = 0 } = {}
) => {
  const baseTarget = LENGTH_GUIDANCE[articleLength] || LENGTH_GUIDANCE.Medium;
  if (!hasSourceMaterial) {
    return (
      `Topic-only preliminary draft (maximum target ${baseTarget}). ` +
      `CRITICAL GROUNDING RULE: No full source material was supplied—keep the draft concise, ` +
      `mark unverified reporting clearly, and NEVER invent facts, figures, quotes, dates, entities, or background padding.`
    );
  }
  if (sourceTokenCount < BRIEF_SOURCE_TOKEN_THRESHOLD) {
    return (
      `Requested length setting: ${articleLength} (${baseTarget}). ` +
      `SOURCE-GROUNDING OVERRIDES WORD COUNT: Supplied source material is brief (${sourceTokenCount} key terms). ` +
      `Write a concise article strictly bounded by the supplied facts—NEVER pad, inflate, speculate, or invent background context to reach the word count.`
    );
  }
  return `${articleLength} (${baseTarget} max, strictly bounded by supplied facts with zero ungrounded padding)`;
};

export const evaluateArticleGrounding = ({
  raw = {},
  topic = "",
  combinedSource = "",
  resolvedSourceUrl = "",
  newspaperName = "",
  languageName = "",
  categoryName = "",
}) => {
  const hasSourceMaterial = Boolean(String(combinedSource || "").trim());
  const referenceText = hasSourceMaterial
    ? [topic, combinedSource].filter(Boolean).join("\n")
    : String(topic || "");
  const referenceNormalizedNumeric = normalizeUnicodeDigits(referenceText);
  const referenceLower = referenceNormalizedNumeric.toLowerCase();
  const referenceNumericSet = new Set(
    extractNumericAndDateMarkers(referenceNormalizedNumeric).flatMap((marker) => {
      const bare = marker.replace(/[^\d.]/g, "");
      return bare && bare !== marker ? [marker, bare] : [marker];
    })
  );
  const referenceTokens = new Set(normalizeWords(referenceText));
  const sourceScript = detectDominantScript(referenceText);
  const ignoredEntityWords = [newspaperName, languageName, categoryName];

  const checkContext = {
    referenceLower,
    referenceNormalizedNumeric,
    referenceNumericSet,
    referenceTokens,
    sourceScript,
    hasSourceMaterial,
    ignoredEntityWords,
  };

  const headline = ensureNonEmptyString(raw.headline, "headline");
  const alternativeHeadlines = dedupeNormalizedStrings(raw.alternativeHeadlines, 6);
  const summary = ensureNonEmptyString(raw.summary, "summary");
  const content = ensureNonEmptyString(raw.content, "content");
  const seoTitle =
    stripUnsafeHtmlAndCode(raw.seoTitle) || headline.slice(0, 70);
  const seoDescription =
    stripUnsafeHtmlAndCode(raw.seoDescription) || summary.slice(0, 160);

  const rawSuppliedFacts = dedupeNormalizedStrings(raw.suppliedFacts, 15);
  const suppliedFacts = rawSuppliedFacts.filter((fact) => {
    const reasons = findUngroundedReasons(fact, {
      ...checkContext,
      checkLowOverlap: false,
    });
    if (reasons.length > 0) return false;

    const factScript = detectDominantScript(fact);
    const sameScript =
      sourceScript === "Other" || factScript === "Other" || sourceScript === factScript;
    if (!sameScript) return true;

    const factTokens = normalizeWords(fact);
    if (factTokens.length === 0) return false;
    const overlapCount = factTokens.filter((token) => referenceTokens.has(token)).length;
    if (!hasSourceMaterial) {
      return overlapCount >= Math.min(2, factTokens.length) && overlapCount / factTokens.length >= 0.4;
    }
    return overlapCount >= 1;
  });

  const missingInformation = dedupeNormalizedStrings(raw.missingInformation, 15);
  const unverifiedClaims = dedupeNormalizedStrings(raw.unverifiedClaims, 15);
  const flaggedSegments = [];

  const checkFieldSegments = (fieldName, text, checkLowOverlap) => {
    for (const segment of splitIntoCheckableSegments(text)) {
      const reasons = findUngroundedReasons(segment, {
        ...checkContext,
        checkLowOverlap,
      });
      if (reasons.length > 0) {
        flaggedSegments.push(
          `Verify in ${fieldName} (${reasons.join("; ")}): "${segment}"`
        );
      }
    }
  };

  checkFieldSegments("headline", headline, hasSourceMaterial);
  for (const alt of alternativeHeadlines) {
    checkFieldSegments("alternative headline", alt, hasSourceMaterial);
  }
  checkFieldSegments("summary", summary, hasSourceMaterial);
  checkFieldSegments("article body", content, hasSourceMaterial);
  checkFieldSegments("SEO title", seoTitle, false);
  checkFieldSegments("SEO description", seoDescription, false);

  const mergedUnverifiedClaims = dedupeNormalizedStrings(
    [...unverifiedClaims, ...flaggedSegments],
    15
  );

  let sourceAttribution = stripUnsafeHtmlAndCode(raw.sourceAttribution);
  if (resolvedSourceUrl) {
    sourceAttribution = sourceAttribution || `Based on source: ${resolvedSourceUrl}`;
  } else if (hasSourceMaterial) {
    sourceAttribution = sourceAttribution || "Based on user-supplied newsroom notes";
  } else {
    const falselyVerified =
      !sourceAttribution ||
      (/\b(?:verified|supplied source|user-supplied|provided source|report)\b/i.test(
        sourceAttribution
      ) &&
        !/\btopic[- ]?(?:only|based)\b|\bno (?:external |full )?source\b/i.test(
          sourceAttribution
        ));
    sourceAttribution = falselyVerified
      ? "Topic-only preliminary draft (no full source material supplied; requires reporter verification)"
      : sourceAttribution;

    const hasTopicOnlyWarning = missingInformation.some((item) =>
      /\btopic[- ]?only\b|\bno (?:external |full )?source\b|\breporting notes?\b/i.test(item)
    );
    if (!hasTopicOnlyWarning) {
      missingInformation.unshift(
        "Full source verification required: no external source material or URL was supplied for this topic-only draft."
      );
    }
  }

  return {
    headline,
    alternativeHeadlines,
    summary,
    content,
    suggestedCategory:
      stripUnsafeHtmlAndCode(raw.suggestedCategory) || categoryName || "General",
    suggestedKeywords: dedupeNormalizedStrings(raw.suggestedKeywords, 10),
    seoTitle,
    seoDescription,
    sourceAttribution,
    suppliedFacts,
    missingInformation: dedupeNormalizedStrings(missingInformation, 15),
    unverifiedClaims: mergedUnverifiedClaims,
    requiresHumanVerification: true,
    isAiGenerated: true,
  };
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
  const hasSourceMaterial = Boolean(combinedSource.trim());
  const sourceTokenCount = normalizeWords(combinedSource).length;
  const lengthDirective = buildArticleLengthDirective(articleLength, {
    hasSourceMaterial,
    sourceTokenCount,
  });

  const systemPrompt = `You are a senior newsroom journalist and fact-checking editor for PRESSORA.
STRICT SOURCE-GROUNDING & FACTUAL ACCURACY RULES:
1. Rely ONLY on Supplied Source Material and the explicit Topic. Factual accuracy and strict grounding ALWAYS override requested article length—if supplied facts are brief, write a brief, faithful article and NEVER pad with invented background.
2. NEVER invent, infer, extrapolate, or add unsupported statistics, percentages, monetary figures, dates, years, locations, proper entities, quotes, causal claims ('because', 'due to', 'leading to'), market/consumer trends, policy/training recommendations, or product/category expansions (e.g., never turn 'online platforms' into 'e-commerce', 'online payments' into 'cashless preference', or 'digital inventory tools' into 'preventing shortages' unless explicitly stated in the source).
3. Apply these strict grounding rules uniformly across EVERY output field: headline, alternativeHeadlines, summary, content, seoTitle, and seoDescription.
4. When no full source article or notes are supplied (topic-only mode), explicitly treat the output as a preliminary topic-based draft rather than verified reporting: reflect that in sourceAttribution, leave suppliedFacts strictly limited or empty, and list needed reporting in missingInformation.
5. Populate suppliedFacts ONLY with facts explicitly present in Supplied Source Material. List missing reporting context in missingInformation and any unverified or questionable statements in unverifiedClaims.
6. Write naturally in ${languageLabel}, using proper ${langMeta.script || "target"} script and ${langMeta.direction === "rtl" ? "right-to-left (RTL)" : "left-to-right (LTR)"} newsroom conventions.
7. Output ONLY valid JSON matching the exact schema requested with properly escaped strings.`;

  const userPrompt = `Draft a strictly source-grounded news article in ${languageLabel}.
Topic: ${topic}
Newspaper Context: ${newspaperName || "Organization Desk"}
Requested Category: ${categoryName || "Suggest best fit"}
Available Newspaper Categories: ${availableCategoryNames.join(", ") || "General News, Business, Politics, Technology"}
Length & Grounding Policy: ${lengthDirective}
Writing Tone: ${writingTone}
Target Audience: ${targetAudience}
Additional Instructions: ${additionalInstructions || "None"}
Source URL: ${resolvedSourceUrl || "None provided"}
Source Mode: ${hasSourceMaterial ? "Source-grounded draft from supplied material" : "Topic-only preliminary draft (no external source material supplied)"}

Supplied Source Material:
${combinedSource || "NONE SUPPLIED — Rely strictly on the explicit Topic statement only. Label sourceAttribution as a topic-only preliminary draft and list all needed facts under missingInformation."}

Return strict JSON with keys:
{
  "headline": "strictly grounded headline string",
  "alternativeHeadlines": ["strictly grounded alternative headlines"],
  "summary": "concise strictly grounded editorial summary",
  "content": "strictly grounded article body separated by blank lines (concise if source material is brief)",
  "suggestedCategory": "string",
  "suggestedKeywords": ["string"],
  "seoTitle": "strictly grounded string <= 70 chars",
  "seoDescription": "strictly grounded string <= 160 chars",
  "sourceAttribution": "${hasSourceMaterial ? (resolvedSourceUrl ? `Based on source: ${resolvedSourceUrl}` : "Based on user-supplied newsroom notes") : "Topic-only preliminary draft (no full source material supplied)"}",
  "suppliedFacts": ["only facts explicitly found in Supplied Source Material"],
  "missingInformation": ["facts or reporting context not present in source"],
  "unverifiedClaims": ["any claim in the draft not directly verified by source"]
}`;

  const aiResult = await invokeStructuredAi({
    operationType: "news_generation",
    systemPrompt,
    userPrompt,
    temperature: 0.1,
    validateOutput: (raw) =>
      evaluateArticleGrounding({
        raw,
        topic,
        combinedSource,
        resolvedSourceUrl,
        newspaperName,
        languageName: langMeta.name,
        categoryName,
      }),
  });

  return {
    ...aiResult,
    resolvedSourceUrl,
  };
};
