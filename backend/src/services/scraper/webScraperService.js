import mongoose from "mongoose";
import env from "../../config/env.js";
import { PERMISSIONS, roleHasPermission } from "../../config/permissions.js";
import AiGenerationHistory from "../../models/AiGenerationHistory.js";
import Article, { ARTICLE_STATUSES } from "../../models/Article.js";
import CollectedNews, {
  COLLECTED_IMPORT_METHODS,
  COLLECTED_IMPORT_STATUSES,
  COLLECTED_VERIFICATION_STATUSES,
} from "../../models/CollectedNews.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import Newspaper from "../../models/Newspaper.js";
import NewspaperCategory from "../../models/NewspaperCategory.js";
import NewsSource from "../../models/NewsSource.js";
import ApiError from "../../utils/ApiError.js";
import { stripMediaFileSignature } from "../../utils/mediaAccessUrl.js";
import { runWithOptionalTransaction } from "../../utils/transactionHelper.js";
import { recordAiGeneration } from "../ai/aiHistoryService.js";
import { resolveSafeExternalTarget } from "../ai/urlFetcher.js";
import { formatWorkflowArticleDetail } from "../articleWorkflowService.js";
import { evaluateCollectedItemDuplicates } from "../news/newsCollectionService.js";
import {
  computeCanonicalNewsHash,
  normalizeHttpUrl,
} from "../news/rssParserService.js";
import {
  extractStructuredDraftFromScrapedHtml,
  resolveScraperLanguage,
} from "./aiScraperService.js";
import { extractArticleFromHtml } from "./htmlArticleExtractor.js";
import { fetchWithRobotsCompliance } from "./robotsTxtService.js";

const POPULATE_DRAFT_ARTICLE_FIELDS = [
  { path: "author", select: "fullName email role" },
  { path: "newspaper", select: "name slug language languageCode region distribution" },
  { path: "category", select: "name slug" },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sanitizeExternalImageUrl = (rawUrl = "") => {
  const stripped = stripMediaFileSignature(String(rawUrl || "").trim());
  const normalized = normalizeHttpUrl(stripped);
  if (!normalized || normalized.length > 500) return "";
  if (normalized.includes("/api/media/files/")) return "";
  return normalized;
};

const buildSourceDomain = (rawUrl = "") => {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
};

const loadPopulatedDraftInOrganization = async (articleId, organizationId) => {
  if (!articleId || !mongoose.Types.ObjectId.isValid(String(articleId))) {
    return null;
  }
  return Article.findOne({
    _id: articleId,
    organization: organizationId,
  }).populate(POPULATE_DRAFT_ARTICLE_FIELDS);
};

const formatExistingScrapedResponse = async ({
  organizationId,
  collectedNews,
  actorId = null,
  membershipRole = "",
}) => {
  if (!collectedNews) return null;

  if (
    collectedNews.verificationStatus === COLLECTED_VERIFICATION_STATUSES.REJECTED
  ) {
    throw new ApiError(
      409,
      "This article URL was previously collected and marked rejected in your organization."
    );
  }

  if (!collectedNews.linkedArticle) {
    return null;
  }

  const existingArticle = await loadPopulatedDraftInOrganization(
    collectedNews.linkedArticle,
    organizationId
  );

  if (!existingArticle) {
    return null;
  }

  const canReviewArticles = roleHasPermission(
    membershipRole,
    PERMISSIONS.ARTICLES_REVIEW
  );
  const existingAuthorId =
    existingArticle.author?._id?.toString() ||
    existingArticle.author?.toString() ||
    "";
  const isAuthor = Boolean(actorId && existingAuthorId === actorId.toString());

  if (!canReviewArticles && !isAuthor) {
    throw new ApiError(
      409,
      "This article URL has already been extracted into a Draft by another newsroom member."
    );
  }

  const formattedArticle = formatWorkflowArticleDetail(existingArticle);
  return {
    statusCode: 200,
    reusedExistingDraft: true,
    duplicateUrl: true,
    article: formattedArticle,
    collectedNews,
    extraction: {
      sourceUrl: collectedNews.originalUrl || existingArticle.sourceInfo?.url || "",
      canonicalUrl: collectedNews.originalUrl || "",
      extractedHeadline: collectedNews.headline || "",
      author: collectedNews.author || "",
      publishedAt: collectedNews.publishedAt || null,
      wordCount: collectedNews.content
        ? collectedNews.content.split(/\s+/).filter(Boolean).length
        : 0,
      languageHint: existingArticle.languageCode || "",
      featuredImage: collectedNews.imageUrl || "",
    },
    ai: {
      historyId: existingArticle.aiMetadata?.historyId
        ? existingArticle.aiMetadata.historyId.toString()
        : null,
      provider:
        existingArticle.aiMetadata?.provider ||
        collectedNews.aiMetadata?.provider ||
        "",
      model:
        existingArticle.aiMetadata?.model ||
        collectedNews.aiMetadata?.model ||
        "",
      usage: null,
      sourceAttribution: existingArticle.sourceInfo?.attribution || "",
      suppliedFacts: [],
      missingInformation: existingArticle.aiMetadata?.missingInformation || [],
      unverifiedClaims: existingArticle.aiMetadata?.unverifiedClaims || [],
      requiresHumanVerification: Boolean(
        existingArticle.aiMetadata?.requiresHumanVerification
      ),
    },
    duplicateAdvisory: {
      duplicateStatus: collectedNews.duplicateStatus,
      duplicateGroupId: collectedNews.duplicateGroupId || "",
      matches: collectedNews.duplicateMatches || [],
    },
  };
};

const linkCompletedAiHistorySafely = async ({
  historyId,
  organizationId,
  articleId,
}) => {
  if (!historyId || !articleId) return;
  await AiGenerationHistory.updateOne(
    {
      _id: historyId,
      organization: organizationId,
      article: null,
      status: "completed",
    },
    { $set: { article: articleId } }
  ).catch(() => undefined);
};

const resolveConcurrentDuplicateScrapedDraft = async ({
  organizationId,
  canonicalUrlHash,
  actorId = null,
  membershipRole = "",
  historyId = null,
  assertCanWrite = null,
  signal = null,
}) => {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await ensureCanWrite(assertCanWrite, signal);

    const existing = await CollectedNews.findOne({
      organization: organizationId,
      canonicalUrlHash,
    });

    if (existing) {
      const response = await formatExistingScrapedResponse({
        organizationId,
        collectedNews: existing,
        actorId,
        membershipRole,
      });
      if (response) {
        await ensureCanWrite(assertCanWrite, signal);
        await linkCompletedAiHistorySafely({
          historyId,
          organizationId,
          articleId: response.article.id,
        });
        return response;
      }
    }

    if (attempt < 11) {
      await sleep(40);
    }
  }

  throw new ApiError(
    409,
    "This article URL is already being processed or exists in your organization."
  );
};

