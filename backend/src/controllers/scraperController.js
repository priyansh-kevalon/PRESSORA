import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { scrapeUrlToNewsroomDraft } from "../services/scraper/webScraperService.js";

export const extractArticleFromUrl = asyncHandler(async (req, res) => {
  const result = await scrapeUrlToNewsroomDraft({
    organizationId: req.organization._id,
    actorId: req.user._id,
    membershipRole: req.membership?.role || "",
    payload: req.body,
  });

  const message = result.reusedExistingDraft
    ? "This URL was already extracted in your organization; existing newsroom Draft returned."
    : "Article extracted and saved as newsroom Draft.";

  res.status(result.statusCode).json(
    new ApiResponse(
      result.statusCode,
      {
        reusedExistingDraft: result.reusedExistingDraft,
        duplicateUrl: result.duplicateUrl,
        article: result.article,
        collectedNews: result.collectedNews,
        extraction: result.extraction,
        ai: result.ai,
        duplicateAdvisory: result.duplicateAdvisory,
      },
      message
    )
  );
});
