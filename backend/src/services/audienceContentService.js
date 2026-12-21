import ApiError from "../utils/ApiError.js";
import {
  getPublicArticleById,
  listPublicArticles,
} from "./publicArticleService.js";

const resolvePublicArticles = async (ids) => {
  const { articles } = await listPublicArticles({
    articleIds: ids,
    limit: Math.min(Math.max(ids.length, 1), 500),
  });
  return articles;
};

export const getAudienceBookmarks = async (account) => {
  const articles = await resolvePublicArticles(account.bookmarks.map(String));
  const byId = new Map(articles.map((article) => [article.id, article]));
  return account.bookmarks.map((id) => byId.get(String(id))).filter(Boolean);
};

export const getAudienceReadingHistory = async (account) => {
  const entries = account.readingHistory || [];
  const articles = await resolvePublicArticles(entries.map((entry) => String(entry.article)));
  const byId = new Map(articles.map((article) => [article.id, article]));
  return entries
    .map((entry) => {
      const article = byId.get(String(entry.article));
      return article ? { article, readAt: entry.readAt } : null;
    })
    .filter(Boolean);
};

export const addAudienceBookmark = async (account, articleId) => {
  const article = await getPublicArticleById(articleId);
  if (!article) throw new ApiError(404, "Published article not found.");
  if (!account.bookmarks.some((id) => String(id) === article.id)) {
    if (account.bookmarks.length >= 500) {
      throw new ApiError(400, "You have reached the 500 article bookmark limit.");
    }
    account.bookmarks.push(articleId);
    await account.save();
  }
  return article;
};

export const removeAudienceBookmark = async (account, articleId) => {
  account.bookmarks = account.bookmarks.filter((id) => String(id) !== String(articleId));
  await account.save();
};

export const recordAudienceReading = async (account, articleId) => {
  const article = await getPublicArticleById(articleId);
  if (!article) throw new ApiError(404, "Published article not found.");
  account.readingHistory = [
    { article: articleId, readAt: new Date() },
    ...account.readingHistory.filter((entry) => String(entry.article) !== article.id),
  ].slice(0, 100);
  await account.save();
  return article;
};
