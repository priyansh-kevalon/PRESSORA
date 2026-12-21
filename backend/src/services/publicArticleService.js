import mongoose from "mongoose";
import Article, { ARTICLE_STATUSES } from "../models/Article.js";
import Newspaper, { NEWSPAPER_STATUSES } from "../models/Newspaper.js";
import NewspaperCategory from "../models/NewspaperCategory.js";
import Organization, { ORGANIZATION_STATUSES } from "../models/Organization.js";
import { signMediaUrlIfManaged } from "../utils/mediaAccessUrl.js";

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const addAndClause = (query, clause) => {
  query.$and ||= [];
  query.$and.push(clause);
};

const getActiveOrganizations = async () => {
  const organizations = await Organization.find({
    status: ORGANIZATION_STATUSES.ACTIVE,
  }).select("_id name slug").lean();
  return {
    ids: organizations.map((organization) => organization._id),
    byId: new Map(organizations.map((organization) => [
      organization._id.toString(),
      organization,
    ])),
  };
};

const serializePublicArticle = (article, organizationsById) => {
  const organizationId = String(article.organization?._id || article.organization);
  const organization = organizationsById.get(organizationId);
  if (!organization) return null;
  const featuredImage = article.featuredImage || {};
  return {
    id: article._id.toString(),
    title: article.title,
    summary: article.summary || "",
    content: article.content || "",
    section: article.section || "General",
    language: article.language || "English",
    languageCode: article.languageCode || "",
    publishedAt: article.publishedAt,
    featuredImage: {
      url: signMediaUrlIfManaged(featuredImage.url || "", organizationId),
      caption: featuredImage.caption || "",
      altText: featuredImage.altText || "",
    },
    organization: { name: organization.name, slug: organization.slug },
    publication: article.newspaper
      ? {
          name: article.newspaper.name || "",
          region: article.newspaper.distribution?.state || "",
          district: article.newspaper.distribution?.district || "",
        }
      : null,
    category: article.category?.name || article.section || "General",
  };
};

export const listPublicArticles = async ({
  search = "",
  category = "",
  language = "",
  region = "",
  page = 1,
  limit = 20,
  articleIds = null,
}) => {
  const { ids: organizationIds, byId: organizationsById } = await getActiveOrganizations();
  if (!organizationIds.length) {
    return { articles: [], pagination: { page: 1, limit: 20, total: 0, pages: 1 } };
  }
  const query = {
    organization: { $in: organizationIds },
    status: ARTICLE_STATUSES.PUBLISHED,
    publishedAt: { $ne: null },
  };
  const activeNewspapers = await Newspaper.find({
    organization: { $in: organizationIds },
    status: NEWSPAPER_STATUSES.ACTIVE,
  }).select("_id").lean();
  addAndClause(query, {
    $or: [
      { newspaper: null },
      { newspaper: { $in: activeNewspapers.map((newspaper) => newspaper._id) } },
    ],
  });
  if (Array.isArray(articleIds)) {
    const validIds = articleIds
      .filter((id) => mongoose.Types.ObjectId.isValid(String(id)))
      .map((id) => new mongoose.Types.ObjectId(String(id)));
    if (!validIds.length) {
      return { articles: [], pagination: { page: 1, limit: 20, total: 0, pages: 1 } };
    }
    query._id = { $in: validIds };
  }
  const safeSearch = String(search || "").trim().slice(0, 100);
  if (safeSearch) {
    const pattern = new RegExp(escapeRegex(safeSearch), "i");
    addAndClause(query, {
      $or: [{ title: pattern }, { summary: pattern }, { section: pattern }],
    });
  }
  const safeCategory = String(category || "").trim().slice(0, 60);
  if (safeCategory) {
    const pattern = new RegExp(`^${escapeRegex(safeCategory)}$`, "i");
    const categories = await NewspaperCategory.find({
      organization: { $in: organizationIds },
      $or: [{ name: pattern }, { slug: pattern }],
    }).select("_id").lean();
    addAndClause(query, {
      $or: [{ section: pattern }, { category: { $in: categories.map((item) => item._id) } }],
    });
  }
  const safeLanguage = String(language || "").trim().slice(0, 60);
  if (safeLanguage) {
    const pattern = new RegExp(`^${escapeRegex(safeLanguage)}$`, "i");
    addAndClause(query, {
      $or: [{ language: pattern }, { languageCode: pattern }],
    });
  }
  const safeRegion = String(region || "").trim().slice(0, 120);
  if (safeRegion) {
    const pattern = new RegExp(escapeRegex(safeRegion), "i");
    const newspapers = await Newspaper.find({
      organization: { $in: organizationIds },
      status: NEWSPAPER_STATUSES.ACTIVE,
      $or: [
        { "distribution.state": pattern },
        { "distribution.stateCode": pattern },
        { "distribution.district": pattern },
        { "distribution.city": pattern },
      ],
    }).select("_id").lean();
    const newspaperIds = newspapers.map((newspaper) => newspaper._id);
    if (!newspaperIds.length) {
      return { articles: [], pagination: { page: 1, limit: 20, total: 0, pages: 1 } };
    }
    query.newspaper = { $in: newspaperIds };
  }
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 20, 1),
    Array.isArray(articleIds) ? 500 : 50
  );
  const [documents, total] = await Promise.all([
    Article.find(query)
      .select("title summary content section language languageCode publishedAt featuredImage organization newspaper category")
      .populate({
        path: "newspaper",
        select: "name distribution",
        match: {
          organization: { $in: organizationIds },
          status: NEWSPAPER_STATUSES.ACTIVE,
        },
      })
      .populate({
        path: "category",
        select: "name",
        match: { organization: { $in: organizationIds } },
      })
      .sort({ publishedAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Article.countDocuments(query),
  ]);
  const articles = documents
    .map((article) => serializePublicArticle(article, organizationsById))
    .filter(Boolean);
  return {
    articles,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

export const getPublicArticleById = async (articleId) => {
  const result = await listPublicArticles({ articleIds: [articleId], limit: 1 });
  return result.articles[0] || null;
};
