import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  addAudienceBookmark,
  getAudienceBookmarks,
  getAudienceReadingHistory,
  recordAudienceReading,
  removeAudienceBookmark,
} from "../services/audienceContentService.js";
import { listPublicArticles } from "../services/publicArticleService.js";

export const listAudienceArticlesController = asyncHandler(async (req, res) => {
  const result = await listPublicArticles(req.query);
  res.status(200).json(new ApiResponse(200, result, "Published articles loaded."));
});

export const getAudienceArticleController = asyncHandler(async (req, res) => {
  const { articles } = await listPublicArticles({
    articleIds: [req.params.articleId],
    limit: 1,
  });
  if (!articles[0]) throw new ApiError(404, "Published article not found.");
  res.status(200).json(
    new ApiResponse(200, { article: articles[0] }, "Published article loaded.")
  );
});

export const listAudienceBookmarksController = asyncHandler(async (req, res) => {
  const articles = await getAudienceBookmarks(req.audienceAccount);
  res.status(200).json(
    new ApiResponse(200, { articles }, "Bookmarked articles loaded.")
  );
});

export const addAudienceBookmarkController = asyncHandler(async (req, res) => {
  const article = await addAudienceBookmark(req.audienceAccount, req.params.articleId);
  res.status(200).json(
    new ApiResponse(200, { article }, "Article added to bookmarks.")
  );
});

export const removeAudienceBookmarkController = asyncHandler(async (req, res) => {
  await removeAudienceBookmark(req.audienceAccount, req.params.articleId);
  res.status(200).json(new ApiResponse(200, null, "Article removed from bookmarks."));
});

export const listAudienceReadingHistoryController = asyncHandler(async (req, res) => {
  const history = await getAudienceReadingHistory(req.audienceAccount);
  res.status(200).json(
    new ApiResponse(200, { history }, "Reading history loaded.")
  );
});

export const recordAudienceReadingController = asyncHandler(async (req, res) => {
  const article = await recordAudienceReading(req.audienceAccount, req.params.articleId);
  res.status(200).json(
    new ApiResponse(200, { article }, "Reading activity recorded.")
  );
});
