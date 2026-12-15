import AiGenerationHistory from "../../models/AiGenerationHistory.js";
import Article, { ARTICLE_STATUSES } from "../../models/Article.js";
import Newspaper from "../../models/Newspaper.js";
import NewspaperCategory from "../../models/NewspaperCategory.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import ApiError from "../../utils/ApiError.js";
import { USER_ROLES } from "../../models/User.js";
import { PERMISSIONS, roleHasPermission } from "../../config/permissions.js";
import {
  normalizeLanguageCode,
  resolveArticleLanguageFields,
} from "../../utils/languageUtils.js";
import {
  postAiArticleUpdateSync,
  syncAiArticleEditWorkflowCheck,
} from "../articleWorkflowService.js";
import {
  signMediaUrlIfManaged,
  stripMediaFileSignature,
} from "../../utils/mediaAccessUrl.js";

const ALLOWED_TRANSLATION_STATUSES = new Set(["draft", "reviewed", "approved"]);

const translationKeyFor = (language = "", languageCode = "") => {
  const code = normalizeLanguageCode(languageCode || language);
  return code || String(language || "").trim().toLowerCase();
};

const normalizeTranslationEntry = (
  raw = {},
  { userId, fallbackProvider = "", fallbackModel = "", existingEntry = null }
) => {
  const rawLang = String(raw?.language || existingEntry?.language || "").trim();
  const rawTitle = String(raw?.title || "").trim();
  if (!rawLang || !rawTitle) {
    throw new ApiError(
      400,
      "Each translation entry requires a valid language and title."
    );
  }

  const resolvedLang = resolveArticleLanguageFields({
    language: rawLang,
    languageCode: raw?.languageCode ?? existingEntry?.languageCode,
    fallbackLanguage: rawLang,
  });

  const nextTitle = rawTitle.slice(0, 240);
  const nextSummary = String(raw?.summary || "").trim().slice(0, 800);
  const nextContent = String(raw?.content || "");
  const nextSeoTitle = String(raw?.seoTitle || "").trim().slice(0, 120);
  const nextSeoDescription = String(raw?.seoDescription || "").trim().slice(0, 320);
  const nextStatus = ALLOWED_TRANSLATION_STATUSES.has(raw?.status)
    ? raw.status
    : existingEntry?.status && ALLOWED_TRANSLATION_STATUSES.has(existingEntry.status)
      ? existingEntry.status
      : "draft";

  const unchanged =
    existingEntry &&
    existingEntry.title === nextTitle &&
    String(existingEntry.summary || "") === nextSummary &&
    String(existingEntry.content || "") === nextContent &&
    String(existingEntry.seoTitle || "") === nextSeoTitle &&
    String(existingEntry.seoDescription || "") === nextSeoDescription &&
    existingEntry.status === nextStatus;

  return {
    language: resolvedLang.language,
    languageCode: resolvedLang.languageCode,
    title: nextTitle,
    summary: nextSummary,
    content: nextContent,
    seoTitle: nextSeoTitle,
    seoDescription: nextSeoDescription,
    status: nextStatus,
    provider: String(
      raw?.provider || existingEntry?.provider || fallbackProvider || ""
    ).trim(),
    model: String(
      raw?.model || existingEntry?.model || fallbackModel || ""
    ).trim(),
    translatedBy: unchanged
      ? existingEntry.translatedBy || userId
      : userId,
    updatedAt: unchanged && existingEntry.updatedAt ? existingEntry.updatedAt : new Date(),
  };
};

