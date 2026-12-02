import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import { getPublicAiStatus } from "../services/ai/aiProvider.js";
import { generateAiNewsArticle } from "../services/ai/aiNewsService.js";
import { generateAiHeadlines } from "../services/ai/aiHeadlineService.js";
import { summarizeNewsArticle } from "../services/ai/aiSummaryService.js";
import { rewriteNewsArticle } from "../services/ai/aiRewriteService.js";
import { correctArticleGrammar } from "../services/ai/aiGrammarService.js";
import { optimizeArticleSeo } from "../services/ai/aiSeoService.js";
import { categorizeNewsArticle } from "../services/ai/aiCategorizationService.js";
import {
  SUPPORTED_TRANSLATION_LANGUAGES,
  translateNewsArticle,
} from "../services/ai/aiTranslationService.js";
import { checkOrganizationDuplicates } from "../services/ai/aiDuplicateService.js";
import { suggestArticleImages } from "../services/ai/aiImageService.js";
import {
  getAiArticleById,
  getAiHistoryById,
  getOrganizationAiUsageSummary,
  listAiHistory,
  recordAiGeneration,
  saveAiArticleToOrganization,
  updateAiArticleInOrganization,
} from "../services/ai/aiHistoryService.js";

const runTrackedAiOperation = async ({
  req,
  operationType,
  inputReference,
  language = "English",
  targetLanguage = "",
  newspaperId = null,
  categoryId = null,
  executor,
  summarizeOutput,
}) => {
  const startedAt = Date.now();
  try {
    const result = await executor();
    const durationMs = Date.now() - startedAt;

    const history = await recordAiGeneration({
      organizationId: req.organization._id,
      userId: req.user._id,
      newspaperId,
      categoryId,
      operationType,
      inputReference,
      outputReference: summarizeOutput(result.data),
      provider: result.provider,
      model: result.model,
      language,
      targetLanguage,
      usage: result.usage,
      status: "completed",
      durationMs,
    });

    return { result, historyId: history.id };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    await recordAiGeneration({
      organizationId: req.organization._id,
      userId: req.user._id,
      newspaperId,
      categoryId,
      operationType,
      inputReference,
      provider: "",
      model: "",
      language,
      targetLanguage,
      status: "failed",
      errorMessage: err.message,
      durationMs,
    }).catch(() => undefined);

    throw err;
  }
};

export const getAiStatus = asyncHandler(async (req, res) => {
  const isAdmin = roleHasPermission(
    req.membership.role,
    PERMISSIONS.AI_CONFIG_MANAGE
  );

  res.status(200).json(
    new ApiResponse(
      200,
      {
        ...getPublicAiStatus(isAdmin),
        supportedLanguages: SUPPORTED_TRANSLATION_LANGUAGES,
      },
      "AI newsroom configuration status retrieved."
    )
  );
});

export const generateNews = asyncHandler(async (req, res) => {
  const {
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
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "news_generation",
    newspaperId: newspaperId || null,
    categoryId: categoryId || null,
    language,
    inputReference: {
      topic,
      sourceUrl,
      language,
      tone: writingTone,
      length: articleLength,
      snippet: sourceContent.slice(0, 350),
    },
    executor: () =>
      generateAiNewsArticle({
        organizationId: req.organization._id,
        topic,
        sourceContent,
        sourceUrl,
        newspaperId,
        categoryId,
        language,
        articleLength,
        writingTone,
        targetAudience,
        additionalInstructions,
      }),
    summarizeOutput: (data) => ({
      headline: data.headline,
      summary: data.summary,
      payload: {
        suggestedCategory: data.suggestedCategory,
        missingInformationCount: data.missingInformation?.length || 0,
      },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        generated: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
          resolvedSourceUrl: result.resolvedSourceUrl || "",
        },
      },
      "AI news draft generated (human editorial review required)."
    )
  );
});

