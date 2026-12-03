import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  getCollectedDuplicateGroups,
  getCollectedNewsById,
  listCollectedNews,
  sendCollectedNewsToAiNewsroom,
  updateCollectedNewsReview,
} from "../services/news/newsCollectionService.js";

export const getCollectedNewsList = asyncHandler(async (req, res) => {
  const result = await listCollectedNews(req.organization._id, req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Collected news fetched successfully"));
});

export const getDuplicateGroups = asyncHandler(async (req, res) => {
  const groups = await getCollectedDuplicateGroups(req.organization._id);
  res
    .status(200)
    .json(
      new ApiResponse(200, { groups }, "Collected duplicate groups fetched")
    );
});

export const getCollectedNewsDetails = asyncHandler(async (req, res) => {
  const result = await getCollectedNewsById(
    req.organization._id,
    req.params.id
  );
  res
    .status(200)
    .json(new ApiResponse(200, result, "Collected news item fetched"));
});

export const reviewCollectedNews = asyncHandler(async (req, res) => {
  const item = await updateCollectedNewsReview({
    organizationId: req.organization._id,
    itemId: req.params.id,
    actorId: req.user._id,
    payload: req.body,
  });
  res
    .status(200)
    .json(new ApiResponse(200, { item }, "Collected news review updated"));
});

export const sendToAiNewsroom = asyncHandler(async (req, res) => {
  const result = await sendCollectedNewsToAiNewsroom({
    organizationId: req.organization._id,
    itemId: req.params.id,
    actorId: req.user._id,
    overrides: req.body || {},
  });
  const statusCode = result.reusedExistingDraft ? 200 : 201;
  const message = result.reusedExistingDraft
    ? "Existing linked draft returned from AI Newsroom"
    : "Draft article created in AI Newsroom with source attribution";

  res.status(statusCode).json(new ApiResponse(statusCode, result, message));
});