const mergeAndNormalizeTranslations = ({
  existingTranslations = [],
  incomingTranslations = undefined,
  incomingTranslation = undefined,
  userId,
  fallbackProvider = "",
  fallbackModel = "",
}) => {
  const merged = new Map();

  for (const rawExisting of existingTranslations || []) {
    const plain = rawExisting?.toObject ? rawExisting.toObject() : { ...rawExisting };
    if (!plain?.language || !plain?.title) continue;
    const key = translationKeyFor(plain.language, plain.languageCode);
    merged.set(key, {
      ...plain,
      languageCode:
        plain.languageCode || normalizeLanguageCode(plain.language) || "",
      translatedBy: plain.translatedBy || userId,
      updatedAt: plain.updatedAt || new Date(),
    });
  }

  if (Array.isArray(incomingTranslations)) {
    for (const item of incomingTranslations) {
      const key = translationKeyFor(item?.language, item?.languageCode);
      const existingEntry = key ? merged.get(key) || null : null;
      const normalized = normalizeTranslationEntry(item, {
        userId,
        fallbackProvider,
        fallbackModel,
        existingEntry,
      });
      merged.set(
        translationKeyFor(normalized.language, normalized.languageCode),
        normalized
      );
    }
  }

  if (incomingTranslation && typeof incomingTranslation === "object") {
    const key = translationKeyFor(
      incomingTranslation.language,
      incomingTranslation.languageCode
    );
    const existingEntry = key ? merged.get(key) || null : null;
    const normalized = normalizeTranslationEntry(incomingTranslation, {
      userId,
      fallbackProvider,
      fallbackModel,
      existingEntry,
    });
    merged.set(
      translationKeyFor(normalized.language, normalized.languageCode),
      normalized
    );
  }

  return Array.from(merged.values());
};


export const recordAiGeneration = async ({
  organizationId,
  userId,
  newspaperId = null,
  categoryId = null,
  articleId = null,
  operationType,
  inputReference = {},
  outputReference = {},
  provider = "",
  model = "",
  language = "English",
  targetLanguage = "",
  usage = {},
  status = "completed",
  errorMessage = "",
  durationMs = 0,
}) => {
  const doc = await AiGenerationHistory.create({
    organization: organizationId,
    user: userId,
    newspaper: newspaperId || null,
    category: categoryId || null,
    article: articleId || null,
    operationType,
    inputReference: {
      topic: String(inputReference.topic || "").slice(0, 240),
      sourceUrl: String(inputReference.sourceUrl || "").slice(0, 500),
      language: String(inputReference.language || language).slice(0, 60),
      targetLanguage: String(inputReference.targetLanguage || targetLanguage).slice(0, 60),
      tone: String(inputReference.tone || "").slice(0, 60),
      length: String(inputReference.length || "").slice(0, 60),
      snippet: String(inputReference.snippet || "").slice(0, 400),
    },
    outputReference: {
      headline: String(outputReference.headline || "").slice(0, 240),
      summary: String(outputReference.summary || "").slice(0, 600),
      payload: outputReference.payload || {},
    },
    provider,
    model,
    language,
    targetLanguage,
    usage: {
      promptTokens: usage?.promptTokens || 0,
      completionTokens: usage?.completionTokens || 0,
      totalTokens: usage?.totalTokens || 0,
      estimated: Boolean(usage?.estimated),
    },
    status,
    errorMessage: String(errorMessage || "").slice(0, 300),
    durationMs,
  });

  return doc.toSafeObject();
};

export const listAiHistory = async ({
  organizationId,
  userId,
  membershipRole,
  scope = "mine",
  operationType = "",
  page = 1,
  limit = 15,
}) => {
  const canViewOrgUsage = roleHasPermission(
    membershipRole,
    PERMISSIONS.AI_USAGE_VIEW
  );

  if (scope === "organization" && !canViewOrgUsage) {
    throw new ApiError(
      403,
      "Only organization Admins can view organization-wide AI usage history."
    );
  }

  const query = {
    organization: organizationId,
    ...(scope === "organization" ? {} : { user: userId }),
  };

  if (operationType && operationType.trim()) {
    query.operationType = operationType.trim();
  }

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 15, 1), 50);
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);

  const total = await AiGenerationHistory.countDocuments(query);
  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);
  const currentPage = Math.min(safePage, totalPages);

  const items = await AiGenerationHistory.find(query)
    .populate("user", "fullName email")
    .populate("newspaper", "name")
    .populate("category", "name")
    .populate("article", "title status")
    .sort({ createdAt: -1 })
    .skip((currentPage - 1) * safeLimit)
    .limit(safeLimit);

  return {
    history: items.map((doc) => doc.toSafeObject()),
    pagination: {
      total,
      page: currentPage,
      limit: safeLimit,
      totalPages,
    },
  };
};

