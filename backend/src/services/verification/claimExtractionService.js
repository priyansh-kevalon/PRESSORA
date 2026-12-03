import env from "../../config/env.js";
import { CLAIM_CATEGORIES } from "../../models/ArticleClaim.js";
import ApiError from "../../utils/ApiError.js";
import { computeTextSimilarity, normalizeWords } from "../ai/aiDuplicateService.js";
import {
  getPublicAiStatus,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "../ai/aiProvider.js";

const VALID_CATEGORIES = new Set(Object.values(CLAIM_CATEGORIES));
const VALID_IMPORTANCE = new Set(["high", "medium", "low"]);
const IMPORTANCE_RANK = Object.freeze({ high: 3, medium: 2, low: 1 });

const normalizeWhitespace = (text = "") =>
  String(text || "")
    .replace(/\s+/g, " ")
    .trim();

const stripPunctuation = (text = "") =>
  normalizeWhitespace(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const splitIntoSentences = (text = "") =>
  normalizeWhitespace(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

const normalizeExpandedText = (text = "") =>
  normalizeWhitespace(text)
    .toLowerCase()
    .replace(/\b(\d+(?:\.\d+)?)\s*m\b/g, "$1 million")
    .replace(/\b(\d+(?:\.\d+)?)\s*b\b/g, "$1 billion")
    .replace(/\b(\d+(?:\.\d+)?)\s*k\b/g, "$1 thousand")
    .replace(/(\d+(?:\.\d+)?)\s*percent\b/g, "$1%");

const MONTH_NAME_PREFIXES = new Set([
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "jan",
  "feb",
  "mar",
  "apr",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "oct",
  "nov",
  "dec",
]);

const SCALE_UNITS = new Set([
  "thousand",
  "million",
  "billion",
  "trillion",
  "crore",
  "lakh",
]);

const extractNumericMarkers = (text = "") => {
  const expanded = normalizeExpandedText(text);
  const percentages = new Set(
    (expanded.match(/\b\d[\d,]*(?:\.\d+)?%/g) || []).map((p) =>
      p.replace(/,/g, "")
    )
  );
  const numbers = new Set(
    (expanded.match(/\b\d[\d,]*(?:\.\d+)?\b/g) || []).map((n) =>
      n.replace(/,/g, "")
    )
  );
  const currencies = new Set(expanded.match(/[$₹€£]/g) || []);
  const months = new Set(
    (expanded.match(/\b[a-z]{3,9}\b/g) || [])
      .filter((w) => MONTH_NAME_PREFIXES.has(w))
      .map((w) => w.slice(0, 3))
  );
  const scales = new Set(
    (expanded.match(/\b[a-z]+\b/g) || []).filter((w) => SCALE_UNITS.has(w))
  );

  return { percentages, numbers, currencies, months, scales };
};

const tokenMatchesSet = (token, targetWords) => {
  if (targetWords.has(token)) return true;
  if (/^\d+$/.test(token) || token.length < 5) return false;
  const stem = token.slice(0, 4);
  for (const candidate of targetWords) {
    if (candidate.length >= 5 && candidate.startsWith(stem)) {
      return true;
    }
  }
  return false;
};

const extractProperEntities = (text = "") => {
  const matches = normalizeWhitespace(text).match(/\b[A-Z][a-zA-Z]{2,}\b/g) || [];
  return [...new Set(matches.map((m) => m.toLowerCase()))];
};

/**
 * Checks whether both the cited sourceSentence and the claimText itself
 * trace directly back to the original Article without fabricated figures,
 * dates, percentages, currencies, or unrelated assertions.
 */
export const isClaimTraceableToArticle = (
  sourceSentence = "",
  claimText = "",
  articleFullText = ""
) => {
  const normalizedArticle = normalizeWhitespace(articleFullText).toLowerCase();
  const cleanSentence = normalizeWhitespace(sourceSentence).toLowerCase();
  const cleanClaim = normalizeWhitespace(claimText).toLowerCase();

  // Require both non-empty sourceSentence and non-empty claimText.
  if (!normalizedArticle || !cleanSentence || !cleanClaim) {
    return false;
  }

  // 1. Verify sourceSentence traces back to the original Article copy.
  const strippedArticle = stripPunctuation(articleFullText);
  const strippedSentence = stripPunctuation(sourceSentence);
  let sentenceFoundInArticle =
    normalizedArticle.includes(cleanSentence) ||
    (strippedSentence.length > 0 && strippedArticle.includes(strippedSentence));

  if (!sentenceFoundInArticle) {
    const sentenceTokens = normalizeWords(cleanSentence);
    if (sentenceTokens.length === 0) return false;

    const articleSentences = splitIntoSentences(articleFullText);
    for (const candidateSentence of articleSentences) {
      const candidateSet = new Set(normalizeWords(candidateSentence));
      if (candidateSet.size === 0) continue;

      let matched = 0;
      for (const token of sentenceTokens) {
        if (tokenMatchesSet(token, candidateSet)) matched += 1;
      }
      if (matched / sentenceTokens.length >= 0.7) {
        sentenceFoundInArticle = true;
        break;
      }
    }
  }

  if (!sentenceFoundInArticle) {
    return false;
  }

  // 2. Verify every number, percentage, scale, month, and currency in claimText exists in sourceSentence/article.
  const claimMarkers = extractNumericMarkers(claimText);
  const sentenceMarkers = extractNumericMarkers(sourceSentence);
  const articleMarkers = extractNumericMarkers(articleFullText);

  for (const num of claimMarkers.numbers) {
    if (!sentenceMarkers.numbers.has(num) || !articleMarkers.numbers.has(num)) {
      return false;
    }
  }
  for (const pct of claimMarkers.percentages) {
    if (
      !sentenceMarkers.percentages.has(pct) ||
      !articleMarkers.percentages.has(pct)
    ) {
      return false;
    }
  }
  for (const scale of claimMarkers.scales) {
    if (!sentenceMarkers.scales.has(scale) || !articleMarkers.scales.has(scale)) {
      return false;
    }
  }
  for (const month of claimMarkers.months) {
    if (!sentenceMarkers.months.has(month) || !articleMarkers.months.has(month)) {
      return false;
    }
  }
  for (const curr of claimMarkers.currencies) {
    if (
      !sentenceMarkers.currencies.has(curr) &&
      !articleMarkers.currencies.has(curr)
    ) {
      return false;
    }
  }

  // 3. Verify claimText has genuine token & entity correspondence with sourceSentence and Article.
  const claimWords = normalizeWords(cleanClaim);
  if (claimWords.length === 0) return false;

  const sentenceWordSet = new Set(normalizeWords(cleanSentence));
  const articleWordSet = new Set(normalizeWords(normalizedArticle));

  let matchedSentenceWords = 0;
  let matchedArticleWords = 0;
  for (const token of claimWords) {
    if (tokenMatchesSet(token, sentenceWordSet)) matchedSentenceWords += 1;
    if (tokenMatchesSet(token, articleWordSet)) matchedArticleWords += 1;
  }

  const sentenceOverlap = matchedSentenceWords / claimWords.length;
  const articleOverlap = matchedArticleWords / claimWords.length;
  if (sentenceOverlap < 0.45 || articleOverlap < 0.55) {
    return false;
  }

  // Check multi-character proper entities (beyond leading word) trace to the article.
  const claimWithoutLeadingCap = String(claimText || "")
    .trim()
    .replace(/^[A-Z][a-zA-Z]{2,}\s+/, "");
  const claimEntities = extractProperEntities(claimWithoutLeadingCap);
  for (const entity of claimEntities) {
    if (MONTH_NAME_PREFIXES.has(entity)) continue;
    if (!tokenMatchesSet(entity, articleWordSet)) {
      return false;
    }
  }

  return true;
};

/**
 * Extracts verifiable factual claims from an Article without mutating the article
 * or fabricating facts. Returns honest "unavailable" status if AI is unconfigured.
 */
export const extractFactualClaimsForArticle = async ({
  article,
  maxClaims = env.verification.maxClaimsPerArticle,
}) => {
  const safeMaxClaims = Math.min(
    Math.max(
      Number.parseInt(maxClaims, 10) || env.verification.maxClaimsPerArticle,
      1
    ),
    env.verification.maxClaimsPerArticle
  );

  const title = normalizeWhitespace(article?.title || "");
  const summary = normalizeWhitespace(article?.summary || "");
  const content = normalizeWhitespace(article?.content || "");
  const fullText = [title, summary, content].filter(Boolean).join("\n\n");

  if (fullText.length < 15) {
    return {
      status: "completed",
      aiAvailable: true,
      claims: [],
      excludedCount: 0,
      deduplicatedCount: 0,
      untraceableRejectedCount: 0,
      provider: "",
      model: "",
      errorMessage: "",
    };
  }

  const systemPrompt = `You are a journalistic fact-checking extraction assistant for PRESSORA.
Your task is to extract ONLY concrete, verifiable factual claims present directly in the supplied news article.

Include:
- People, organizations, and official roles
- Locations, dates, and times
- Financial amounts, measurements, and statistics
- Government, police, judicial, or institutional announcements
- Accidents, incidents, elections, public events, scientific, medical, or public safety assertions

Strictly EXCLUDE:
- Pure opinions and editorial commentary
- Speculation presented as opinion or rhetoric
- Promotional language and slogans
- Unsupported value judgments

Rules:
1. Every extracted claim MUST include the exact verbatim "sourceSentence" copied from the article text.
2. NEVER invent numbers, dates, locations, names, or facts not written in the article.
3. Categorize each claim strictly as one of: statistic, quote, event, policy, attribution, other.
4. Set "isOpinion" true only if you included an opinion (prefer omitting opinions entirely).
5. Output ONLY valid JSON matching the exact schema.`;

  const userPrompt = `Extract up to ${safeMaxClaims} distinct factual claims from this article.

Title: ${title}
Summary: ${summary || "None"}
Content:
${content.slice(0, 12000)}

Return strict JSON:
{
  "claims": [
    {
      "claimText": "Concise standalone factual assertion directly backed by sourceSentence",
      "claimCategory": "statistic | quote | event | policy | attribution | other",
      "sourceSentence": "Exact verbatim sentence from the article",
      "importance": "high | medium | low",
      "isOpinion": false
    }
  ],
  "excludedNonFactualCount": 0
}`;

  try {
    const aiResult = await invokeStructuredAi({
      operationType: "claim_extraction",
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      validateOutput: (raw) => {
        if (!raw || typeof raw !== "object" || !Array.isArray(raw.claims)) {
          throw new ApiError(
            502,
            "AI claim extraction returned malformed structured output."
          );
        }

        const sanitized = [];
        let excludedOpinionCount = Number(raw.excludedNonFactualCount) || 0;
        let untraceableRejectedCount = 0;

        for (const item of raw.claims) {
          if (!item || typeof item !== "object") {
            throw new ApiError(
              502,
              "Malformed claim entry in AI extraction output."
            );
          }

          if (item.isOpinion === true) {
            excludedOpinionCount += 1;
            continue;
          }

          const claimText = stripUnsafeHtmlAndCode(
            normalizeWhitespace(item.claimText || "")
          ).slice(0, 1000);
          const sourceSentence = stripUnsafeHtmlAndCode(
            normalizeWhitespace(item.sourceSentence || "")
          ).slice(0, 1500);

          if (claimText.length < 5) {
            throw new ApiError(
              502,
              "AI claim extraction returned an invalid empty or overly short claim."
            );
          }

          if (!isClaimTraceableToArticle(sourceSentence, claimText, fullText)) {
            untraceableRejectedCount += 1;
            continue;
          }

          const rawCategory = String(item.claimCategory || "other")
            .trim()
            .toLowerCase();
          const claimCategory = VALID_CATEGORIES.has(rawCategory)
            ? rawCategory
            : CLAIM_CATEGORIES.OTHER;

          const rawImportance = String(item.importance || "medium")
            .trim()
            .toLowerCase();
          const importance = VALID_IMPORTANCE.has(rawImportance)
            ? rawImportance
            : "medium";

          sanitized.push({
            claimText,
            claimCategory,
            sourceSentence: sourceSentence || claimText,
            importance,
            extractionStatus: "extracted",
          });
        }

        // Deduplicate textually/semantically similar claims cleanly.
        const deduplicated = [];
        let deduplicatedCount = 0;

        for (const candidate of sanitized) {
          const existingIdx = deduplicated.findIndex((kept) => {
            if (
              kept.claimText.toLowerCase() === candidate.claimText.toLowerCase()
            ) {
              return true;
            }
            const sim = computeTextSimilarity({
              titleA: kept.claimText,
              bodyA: kept.sourceSentence,
              titleB: candidate.claimText,
              bodyB: candidate.sourceSentence,
            });
            return sim.similarityScore >= 72;
          });

          if (existingIdx !== -1) {
            deduplicatedCount += 1;
            const currentRank =
              IMPORTANCE_RANK[deduplicated[existingIdx].importance] || 1;
            const candidateRank = IMPORTANCE_RANK[candidate.importance] || 1;
            if (candidateRank > currentRank) {
              deduplicated[existingIdx] = {
                ...candidate,
                extractionStatus: "deduplicated",
              };
            }
            continue;
          }

          deduplicated.push(candidate);
        }

        return {
          claims: deduplicated.slice(0, safeMaxClaims),
          excludedCount: Math.max(0, excludedOpinionCount),
          deduplicatedCount,
          untraceableRejectedCount,
        };
      },
    });

    return {
      status: "completed",
      aiAvailable: true,
      claims: aiResult.data.claims,
      excludedCount: aiResult.data.excludedCount,
      deduplicatedCount: aiResult.data.deduplicatedCount,
      untraceableRejectedCount: aiResult.data.untraceableRejectedCount,
      provider: aiResult.provider,
      model: aiResult.model,
      errorMessage: "",
    };
  } catch (err) {
    if (err?.statusCode === 503) {
      const publicStatus = getPublicAiStatus(false);
      return {
        status: "unavailable",
        aiAvailable: false,
        claims: [],
        excludedCount: 0,
        deduplicatedCount: 0,
        untraceableRejectedCount: 0,
        provider: publicStatus.provider || "",
        model: publicStatus.model || "",
        errorMessage: err.message,
      };
    }
    throw err;
  }
};
