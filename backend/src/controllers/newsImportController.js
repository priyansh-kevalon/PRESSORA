import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  createManualNewsEntry,
  importNewsFromArticleUrl,
  importNewsFromRssUrl,
} from "../services/news/newsImportService.js";

export const importFromUrl = asyncHandler(async (req, res) => {
  const item = await importNewsFromArticleUrl({
    organizationId: req.organization._id,
    actorId: req.user._id,
    payload: req.body,
  });
  res
    .status(201)
    .json(new ApiResponse(201, { item }, "News metadata imported from URL"));
});

export const importFromRss = asyncHandler(async (req, res) => {
  const result = await importNewsFromRssUrl({
    organizationId: req.organization._id,
    actorId: req.user._id,
    payload: req.body,
  });
  res.status(201).json(
    new ApiResponse(
      201,
      result,
      `Imported ${result.itemsImported} items from RSS feed`
    )
  );
});

export const importManual = asyncHandler(async (req, res) => {
  const item = await createManualNewsEntry({
    organizationId: req.organization._id,
    actorId: req.user._id,
    payload: req.body,
  });
  res
    .status(201)
    .json(new ApiResponse(201, { item }, "Manual news item collected"));
});
