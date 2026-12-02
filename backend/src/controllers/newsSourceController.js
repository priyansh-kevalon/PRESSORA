import { FETCH_TRIGGER_TYPES } from "../models/NewsFetchHistory.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  fetchNewsSourceNow,
  testNewsSourceConnection,
} from "../services/news/newsCollectionService.js";
import {
  createNewsSource,
  deleteNewsSource,
  getNewsSourceById,
  getNewsSourceHistory,
  getNewsSourcesStats,
  listNewsSources,
  updateNewsSource,
  verifyNewsSourceReliability,
} from "../services/news/newsSourceService.js";

export const getSourcesOverviewStats = asyncHandler(async (req, res) => {
  const stats = await getNewsSourcesStats(req.organization._id);
  res
    .status(200)
    .json(new ApiResponse(200, { stats }, "News sources overview stats fetched"));
});

export const getSources = asyncHandler(async (req, res) => {
  const result = await listNewsSources(req.organization._id, req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "News sources fetched successfully"));
});

export const getSourceDetails = asyncHandler(async (req, res) => {
  const result = await getNewsSourceById(req.organization._id, req.params.id);
  res
    .status(200)
    .json(new ApiResponse(200, result, "News source details fetched"));
});

export const getSourceFetchHistory = asyncHandler(async (req, res) => {
  const result = await getNewsSourceHistory(
    req.organization._id,
    req.params.id,
    req.query
  );
  res
    .status(200)
    .json(new ApiResponse(200, result, "News source fetch history fetched"));
});

export const createSource = asyncHandler(async (req, res) => {
  const source = await createNewsSource({
    organizationId: req.organization._id,
    actorId: req.user._id,
    payload: req.body,
  });
  res
    .status(201)
    .json(new ApiResponse(201, { source }, "News source added successfully"));
});

export const updateSource = asyncHandler(async (req, res) => {
  const source = await updateNewsSource({
    organizationId: req.organization._id,
    sourceId: req.params.id,
    actorId: req.user._id,
    payload: req.body,
  });
  res
    .status(200)
    .json(new ApiResponse(200, { source }, "News source updated successfully"));
});

export const verifySourceReliability = asyncHandler(async (req, res) => {
  const source = await verifyNewsSourceReliability({
    organizationId: req.organization._id,
    sourceId: req.params.id,
    actorId: req.user._id,
    reliabilityRating: req.body.reliabilityRating,
    verificationNotes: req.body.verificationNotes,
  });
  res.status(200).json(
    new ApiResponse(
      200,
      { source },
      "News source reliability updated successfully"
    )
  );
});

export const testSourceConnection = asyncHandler(async (req, res) => {
  const preview = await testNewsSourceConnection({
    organizationId: req.organization._id,
    sourceId: req.params.id,
    actorId: req.user._id,
  });
  res
    .status(200)
    .json(new ApiResponse(200, { preview }, "Source connection verified"));
});

export const triggerSourceFetchNow = asyncHandler(async (req, res) => {
  const result = await fetchNewsSourceNow({
    organizationId: req.organization._id,
    sourceId: req.params.id,
    actorId: req.user._id,
    triggeredBy: FETCH_TRIGGER_TYPES.MANUAL,
  });
  res.status(200).json(
    new ApiResponse(
      200,
      {
        source: result.source,
        history: result.history,
        itemsFound: result.itemsFound,
        itemsImported: result.itemsImported,
        duplicatesSkipped: result.duplicatesSkipped,
      },
      `Fetched ${result.itemsImported} new items (${result.duplicatesSkipped} duplicates skipped)`
    )
  );
});

export const removeSource = asyncHandler(async (req, res) => {
  const result = await deleteNewsSource({
    organizationId: req.organization._id,
    sourceId: req.params.id,
    actorId: req.user._id,
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "News source deleted successfully"));
});