const recordScraperEditorialActivitySafely = async (activityPayload) => {
  try {
    await EditorialActivity.create(activityPayload);
    return true;
  } catch (auditErr) {
    console.error(
      `[SCRAPER] EditorialActivity audit log failed for article ${
        activityPayload?.article || "unknown"
      }: ${auditErr?.message || "unknown error"}`
    );
    return false;
  }
};

const resolveOrganizationContext = async ({
  organizationId,
  newspaperId = "",
  categoryId = "",
  sourceId = "",
}) => {
  let newspaperDoc = null;
  let categoryDoc = null;
  let sourceDoc = null;
  let availableCategoryNames = [];

  if (newspaperId) {
    newspaperDoc = await Newspaper.findOne({
      _id: newspaperId,
      organization: organizationId,
    });
    if (!newspaperDoc) {
      throw new ApiError(404, "Selected newspaper not found in this organization.");
    }

    const categories = await NewspaperCategory.find({
      newspaper: newspaperDoc._id,
      organization: organizationId,
      status: "active",
    }).sort({ displayOrder: 1, name: 1 });
    availableCategoryNames = categories.map((cat) => cat.name);
  }

  if (categoryId) {
    categoryDoc = await NewspaperCategory.findOne({
      _id: categoryId,
      organization: organizationId,
    });
    if (!categoryDoc) {
      throw new ApiError(404, "Selected category not found in this organization.");
    }
    if (
      newspaperDoc &&
      categoryDoc.newspaper.toString() !== newspaperDoc._id.toString()
    ) {
      throw new ApiError(
        400,
        "Selected category does not belong to the chosen newspaper."
      );
    }
    if (!newspaperDoc && categoryDoc.newspaper) {
      newspaperDoc = await Newspaper.findOne({
        _id: categoryDoc.newspaper,
        organization: organizationId,
      });
      if (newspaperDoc) {
        const categories = await NewspaperCategory.find({
          newspaper: newspaperDoc._id,
          organization: organizationId,
          status: "active",
        }).sort({ displayOrder: 1, name: 1 });
        availableCategoryNames = categories.map((cat) => cat.name);
      }
    }
  }

  if (sourceId) {
    sourceDoc = await NewsSource.findOne({
      _id: sourceId,
      organization: organizationId,
    }).select("name sourceType reliabilityRating category language location");
    if (!sourceDoc) {
      throw new ApiError(404, "Selected news source not found in this organization.");
    }
  }

  return {
    newspaperDoc,
    categoryDoc,
    sourceDoc,
    availableCategoryNames,
  };
};

