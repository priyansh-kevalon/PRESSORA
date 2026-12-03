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

const splitIntoSentences = (text = "") =>
  normalizeWhitespace(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Checks whether an extracted claim and its cited sourceSentence trace directly
 * back to the original Article text without fabrication.
 */
export const isClaimTraceableToArticle = (
  sourceSentence = "",
  claimText = "",
  articleFullText = ""
) => {
  const normalizedArticle = normalizeWhitespace(articleFullText).toLowerCase();
  const cleanSentence = normalizeWhitespace(sourceSentence).toLowerCase();
  const cleanClaim = normalizeWhitespace(claimText).toLowerCase();

  if (!normalizedArticle || (!cleanSentence && !cleanClaim)) {
    return false;
  }

  if (cleanSentence && normalizedArticle.includes(cleanSentence)) {
    return true;
  }

  const probeTokens = normalizeWords(cleanSentence || cleanClaim);
  if (probeTokens.length === 0) return false;

  const articleSentences = splitIntoSentences(articleFullText);
  for (const candidateSentence of articleSentences) {
    const sentenceWordSet = new Set(normalizeWords(candidateSentence));
    if (sentenceWordSet.size === 0) continue;

    let matched = 0;
    for (const token of probeTokens) {
      if (sentenceWordSet.has(token)) matched += 1;
    }

    const tokenCoverage = matched / probeTokens.length;
    if (tokenCoverage >= 0.6) {
      return true;
    }
  }

  return false;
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