export const generateHeadlines = asyncHandler(async (req, res) => {
  const {
    content,
    language = "English",
    headlineStyle = "Newspaper Front-Page",
    targetAudience = "General readership",
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "headline_generation",
    language,
    inputReference: {
      language,
      tone: headlineStyle,
      snippet: content.slice(0, 350),
    },
    executor: () =>
      generateAiHeadlines({ content, language, headlineStyle, targetAudience }),
    summarizeOutput: (data) => ({
      headline: data.alternativeHeadlines?.[0] || "",
      payload: { totalOptions: data.alternativeHeadlines?.length || 0 },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        headlines: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      "AI headlines generated."
    )
  );
});

export const summarizeArticle = asyncHandler(async (req, res) => {
  const {
    content,
    targetLanguage = "English",
    summaryLength = "Medium",
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "summarization",
    language: targetLanguage,
    inputReference: {
      language: targetLanguage,
      length: summaryLength,
      snippet: content.slice(0, 350),
    },
    executor: () =>
      summarizeNewsArticle({ content, targetLanguage, summaryLength }),
    summarizeOutput: (data) => ({
      summary: data.shortSummary,
      payload: { keyPointsCount: data.keyPoints?.length || 0 },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        summary: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      "AI summary generated."
    )
  );
});

export const rewriteArticle = asyncHandler(async (req, res) => {
  const {
    title = "",
    content,
    language = "English",
    writingTone = "Professional",
    instructions = "",
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "rewrite",
    language,
    inputReference: {
      topic: title,
      language,
      tone: writingTone,
      snippet: content.slice(0, 350),
    },
    executor: () =>
      rewriteNewsArticle({ title, content, language, writingTone, instructions }),
    summarizeOutput: (data) => ({
      headline: data.rewrittenTitle,
      summary: data.rewrittenContent.slice(0, 400),
      payload: { improvementsCount: data.improvementsMade?.length || 0 },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        rewrite: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      "Article rewritten cleanly."
    )
  );
});

export const correctGrammar = asyncHandler(async (req, res) => {
  const { text, language = "English" } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "grammar_correction",
    language,
    inputReference: {
      language,
      snippet: text.slice(0, 350),
    },
    executor: () => correctArticleGrammar({ text, language }),
    summarizeOutput: (data) => ({
      summary: data.correctedText.slice(0, 400),
      payload: { changesCount: data.changes?.length || 0 },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        correction: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      "Grammar and copy check completed."
    )
  );
});

export const optimizeSeo = asyncHandler(async (req, res) => {
  const {
    title,
    summary = "",
    content,
    language = "English",
    targetKeyword = "",
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "seo_optimization",
    language,
    inputReference: {
      topic: title,
      language,
      snippet: targetKeyword || content.slice(0, 350),
    },
    executor: () =>
      optimizeArticleSeo({ title, summary, content, language, targetKeyword }),
    summarizeOutput: (data) => ({
      headline: data.seoTitle,
      summary: data.metaDescription,
      payload: {
        focusKeyword: data.focusKeyword,
        seoScore: data.scoring?.totalScore || 0,
      },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        seo: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      "SEO analysis and suggestions generated."
    )
  );
});

export const categorizeArticle = asyncHandler(async (req, res) => {
  const {
    newspaperId = "",
    title = "",
    content,
    language = "English",
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "categorization",
    newspaperId: newspaperId || null,
    language,
    inputReference: {
      topic: title,
      language,
      snippet: content.slice(0, 350),
    },
    executor: () =>
      categorizeNewsArticle({
        organizationId: req.organization._id,
        newspaperId,
        title,
        content,
        language,
      }),
    summarizeOutput: (data) => ({
      headline: data.mainCategory,
      summary: data.newsTopic,
      payload: {
        matchedCategoryId: data.matchedCategoryId,
        geographicRelevance: data.geographicRelevance,
      },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        categorization: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      "Article categorization completed."
    )
  );
});

export const translateArticle = asyncHandler(async (req, res) => {
  const {
    headline,
    summary = "",
    content,
    seoTitle = "",
    seoDescription = "",
    sourceLanguage = "English",
    targetLanguage,
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "translation",
    language: sourceLanguage,
    targetLanguage,
    inputReference: {
      topic: headline,
      language: sourceLanguage,
      targetLanguage,
      snippet: content.slice(0, 350),
    },
    executor: () =>
      translateNewsArticle({
        headline,
        summary,
        content,
        seoTitle,
        seoDescription,
        sourceLanguage,
        targetLanguage,
      }),
    summarizeOutput: (data) => ({
      headline: data.headline,
      summary: data.summary,
      payload: { sourceLanguage, targetLanguage },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        translation: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      `Translated content to ${targetLanguage} while keeping original intact.`
    )
  );
});

export const checkDuplicates = asyncHandler(async (req, res) => {
  const {
    title,
    content = "",
    excludeArticleId = null,
    useAiSemantic = false,
  } = req.body;

  const startedAt = Date.now();
  const report = await checkOrganizationDuplicates({
    organizationId: req.organization._id,
    title,
    content,
    excludeArticleId,
    useAiSemantic: Boolean(useAiSemantic),
  });

  const history = await recordAiGeneration({
    organizationId: req.organization._id,
    userId: req.user._id,
    operationType: "duplicate_check",
    inputReference: { topic: title, snippet: content.slice(0, 300) },
    outputReference: {
      headline: title,
      summary: `Checked ${report.checkedCount} org articles; found ${report.duplicates.length} candidate match(es).`,
      payload: { matchesCount: report.duplicates.length },
    },
    provider: report.provider,
    model: report.model,
    usage: report.usage || {},
    durationMs: Date.now() - startedAt,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { report, meta: { historyId: history.id } },
      "Duplicate check completed."
    )
  );
});

export const suggestImages = asyncHandler(async (req, res) => {
  const {
    headline,
    summary = "",
    category = "",
    language = "English",
  } = req.body;

  const { result, historyId } = await runTrackedAiOperation({
    req,
    operationType: "image_suggestion",
    language,
    inputReference: {
      topic: headline,
      language,
      snippet: summary.slice(0, 350),
    },
    executor: () =>
      suggestArticleImages({ headline, summary, category, language }),
    summarizeOutput: (data) => ({
      headline,
      summary: data.suggestedAltText,
      payload: { keywordCount: data.searchKeywords?.length || 0 },
    }),
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        suggestions: result.data,
        meta: {
          historyId,
          provider: result.provider,
          model: result.model,
          usage: result.usage,
        },
      },
      "AI image guidance generated."
    )
  );
});

export const getAiHistory = asyncHandler(async (req, res) => {
  const result = await listAiHistory({
    organizationId: req.organization._id,
    userId: req.user._id,
    membershipRole: req.membership.role,
    scope: req.query.scope || "mine",
    operationType: req.query.operationType || "",
    page: req.query.page || 1,
    limit: req.query.limit || 15,
  });

  res
    .status(200)
    .json(new ApiResponse(200, result, "AI generation history retrieved."));
});

export const getAiHistoryItem = asyncHandler(async (req, res) => {
  const item = await getAiHistoryById({
    organizationId: req.organization._id,
    userId: req.user._id,
    membershipRole: req.membership.role,
    historyId: req.params.id,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { item }, "AI generation record retrieved."));
});

export const getAiUsageAnalytics = asyncHandler(async (req, res) => {
  const usage = await getOrganizationAiUsageSummary({
    organizationId: req.organization._id,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { usage }, "Organization AI usage analytics retrieved.")
    );
});

export const saveAiArticle = asyncHandler(async (req, res) => {
  const article = await saveAiArticleToOrganization({
    organization: req.organization,
    user: req.user,
    payload: req.body,
  });

  res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { article },
        "AI-assisted article saved cleanly to organization workflow."
      )
    );
});

export const getAiArticle = asyncHandler(async (req, res) => {
  const article = await getAiArticleById({
    organizationId: req.organization._id,
    articleId: req.params.articleId,
    membershipRole: req.membership.role,
    user: req.user,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article loaded for AI Newsroom."));
});

export const updateAiArticle = asyncHandler(async (req, res) => {
  const article = await updateAiArticleInOrganization({
    organizationId: req.organization._id,
    membershipRole: req.membership.role,
    user: req.user,
    articleId: req.params.articleId,
    updates: req.body,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article updated cleanly."));
});