export const scrapeUrlToNewsroomDraft = async ({
  organizationId,
  actorId,
  membershipRole = "",
  payload = {},
}) => {
  return runScrapeToDraftCore({
    organizationId,
    actorId,
    membershipRole,
    payload,
    mode: "manual",
  });
};

/**
 * Internal/runtime-safe candidate scrape used by Batch 3C website scraping runtime.
 * Requires a pre-validated designated Admin/Editor author (actorId) and org-scoped source.
 */
export const scrapeWebsiteSourceCandidateToDraft = async ({
  organizationId,
  actorId,
  actorRole = "",
  sourceDoc = null,
  sourceUrl,
  allowedOrigin = "",
  assertCanWrite = null,
  signal = null,
}) => {
  return runScrapeToDraftCore({
    organizationId,
    actorId,
    membershipRole: actorRole,
    payload: {
      url: sourceUrl,
      sourceId: sourceDoc?._id?.toString?.() || "",
      language: sourceDoc?.language || "",
      // Runtime uses defaults; no UI-selected newspaper/category.
    },
    mode: "scheduled",
    sourceDocOverride: sourceDoc,
    allowedOrigin,
    assertCanWrite,
    signal,
  });
};

const throwIfAborted = (signal) => {
  if (signal?.aborted) {
    const reason = signal.reason;
    if (reason instanceof Error) throw reason;
    const err = new ApiError(409, "Website scrape run was cancelled.");
    err.code = "LEASE_ABORTED";
    throw err;
  }
};

const isLeaseControlError = (err) =>
  err?.code === "LEASE_LOST" || err?.code === "LEASE_ABORTED";

const ensureCanWrite = async (assertCanWrite, signal) => {
  throwIfAborted(signal);
  if (typeof assertCanWrite === "function") {
    await assertCanWrite();
  }
  throwIfAborted(signal);
};

