import Article from "../../models/Article.js";
import { getAiConfig, invokeStructuredAi } from "./aiProvider.js";

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "for",
  "with",
  "by",
  "is",
  "are",
  "was",
  "were",
  "that",
  "this",
  "at",
  "from",
  "as",
]);

export const normalizeWords = (text = "") =>
  String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));

export const computeJaccard = (setA, setB) => {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

const buildBigrams = (str = "") => {
  const clean = String(str).toLowerCase().replace(/\s+/g, " ").trim();
  const grams = new Set();
  for (let i = 0; i < clean.length - 1; i += 1) {
    grams.add(clean.slice(i, i + 2));
  }
  return grams;
};

export const computeDice = (textA, textB) => {
  const a = buildBigrams(textA);
  const b = buildBigrams(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let overlap = 0;
  for (const g of a) {
    if (b.has(g)) overlap += 1;
  }
  return (2 * overlap) / (a.size + b.size);
};

export const computeTextSimilarity = ({
  titleA = "",
  bodyA = "",
  titleB = "",
  bodyB = "",
}) => {
  const titleWordsA = new Set(normalizeWords(titleA));
  const titleWordsB = new Set(normalizeWords(titleB));
  const titleJaccard = computeJaccard(titleWordsA, titleWordsB);
  const titleDice = computeDice(titleA, titleB);
  const titleScore = Math.max(titleJaccard, titleDice);

  const bodyTokensA = new Set(normalizeWords(`${titleA} ${bodyA}`));
  const bodyTokensB = new Set(normalizeWords(`${titleB} ${bodyB}`));
  const bodyJaccard = computeJaccard(bodyTokensA, bodyTokensB);

  const combinedScore = Number(
    Math.min(1, titleScore * 0.6 + bodyJaccard * 0.4).toFixed(3)
  );

  return {
    titleScore,
    bodyJaccard,
    combinedScore,
    similarityScore: Math.round(combinedScore * 100),
  };
};

export const checkOrganizationDuplicates = async ({
  organizationId,
  title = "",
  content = "",
  excludeArticleId = null,
  threshold = 0.25,
  useAiSemantic = false,
}) => {
  const query = { organization: organizationId };
  if (excludeArticleId) {
    query._id = { $ne: excludeArticleId };
  }

  const existingArticles = await Article.find(query)
    .populate("author", "fullName email")
    .select("title section summary content status language updatedAt createdAt")
    .sort({ updatedAt: -1 })
    .limit(150);

  const candidateTitleTokens = new Set(normalizeWords(title));
  const candidateBodyTokens = new Set(normalizeWords(`${title} ${content}`));

  const matches = [];

  for (const doc of existingArticles) {
    const titleWords = new Set(normalizeWords(doc.title));
    const titleJaccard = computeJaccard(candidateTitleTokens, titleWords);
    const titleDice = computeDice(title, doc.title);
    const titleScore = Math.max(titleJaccard, titleDice);

    const docBodyTokens = new Set(
      normalizeWords(`${doc.title} ${doc.summary} ${doc.content}`)
    );
    const bodyJaccard = computeJaccard(candidateBodyTokens, docBodyTokens);

    const combinedScore = Number(
      Math.min(1, titleScore * 0.6 + bodyJaccard * 0.4).toFixed(3)
    );

    if (combinedScore >= threshold || titleScore >= 0.45) {
      const reasons = [];
      if (titleScore >= 0.45) reasons.push("High headline overlap");
      if (bodyJaccard >= 0.25) reasons.push("Significant content term similarity");
      if (reasons.length === 0) reasons.push("Topic and keyword overlap");

      matches.push({
        articleId: doc._id.toString(),
        title: doc.title,
        section: doc.section,
        language: doc.language || "English",
        status: doc.status,
        authorName: doc.author?.fullName || "Unknown",
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        similarityScore: Math.round(combinedScore * 100),
        titleSimilarity: Math.round(titleScore * 100),
        contentSimilarity: Math.round(bodyJaccard * 100),
        matchReasons: reasons,
      });
    }
  }

  matches.sort((a, b) => b.similarityScore - a.similarityScore);
  const topMatches = matches.slice(0, 8);

  let semanticNote = null;
  let aiMeta = { provider: "lexical-engine", model: "jaccard-dice-v1", usage: null };

  if (useAiSemantic && topMatches.length > 0 && getAiConfig().configured) {
    try {
      const semantic = await invokeStructuredAi({
        operationType: "duplicate_check",
        systemPrompt:
          "Compare a draft news story against candidate matches from the same newsroom organization. Output strict JSON only.",
        userPrompt: `Draft Title: ${title}\nDraft Content Excerpt: ${content.slice(0, 1200)}\n\nExisting Candidates:\n${topMatches
          .slice(0, 3)
          .map((m) => `- [${m.articleId}] ${m.title} (${m.similarityScore}%)`)
          .join("\n")}\n\nReturn strict JSON: { "assessment": "brief editorial overlap assessment" }`,
        temperature: 0.1,
      });
      semanticNote = semantic.data?.assessment || null;
      aiMeta = {
        provider: semantic.provider,
        model: semantic.model,
        usage: semantic.usage,
      };
    } catch {
      // Lexical duplicate check remains authoritative even if semantic enhancement fails.
    }
  }

  return {
    checkedCount: existingArticles.length,
    hasPotentialDuplicates: topMatches.length > 0,
    duplicates: topMatches,
    semanticAssessment: semanticNote,
    advisoryNotice:
      "Duplicate detection is advisory only. Editorial staff decide whether to merge, revise, or proceed.",
    ...aiMeta,
  };
};