export const getAiHistoryById = async ({
  organizationId,
  userId,
  membershipRole,
  historyId,
}) => {
  const item = await AiGenerationHistory.findById(historyId)
    .populate("user", "fullName email")
    .populate("newspaper", "name")
    .populate("category", "name")
    .populate("article", "title status");

  if (!item) {
    throw new ApiError(404, "AI generation history record not found.");
  }

  if (item.organization.toString() !== organizationId.toString()) {
    throw new ApiError(
      403,
      "Access denied. This history record belongs to a different organization."
    );
  }

  const isOwner =
    item.user?._id?.toString() === userId.toString() ||
    item.user?.toString() === userId.toString();

  if (!isOwner && !roleHasPermission(membershipRole, PERMISSIONS.AI_USAGE_VIEW)) {
    throw new ApiError(
      403,
      "Access denied. You can only inspect your own AI generation history."
    );
  }

  return item.toSafeObject();
};

export const getOrganizationAiUsageSummary = async ({ organizationId }) => {
  const [byOperation, byStatus, totals] = await Promise.all([
    AiGenerationHistory.aggregate([
      { $match: { organization: organizationId } },
      {
        $group: {
          _id: "$operationType",
          count: { $sum: 1 },
          totalTokens: { $sum: "$usage.totalTokens" },
          avgDurationMs: { $avg: "$durationMs" },
        },
      },
      { $sort: { count: -1 } },
    ]),
    AiGenerationHistory.aggregate([
      { $match: { organization: organizationId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    AiGenerationHistory.aggregate([
      { $match: { organization: organizationId } },
      {
        $group: {
          _id: null,
          totalOperations: { $sum: 1 },
          totalTokens: { $sum: "$usage.totalTokens" },
          promptTokens: { $sum: "$usage.promptTokens" },
          completionTokens: { $sum: "$usage.completionTokens" },
        },
      },
    ]),
  ]);

  const statusMap = byStatus.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const aggregateTotals = totals[0] || {
    totalOperations: 0,
    totalTokens: 0,
    promptTokens: 0,
    completionTokens: 0,
  };

  return {
    totalOperations: aggregateTotals.totalOperations,
    completedCount: statusMap.completed || 0,
    failedCount: statusMap.failed || 0,
    totalTokens: aggregateTotals.totalTokens,
    promptTokens: aggregateTotals.promptTokens,
    completionTokens: aggregateTotals.completionTokens,
    byOperation: byOperation.map((row) => ({
      operationType: row._id,
      count: row.count,
      totalTokens: row.totalTokens,
      avgDurationMs: Math.round(row.avgDurationMs || 0),
    })),
  };
};

const formatSavedAiArticle = (article) => {
  const organizationId = article.organization?._id
    ? article.organization._id.toString()
    : article.organization?.toString() || "";
  const rawFeaturedImage = article.featuredImage || {};
  const plainFeaturedImage =
    typeof rawFeaturedImage.toObject === "function"
      ? rawFeaturedImage.toObject()
      : { ...rawFeaturedImage };

  return {
    id: article._id.toString(),
    organization: organizationId,
    title: article.title,
    section: article.section,
    language: article.language,
    languageCode:
      article.languageCode || normalizeLanguageCode(article.language) || "",
    summary: article.summary,
    content: article.content,
    status: article.status,
    workflowVersion: article.workflowVersion ?? 0,
    revisionNumber: article.revisionNumber ?? 1,
    newspaper: article.newspaper ? article.newspaper.toString() : null,
    category: article.category ? article.category.toString() : null,
    sourceInfo: article.sourceInfo || {},
    aiMetadata: article.aiMetadata || {},
    seoMetadata: article.seoMetadata || {},
    featuredImage:
      plainFeaturedImage.url !== undefined
        ? {
            ...plainFeaturedImage,
            url: signMediaUrlIfManaged(plainFeaturedImage.url || "", organizationId),
          }
        : plainFeaturedImage,
    translations: Array.isArray(article.translations)
      ? article.translations.map((entry) => {
          const plain = entry?.toObject ? entry.toObject() : { ...entry };
          return {
            ...plain,
            languageCode:
              plain.languageCode || normalizeLanguageCode(plain.language) || "",
          };
        })
      : [],
    createdAt: article.createdAt,
    updatedAt: article.updatedAt,
  };
};

export const saveAiArticleToOrganization = async ({
  organization,
  user,
  payload,
}) => {
  const targetStatus = payload.status || ARTICLE_STATUSES.DRAFT;
  if (![ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED].includes(targetStatus)) {
    throw new ApiError(
      400,
      "AI-generated articles cannot bypass editorial review; save as Draft or Submitted only."
    );
  }

  let resolvedNewspaperId = null;
  let resolvedCategoryId = null;
  let resolvedSection = payload.section?.trim() || "General";

  if (payload.newspaperId) {
    const np = await Newspaper.findOne({
      _id: payload.newspaperId,
      organization: organization._id,
    });
    if (!np) {
      throw new ApiError(404, "Selected newspaper not found in this organization.");
    }
    resolvedNewspaperId = np._id;
  }

  if (payload.categoryId) {
    const cat = await NewspaperCategory.findOne({
      _id: payload.categoryId,
      organization: organization._id,
    });
    if (!cat) {
      throw new ApiError(404, "Selected category not found in this organization.");
    }
    if (
      resolvedNewspaperId &&
      cat.newspaper.toString() !== resolvedNewspaperId.toString()
    ) {
      throw new ApiError(
        400,
        "Selected category does not belong to the selected newspaper."
      );
    }
    resolvedNewspaperId = resolvedNewspaperId || cat.newspaper;
    resolvedCategoryId = cat._id;
    resolvedSection = cat.name;
  }

  const resolvedLanguage = resolveArticleLanguageFields({
    language: payload.language,
    languageCode: payload.languageCode,
    fallbackLanguage: "English",
  });

  const translations = Array.isArray(payload.translations)
    ? mergeAndNormalizeTranslations({
        existingTranslations: [],
        incomingTranslations: payload.translations,
        userId: user._id,
        fallbackProvider: payload.aiMetadata?.provider || "",
        fallbackModel: payload.aiMetadata?.model || "",
      })
    : [];

  const now = new Date();
  const isSubmitting = targetStatus === ARTICLE_STATUSES.SUBMITTED;
  const article = await Article.create({
    organization: organization._id,
    author: user._id,
    title: payload.title.trim(),
    section: resolvedSection,
    newspaper: resolvedNewspaperId,
    category: resolvedCategoryId,
    language: resolvedLanguage.language,
    languageCode: resolvedLanguage.languageCode,
    summary: (payload.summary || "").trim(),
    content: payload.content || "",
    status: targetStatus,
    workflowVersion: 0,
    revisionNumber: 1,
    submittedBy: isSubmitting ? user._id : null,
    submittedAt: isSubmitting ? now : null,
    submissionCount: isSubmitting ? 1 : 0,
    sourceInfo: {
      url: payload.sourceInfo?.url || "",
      attribution: payload.sourceInfo?.attribution || "",
    },
    aiMetadata: {
      isAiGenerated: true,
      requiresHumanVerification: true,
      provider: payload.aiMetadata?.provider || "",
      model: payload.aiMetadata?.model || "",
      historyId: payload.aiMetadata?.historyId || null,
      writingTone: payload.aiMetadata?.writingTone || "",
      missingInformation: Array.isArray(payload.aiMetadata?.missingInformation)
        ? payload.aiMetadata.missingInformation
        : [],
      unverifiedClaims: Array.isArray(payload.aiMetadata?.unverifiedClaims)
        ? payload.aiMetadata.unverifiedClaims
        : [],
    },
    seoMetadata: {
      seoTitle: payload.seoMetadata?.seoTitle || "",
      metaDescription: payload.seoMetadata?.metaDescription || "",
      focusKeyword: payload.seoMetadata?.focusKeyword || "",
      secondaryKeywords: Array.isArray(payload.seoMetadata?.secondaryKeywords)
        ? payload.seoMetadata.secondaryKeywords
        : [],
      suggestedSlug: payload.seoMetadata?.suggestedSlug || "",
    },
    featuredImage: {
      url: stripMediaFileSignature(payload.featuredImage?.url || ""),
      caption: payload.featuredImage?.caption || "",
      altText: payload.featuredImage?.altText || "",
    },
    translations,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: user._id,
    article: article._id,
    action:
      targetStatus === ARTICLE_STATUSES.SUBMITTED
        ? "ai_article_submitted"
        : "ai_article_saved_draft",
    summary:
      targetStatus === ARTICLE_STATUSES.SUBMITTED
        ? `Submitted AI-assisted article "${article.title}" for human editorial review`
        : `Saved AI-assisted draft "${article.title}" (requires verification)`,
  });

  return formatSavedAiArticle(article);
};

export const getAiArticleById = async ({
  organizationId,
  articleId,
  membershipRole,
  user,
}) => {
  const article = await Article.findById(articleId);

  if (!article) {
    throw new ApiError(404, "Article not found.");
  }

  if (article.organization.toString() !== organizationId.toString()) {
    throw new ApiError(
      403,
      "Access denied. This article belongs to a different organization."
    );
  }

  const isPrivileged = [USER_ROLES.ADMIN, USER_ROLES.EDITOR].includes(
    membershipRole
  );
  if (!isPrivileged && !article.author.equals(user._id)) {
    throw new ApiError(
      403,
      "Access denied. Journalists can only load their own articles into AI Newsroom."
    );
  }

  return formatSavedAiArticle(article);
};

export const updateAiArticleInOrganization = async ({
  organizationId,
  membershipRole,
  user,
  articleId,
  updates,
}) => {
  const { existing, targetVersion } = await syncAiArticleEditWorkflowCheck({
    organizationId,
    membershipRole,
    user,
    articleId,
    updates,
  });

  const setFields = {};
  const incFields = { workflowVersion: 1 };
  let resolvedNewspaperId = existing.newspaper;

  if (updates.title !== undefined) setFields.title = updates.title.trim();
  if (updates.summary !== undefined) setFields.summary = updates.summary.trim();
  if (updates.content !== undefined) setFields.content = updates.content;
  const hasLanguageUpdate = updates.language !== undefined;
  const hasLanguageCodeUpdate = updates.languageCode !== undefined;

  if (hasLanguageCodeUpdate) {
    const explicitCode = String(updates.languageCode || "").trim();
    if (explicitCode) {
      const resolvedLanguage = resolveArticleLanguageFields({
        language: hasLanguageUpdate ? updates.language : existing.language,
        languageCode: explicitCode,
        fallbackLanguage: existing.language || "English",
      });
      setFields.language = resolvedLanguage.language;
      setFields.languageCode = resolvedLanguage.languageCode;
    } else if (hasLanguageUpdate) {
      const resolvedLanguage = resolveArticleLanguageFields({
        language: updates.language,
        fallbackLanguage: existing.language || "English",
      });
      setFields.language = resolvedLanguage.language;
      setFields.languageCode = resolvedLanguage.languageCode;
    }
  } else if (hasLanguageUpdate) {
    const nextLanguage = updates.language.trim() || existing.language;
    const resolvedLanguage = resolveArticleLanguageFields({
      language: nextLanguage,
      fallbackLanguage: existing.language || "English",
    });
    setFields.language = resolvedLanguage.language;
    setFields.languageCode = resolvedLanguage.languageCode;
  }
  if (updates.section !== undefined) setFields.section = updates.section.trim();

  if (updates.newspaperId !== undefined) {
    if (!updates.newspaperId) {
      resolvedNewspaperId = null;
      setFields.newspaper = null;
    } else {
      const np = await Newspaper.findOne({
        _id: updates.newspaperId,
        organization: organizationId,
      });
      if (!np) {
        throw new ApiError(
          404,
          "Selected newspaper not found in this organization."
        );
      }
      resolvedNewspaperId = np._id;
      setFields.newspaper = np._id;
    }
  }

  if (updates.categoryId !== undefined) {
    if (!updates.categoryId) {
      setFields.category = null;
    } else {
      const cat = await NewspaperCategory.findOne({
        _id: updates.categoryId,
        organization: organizationId,
      });
      if (!cat) {
        throw new ApiError(
          404,
          "Selected category not found in this organization."
        );
      }
      if (
        resolvedNewspaperId &&
        cat.newspaper.toString() !== resolvedNewspaperId.toString()
      ) {
        throw new ApiError(
          400,
          "Selected category does not belong to the chosen newspaper."
        );
      }
      setFields.newspaper = resolvedNewspaperId || cat.newspaper;
      setFields.category = cat._id;
      setFields.section = cat.name;
    }
  }

  if (updates.seoMetadata) {
    setFields.seoMetadata = {
      ...(existing.seoMetadata?.toObject?.() || existing.seoMetadata || {}),
      ...updates.seoMetadata,
    };
  }
  if (updates.sourceInfo) {
    setFields.sourceInfo = {
      ...(existing.sourceInfo?.toObject?.() || existing.sourceInfo || {}),
      ...updates.sourceInfo,
    };
  }
  if (updates.featuredImage) {
    const nextFeaturedImage = {
      ...(existing.featuredImage?.toObject?.() || existing.featuredImage || {}),
      ...updates.featuredImage,
    };
    nextFeaturedImage.url = stripMediaFileSignature(nextFeaturedImage.url || "");
    setFields.featuredImage = nextFeaturedImage;
  }

  if (updates.translation !== undefined || updates.translations !== undefined) {
    setFields.translations = mergeAndNormalizeTranslations({
      existingTranslations: existing.translations,
      incomingTranslations: updates.translations,
      incomingTranslation: updates.translation,
      userId: user._id,
      fallbackProvider:
        updates.aiMetadata?.provider || existing.aiMetadata?.provider || "",
      fallbackModel:
        updates.aiMetadata?.model || existing.aiMetadata?.model || "",
    });
  }

  const updated = await Article.findOneAndUpdate(
    {
      _id: existing._id,
      organization: organizationId,
      status: existing.status,
      workflowVersion: targetVersion,
    },
    {
      $set: setFields,
      $inc: incFields,
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(
      409,
      "Article was updated concurrently. Refresh and try again."
    );
  }

  await postAiArticleUpdateSync({
    beforeArticle: existing,
    afterArticle: updated,
    organizationId,
    actorId: user._id,
  });

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    article: updated._id,
    action: "ai_article_updated",
    fromStatus: existing.status,
    toStatus: updated.status,
    revisionNumber: updated.revisionNumber,
    summary: `Updated AI-assisted article "${updated.title}"`,
  });

  return formatSavedAiArticle(updated);
};