const runScrapeToDraftCore = async ({
  organizationId,
  actorId,
  membershipRole = "",
  payload = {},
  mode = "manual",
  sourceDocOverride = null,
  allowedOrigin = "",
  assertCanWrite = null,
  signal = null,
}) => {
  const submittedUrl = String(payload.url || "").trim();
  const {
    newspaperId = "",
    categoryId = "",
    sourceId = "",
    language = "",
    languageCode = "",
    articleLength = "Medium",
    writingTone = "Professional",
    targetAudience = "General news readers",
    additionalInstructions = "",
  } = payload;

  // 1. Validate caller-referenced org resources before outbound HTTP or AI usage.
  let newspaperDoc = null;
  let categoryDoc = null;
  let sourceDoc = sourceDocOverride || null;
  let availableCategoryNames = [];

  if (!sourceDocOverride) {
    ({ newspaperDoc, categoryDoc, sourceDoc, availableCategoryNames } =
      await resolveOrganizationContext({
        organizationId,
        newspaperId,
        categoryId,
        sourceId,
      }));
  } else {
    // Runtime path: source is pre-validated/locked by caller. Still resolve optional org context if explicitly supplied.
    ({ newspaperDoc, categoryDoc, availableCategoryNames } =
      await resolveOrganizationContext({
        organizationId,
        newspaperId,
        categoryId,
        sourceId: "",
      }));
    // Defensive org-scope check for preloaded source.
    if (String(sourceDoc.organization?._id || sourceDoc.organization) !== String(organizationId)) {
      throw new ApiError(403, "News source does not belong to this organization.");
    }
  }

  await ensureCanWrite(assertCanWrite, signal);

  // 2. Pre-flight SSRF URL validation and pre-fetch canonical duplicate lookup (uncapped URL before dedup).
  const { url: validatedInitialUrl } = await resolveSafeExternalTarget(submittedUrl);
  const preFetchUncappedUrl = normalizeHttpUrl(
    validatedInitialUrl.toString(),
    "",
    2048
  );
  const preFetchHash = computeCanonicalNewsHash({
    originalUrl: preFetchUncappedUrl,
  });

  if (preFetchHash) {
    const existingPreFetch = await CollectedNews.findOne({
      organization: organizationId,
      canonicalUrlHash: preFetchHash,
    });
    const reusedPre = await formatExistingScrapedResponse({
      organizationId,
      collectedNews: existingPreFetch,
      actorId,
      membershipRole,
    });
    if (reusedPre) {
      return reusedPre;
    }
  }

  await ensureCanWrite(assertCanWrite, signal);

  // 3. Fetch URL while enforcing SSRF rules and robots.txt on every redirect hop.
  const { finalUrl, rawText } = await fetchWithRobotsCompliance(
    preFetchUncappedUrl,
    {
      accept: "text/html, application/xhtml+xml, text/plain;q=0.9",
      timeoutMs: env.rss.fetchTimeoutMs,
      maxBytes: env.rss.maxFeedBytes,
      allowedContentTypes: ["text/html", "application/xhtml+xml", "text/plain"],
      ...(allowedOrigin ? { allowedOrigin } : {}),
    }
  );

  const resolvedSourceUncappedUrl = normalizeHttpUrl(finalUrl, "", 2048);
  const canonicalUrlHash = computeCanonicalNewsHash({
    originalUrl: resolvedSourceUncappedUrl,
  });
  const resolvedSourceUrl = normalizeHttpUrl(finalUrl, "", 600);

  // 4. Post-redirect canonical duplicate lookup (handles shortlinks / redirect tracking aliases).
  let existingCollected = null;
  if (canonicalUrlHash) {
    existingCollected = await CollectedNews.findOne({
      organization: organizationId,
      canonicalUrlHash,
    });
    const reusedPost = await formatExistingScrapedResponse({
      organizationId,
      collectedNews: existingCollected,
      actorId,
      membershipRole,
    });
    if (reusedPost) {
      return reusedPost;
    }
  }

  await ensureCanWrite(assertCanWrite, signal);

  // 5. Extract readable plain-text article content & metadata from untrusted HTML.
  const extracted = extractArticleFromHtml(rawText, {
    url: resolvedSourceUrl,
  });

  const safeImageUrl = sanitizeExternalImageUrl(extracted.featuredImage);
  const sourceDomain = buildSourceDomain(resolvedSourceUrl);
  const resolvedLang = resolveScraperLanguage({
    requestedLanguage: language,
    requestedLanguageCode: languageCode,
    extractedLanguageHint: extracted.languageHint,
    sourceLanguage: sourceDoc?.language || "",
  });

  await ensureCanWrite(assertCanWrite, signal);

  // 6. Generate source-grounded structured draft via configured AI provider.
  const aiStartedAt = Date.now();
  let aiResult;
  let historyRecord;

  try {
    aiResult = await extractStructuredDraftFromScrapedHtml({
      extracted,
      resolvedSourceUrl,
      sourceDomain,
      newspaperName: newspaperDoc?.name || "",
      categoryName: categoryDoc?.name || "",
      availableCategoryNames,
      language: resolvedLang.language,
      languageCode: resolvedLang.languageCode,
      articleLength,
      writingTone,
      targetAudience,
      additionalInstructions,
    });

    await ensureCanWrite(assertCanWrite, signal);
    historyRecord = await recordAiGeneration({
      organizationId,
      userId: actorId,
      newspaperId: newspaperDoc?._id || null,
      categoryId: categoryDoc?._id || null,
      operationType: "url_extraction",
      inputReference: {
        topic: extracted.headline || resolvedSourceUrl,
        sourceUrl: resolvedSourceUrl,
        language: resolvedLang.language,
        tone: writingTone,
        length: articleLength,
        snippet: (extracted.description || extracted.content || "").slice(0, 400),
      },
      outputReference: {
        headline: aiResult.data.headline,
        summary: aiResult.data.summary,
        payload: {
          suggestedCategory: aiResult.data.suggestedCategory,
          suggestedKeywords: aiResult.data.suggestedKeywords,
          sourceAttribution: aiResult.data.sourceAttribution,
          unverifiedClaims: aiResult.data.unverifiedClaims,
          missingInformation: aiResult.data.missingInformation,
        },
      },
      provider: aiResult.provider,
      model: aiResult.model,
      language: resolvedLang.language,
      usage: aiResult.usage,
      status: "completed",
      durationMs: Date.now() - aiStartedAt,
    });
  } catch (err) {
    try {
      await ensureCanWrite(assertCanWrite, signal);
      await recordAiGeneration({
        organizationId,
        userId: actorId,
        newspaperId: newspaperDoc?._id || null,
        categoryId: categoryDoc?._id || null,
        operationType: "url_extraction",
        inputReference: {
          topic: extracted.headline || resolvedSourceUrl,
          sourceUrl: resolvedSourceUrl,
          language: resolvedLang.language,
          tone: writingTone,
          length: articleLength,
        },
        provider: "",
        model: "",
        language: resolvedLang.language,
        status: "failed",
        errorMessage: err.message,
        durationMs: Date.now() - aiStartedAt,
      }).catch(() => undefined);
    } catch (guardErr) {
      // Lease loss/abort must win, and must not be followed by further writes.
      if (isLeaseControlError(guardErr)) throw guardErr;
    }

    throw err;
  }

  const aiData = aiResult.data;

  await ensureCanWrite(assertCanWrite, signal);

  // 7. Run lexical duplicate assessment against existing organization CollectedNews and Articles.
  const dupEval = await evaluateCollectedItemDuplicates({
    organizationId,
    headline: aiData.headline,
    excerpt: extracted.description || aiData.summary,
    content: extracted.content,
    canonicalUrlHash: existingCollected ? "" : canonicalUrlHash,
    excludeCollectedId: existingCollected?._id || null,
  });

  if (!existingCollected && dupEval.isExactDuplicate) {
    return resolveConcurrentDuplicateScrapedDraft({
      organizationId,
      canonicalUrlHash,
      actorId,
      membershipRole,
      historyId: historyRecord?.id || null,
      assertCanWrite,
      signal,
    });
  }

  const resolvedSection = String(
    categoryDoc?.name || aiData.suggestedCategory || sourceDoc?.category || "General"
  )
    .trim()
    .slice(0, 60) || "General";

  const normalizedExtractedHeadline = String(extracted.headline || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);
  const collectedHeadline =
    normalizedExtractedHeadline.length >= 3
      ? normalizedExtractedHeadline
      : aiData.headline.slice(0, 260);
  const collectedExcerpt = String(extracted.description || aiData.summary)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);
  const collectedContent = String(extracted.content || "").trim().slice(0, 20000);

  const collectedId = existingCollected?._id || new mongoose.Types.ObjectId();
  const draftArticleId = new mongoose.Types.ObjectId();

  const articlePayload = {
    _id: draftArticleId,
    organization: organizationId,
    author: actorId,
    title: aiData.headline.slice(0, 200),
    section: resolvedSection,
    newspaper: newspaperDoc?._id || null,
    category: categoryDoc?._id || null,
    language: resolvedLang.language.slice(0, 60),
    languageCode: resolvedLang.languageCode,
    summary: aiData.summary.slice(0, 600),
    content: aiData.content,
    // Security invariant: scraped content ALWAYS enters as Draft and never auto-submits or publishes.
    status: ARTICLE_STATUSES.DRAFT,
    workflowVersion: 0,
    revisionNumber: 1,
    submittedBy: null,
    submittedAt: null,
    submissionCount: 0,
    sourceInfo: {
      url: resolvedSourceUrl.slice(0, 500),
      attribution: aiData.sourceAttribution.slice(0, 240),
    },
    aiMetadata: {
      isAiGenerated: true,
      requiresHumanVerification: true,
      humanVerifiedBy: null,
      humanVerifiedAt: null,
      provider: aiResult.provider || "",
      model: aiResult.model || "",
      historyId: historyRecord?.id || null,
      writingTone,
      missingInformation: aiData.missingInformation,
      unverifiedClaims: aiData.unverifiedClaims,
    },
    seoMetadata: {
      seoTitle: aiData.seoTitle.slice(0, 120),
      metaDescription: aiData.seoDescription.slice(0, 320),
      focusKeyword: aiData.focusKeyword.slice(0, 100),
      secondaryKeywords: aiData.suggestedKeywords.slice(0, 10),
      suggestedSlug: aiData.suggestedSlug.slice(0, 160),
    },
    featuredImage: safeImageUrl
      ? {
          url: safeImageUrl,
          caption: (extracted.headline || "").slice(0, 300),
          altText: aiData.headline.slice(0, 240),
        }
      : {
          url: "",
          caption: "",
          altText: "",
        },
  };

  let persistedCollected = null;
  let persistedArticle = null;
  let createdNewCollected = false;

  await ensureCanWrite(assertCanWrite, signal);

  // 8. Atomically persist CollectedNews + Draft Article without creating duplicates on concurrent retries.
  if (existingCollected) {
    const claimFilter = {
      _id: existingCollected._id,
      organization: organizationId,
      verificationStatus: { $ne: COLLECTED_VERIFICATION_STATUSES.REJECTED },
      ...(existingCollected.linkedArticle
        ? { linkedArticle: existingCollected.linkedArticle }
        : { linkedArticle: null }),
    };
    const claimed = await CollectedNews.findOneAndUpdate(
      claimFilter,
      {
        $set: {
          linkedArticle: draftArticleId,
          importStatus: COLLECTED_IMPORT_STATUSES.DRAFT_CREATED,
          content: existingCollected.content || collectedContent,
          shortSummary: existingCollected.shortSummary || aiData.summary.slice(0, 600),
          aiMetadata: {
            status: "completed",
            provider: aiResult.provider || "",
            model: aiResult.model || "",
            suggestedByAi: true,
            note: "AI-extracted source-grounded draft",
          },
        },
      },
      { new: true }
    );

    if (!claimed) {
      return resolveConcurrentDuplicateScrapedDraft({
        organizationId,
        canonicalUrlHash,
        actorId,
        membershipRole,
        historyId: historyRecord?.id || null,
        assertCanWrite,
        signal,
      });
    }

    persistedCollected = claimed;
    try {
      await ensureCanWrite(assertCanWrite, signal);
      persistedArticle = await Article.create(articlePayload);
    } catch (err) {
      try {
        await ensureCanWrite(assertCanWrite, signal);
        await CollectedNews.updateOne(
          { _id: existingCollected._id, organization: organizationId },
          {
            $set: {
              linkedArticle: null,
              importStatus: COLLECTED_IMPORT_STATUSES.COLLECTED,
            },
          }
        ).catch(() => undefined);
      } catch (guardErr) {
        if (isLeaseControlError(guardErr)) throw guardErr;
      }
      throw err;
    }
  } else {
    const collectedPayload = {
      _id: collectedId,
      organization: organizationId,
      source: sourceDoc?._id || null,
      sourceNameSnapshot: sourceDoc?.name || sourceDomain || "External Source",
      sourceTypeSnapshot: sourceDoc?.sourceType || "manual_url",
      sourceReliabilitySnapshot: sourceDoc?.reliabilityRating || "pending",
      headline: collectedHeadline,
      excerpt: collectedExcerpt,
      content: collectedContent,
      originalUrl: resolvedSourceUrl.slice(0, 600),
      canonicalUrlHash,
      publishedAt: extracted.publishedAt || null,
      author: (extracted.author || "").slice(0, 160),
      imageUrl: safeImageUrl.slice(0, 600),
      language: resolvedLang.language,
      category: resolvedSection,
      suggestedCategory: aiData.suggestedCategory.slice(0, 60),
      suggestedKeywords: aiData.suggestedKeywords.slice(0, 10),
      shortSummary: aiData.summary.slice(0, 600),
      aiMetadata: {
        status: "completed",
        provider: aiResult.provider || "",
        model: aiResult.model || "",
        suggestedByAi: true,
        note: "AI-extracted source-grounded draft",
      },
      duplicateStatus: dupEval.duplicateStatus,
      duplicateGroupId: dupEval.duplicateGroupId,
      duplicateMatches: dupEval.duplicateMatches,
      verificationStatus: COLLECTED_VERIFICATION_STATUSES.PENDING,
      importMethod: COLLECTED_IMPORT_METHODS.URL,
      importStatus: COLLECTED_IMPORT_STATUSES.DRAFT_CREATED,
      linkedArticle: draftArticleId,
      createdBy: actorId,
    };

    try {
      const txResult = await runWithOptionalTransaction(async (session) => {
        const sessionOpts = session ? { session } : {};
        await ensureCanWrite(assertCanWrite, signal);
        const [createdCollected] = await CollectedNews.create(
          [collectedPayload],
          sessionOpts
        );

        let createdArticle;
        try {
          await ensureCanWrite(assertCanWrite, signal);
          [createdArticle] = await Article.create([articlePayload], sessionOpts);
        } catch (articleErr) {
          if (!session) {
            try {
              await ensureCanWrite(assertCanWrite, signal);
              await CollectedNews.deleteOne({ _id: createdCollected._id }).catch(
                () => undefined
              );
            } catch (guardErr) {
              if (isLeaseControlError(guardErr)) throw guardErr;
            }
          }
          throw articleErr;
        }

        return {
          collected: createdCollected,
          article: createdArticle,
        };
      });

      persistedCollected = txResult.collected;
      persistedArticle = txResult.article;
      createdNewCollected = true;
    } catch (err) {
      if (err?.code === 11000 && canonicalUrlHash) {
        return resolveConcurrentDuplicateScrapedDraft({
          organizationId,
          canonicalUrlHash,
          actorId,
          membershipRole,
          historyId: historyRecord?.id || null,
          assertCanWrite,
          signal,
        });
      }
      throw err;
    }
  }

  // 9. Link AiGenerationHistory, update source counters, and log append-only EditorialActivity safely.
  // Every persistence operation is independently lease/abort fenced.
  await ensureCanWrite(assertCanWrite, signal);
  await linkCompletedAiHistorySafely({
    historyId: historyRecord?.id || null,
    organizationId,
    articleId: persistedArticle._id,
  });

  await ensureCanWrite(assertCanWrite, signal);
  // RSS collection counters remain independent of runtime website scraping.
  if (sourceDoc && createdNewCollected && mode !== "scheduled") {
    await NewsSource.updateOne(
      { _id: sourceDoc._id, organization: organizationId },
      { $inc: { totalCollectedCount: 1 } }
    ).catch(() => undefined);
  }

  await ensureCanWrite(assertCanWrite, signal);
  await recordScraperEditorialActivitySafely({
    organization: organizationId,
    actor: actorId,
    article: persistedArticle._id,
    action: "scraper.url_extracted",
    toStatus: ARTICLE_STATUSES.DRAFT,
    revisionNumber: 1,
    summary: `${mode === "scheduled" ? "Auto-scraped" : "Scraped"} and created Draft article "${persistedArticle.title.slice(0, 75)}"`,
    metadata: {
      collectedNewsId: persistedCollected._id,
      articleId: persistedArticle._id,
      sourceUrl: resolvedSourceUrl,
      historyId: historyRecord?.id || null,
    },
  });

  const populatedArticle = await loadPopulatedDraftInOrganization(
    persistedArticle._id,
    organizationId
  );

  return {
    statusCode: 201,
    reusedExistingDraft: false,
    duplicateUrl: false,
    article: formatWorkflowArticleDetail(populatedArticle || persistedArticle),
    collectedNews: persistedCollected,
    extraction: {
      sourceUrl: resolvedSourceUrl,
      canonicalUrl: extracted.canonicalUrl || resolvedSourceUrl,
      extractedHeadline: extracted.headline || "",
      author: extracted.author || "",
      publishedAt: extracted.publishedAt || null,
      wordCount: extracted.wordCount || 0,
      languageHint: extracted.languageHint || "",
      featuredImage: safeImageUrl,
    },
    ai: {
      historyId: historyRecord?.id || null,
      provider: aiResult.provider || "",
      model: aiResult.model || "",
      usage: aiResult.usage || null,
      sourceAttribution: aiData.sourceAttribution,
      suppliedFacts: aiData.suppliedFacts,
      missingInformation: aiData.missingInformation,
      unverifiedClaims: aiData.unverifiedClaims,
      requiresHumanVerification: true,
    },
    duplicateAdvisory: {
      duplicateStatus: persistedCollected.duplicateStatus,
      duplicateGroupId: persistedCollected.duplicateGroupId || "",
      matches: persistedCollected.duplicateMatches || [],
    },
  };
};
