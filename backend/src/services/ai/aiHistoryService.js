import AiGenerationHistory from "../../models/AiGenerationHistory.js";
import Article, { ARTICLE_STATUSES } from "../../models/Article.js";
import Newspaper from "../../models/Newspaper.js";
import NewspaperCategory from "../../models/NewspaperCategory.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import ApiError from "../../utils/ApiError.js";
import { USER_ROLES } from "../../models/User.js";
import { PERMISSIONS, roleHasPermission } from "../../config/permissions.js";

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

const formatSavedAiArticle = (article) => ({
  id: article._id.toString(),
  organization: article.organization.toString(),
  title: article.title,
  section: article.section,
  language: article.language,
  summary: article.summary,
  content: article.content,
  status: article.status,
  newspaper: article.newspaper ? article.newspaper.toString() : null,
  category: article.category ? article.category.toString() : null,
  sourceInfo: article.sourceInfo || {},
  aiMetadata: article.aiMetadata || {},
  seoMetadata: article.seoMetadata || {},
  featuredImage: article.featuredImage || {},
  translations: article.translations || [],
  createdAt: article.createdAt,
  updatedAt: article.updatedAt,
});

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

  const translations = Array.isArray(payload.translations)
    ? payload.translations.map((t) => ({
        language: t.language,
        title: t.title,
        summary: t.summary || "",
        content: t.content || "",
        seoTitle: t.seoTitle || "",
        seoDescription: t.seoDescription || "",
        status: "draft",
        provider: t.provider || payload.aiMetadata?.provider || "",
        model: t.model || payload.aiMetadata?.model || "",
        translatedBy: user._id,
        updatedAt: new Date(),
      }))
    : [];

  const article = await Article.create({
    organization: organization._id,
    author: user._id,
    title: payload.title.trim(),
    section: resolvedSection,
    newspaper: resolvedNewspaperId,
    category: resolvedCategoryId,
    language: (payload.language || "English").trim(),
    summary: (payload.summary || "").trim(),
    content: payload.content || "",
    status: targetStatus,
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
      url: payload.featuredImage?.url || "",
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
  const article = await Article.findOne({
    _id: articleId,
    organization: organizationId,
  });

  if (!article) {
    throw new ApiError(404, "Article not found in this organization.");
  }

  const isPrivilegedEditor = [USER_ROLES.ADMIN, USER_ROLES.EDITOR].includes(
    membershipRole
  );
  if (!isPrivilegedEditor && !article.author.equals(user._id)) {
    throw new ApiError(
      403,
      "You can only edit your own AI-assisted draft articles."
    );
  }

  if (
    !isPrivilegedEditor &&
    ![ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.REJECTED].includes(article.status)
  ) {
    throw new ApiError(
      403,
      "Articles already under review or approved can only be edited by Editors or Admins."
    );
  }

  if (updates.status !== undefined) {
    if (![ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.SUBMITTED].includes(updates.status)) {
      throw new ApiError(
        403,
        "Cannot approve or publish directly from AI editor; submit for editorial review first."
      );
    }
    article.status = updates.status;
  }

  if (updates.title !== undefined) article.title = updates.title.trim();
  if (updates.summary !== undefined) article.summary = updates.summary.trim();
  if (updates.content !== undefined) article.content = updates.content;
  if (updates.language !== undefined) article.language = updates.language.trim();
  if (updates.section !== undefined) article.section = updates.section.trim();

  if (updates.newspaperId !== undefined) {
    if (!updates.newspaperId) {
      article.newspaper = null;
    } else {
      const np = await Newspaper.findOne({
        _id: updates.newspaperId,
        organization: organizationId,
      });
      if (!np) {
        throw new ApiError(404, "Selected newspaper not found in this organization.");
      }
      article.newspaper = np._id;
    }
  }

  if (updates.categoryId !== undefined) {
    if (!updates.categoryId) {
      article.category = null;
    } else {
      const cat = await NewspaperCategory.findOne({
        _id: updates.categoryId,
        organization: organizationId,
      });
      if (!cat) {
        throw new ApiError(404, "Selected category not found in this organization.");
      }
      if (
        article.newspaper &&
        cat.newspaper.toString() !== article.newspaper.toString()
      ) {
        throw new ApiError(
          400,
          "Selected category does not belong to the chosen newspaper."
        );
      }
      article.newspaper = article.newspaper || cat.newspaper;
      article.category = cat._id;
      article.section = cat.name;
    }
  }

  if (updates.seoMetadata) {
    article.seoMetadata = {
      ...article.seoMetadata,
      ...updates.seoMetadata,
    };
  }
  if (updates.sourceInfo) {
    article.sourceInfo = {
      ...article.sourceInfo,
      ...updates.sourceInfo,
    };
  }
  if (updates.featuredImage) {
    article.featuredImage = {
      ...article.featuredImage,
      ...updates.featuredImage,
    };
  }

  if (updates.translation) {
    const tr = updates.translation;
    const existingIdx = (article.translations || []).findIndex(
      (item) => item.language.toLowerCase() === tr.language.toLowerCase()
    );
    const nextEntry = {
      language: tr.language,
      title: tr.title,
      summary: tr.summary || "",
      content: tr.content || "",
      seoTitle: tr.seoTitle || "",
      seoDescription: tr.seoDescription || "",
      status: tr.status || "draft",
      provider: tr.provider || "",
      model: tr.model || "",
      translatedBy: user._id,
      updatedAt: new Date(),
    };
    if (existingIdx !== -1) {
      article.translations[existingIdx] = nextEntry;
    } else {
      article.translations.push(nextEntry);
    }
  }

  await article.save();

  await EditorialActivity.create({
    organization: organizationId,
    actor: user._id,
    article: article._id,
    action: "ai_article_updated",
    summary: `Updated AI-assisted article "${article.title}"`,
  });

  return formatSavedAiArticle(article);
};
