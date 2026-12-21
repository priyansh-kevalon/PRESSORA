import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  addReportEditorialNote,
  getReportClaimDetails,
  getReportClaimHistory,
  getReportReviewSummary,
  listReportActivities,
  listReportClaims,
  markReportReadyForSignOff,
  requestAdditionalEvidenceForReport,
  resolveAdditionalEvidenceRequest,
  reviewArticleClaimDecision,
  reviewReportEvidence,
  signOffVerificationReport,
} from "../services/verification/humanReviewService.js";
import {
  getLatestArticleVerification,
  getVerificationReportDetails,
  listVerificationReports,
  requestArticleVerification,
  retryVerificationReport,
} from "../services/verification/verificationWorkflowService.js";
import {
  assignVerificationReport,
  listAssignableVerificationOfficers,
} from "../services/verification/verificationAssignmentService.js";

export const listAssignableVerificationOfficersController = asyncHandler(async (req, res) => {
  const officers = await listAssignableVerificationOfficers({
    organizationId: req.organization._id,
    role: req.membership.role,
  });
  res.status(200).json(new ApiResponse(200, { officers }, "Verification officers loaded."));
});

export const assignVerificationReportController = asyncHandler(async (req, res) => {
  const report = await assignVerificationReport({
    organizationId: req.organization._id,
    actorId: req.user._id,
    role: req.membership.role,
    reportId: req.params.reportId,
    officerId: req.body.officerId,
    expectedVersion: req.body.expectedVersion,
  });
  res.status(200).json(new ApiResponse(200, { report }, "Verification report assigned."));
});

/**
 * POST /api/verification/articles/:articleId/run
 */
export const runArticleVerificationController = asyncHandler(async (req, res) => {
  const result = await requestArticleVerification({
    organizationId: req.organization._id,
    articleId: req.params.articleId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    triggerMode: req.body?.triggerMode || "sync",
    editorUrls: req.body?.editorUrls || [],
    officialNotes: req.body?.officialNotes || [],
  });

  const statusCode = result.queued ? 202 : 200;
  res
    .status(statusCode)
    .json(
      new ApiResponse(
        statusCode,
        result,
        result.reusedActiveReport
          ? "Active verification report reused."
          : result.queued
            ? "Verification job queued cleanly."
            : "Verification check completed."
      )
    );
});

/**
 * GET /api/verification/articles/:articleId
 */
export const getArticleVerificationController = asyncHandler(async (req, res) => {
  const data = await getLatestArticleVerification({
    organizationId: req.organization._id,
    articleId: req.params.articleId,
    userId: req.user._id,
    membershipRole: req.membership.role,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Article verification state loaded."));
});

/**
 * GET /api/verification/reports
 */
export const listVerificationReportsController = asyncHandler(async (req, res) => {
  const data = await listVerificationReports({
    organizationId: req.organization._id,
    userId: req.user._id,
    membershipRole: req.membership.role,
    status: req.query.status || "",
    riskLevel: req.query.riskLevel || "",
    articleId: req.query.articleId || "",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Verification reports loaded."));
});

/**
 * GET /api/verification/reports/:reportId
 */
export const getVerificationReportController = asyncHandler(async (req, res) => {
  const data = await getVerificationReportDetails({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    userId: req.user._id,
    membershipRole: req.membership.role,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Verification report loaded."));
});

/**
 * POST /api/verification/reports/:reportId/retry
 */
export const retryVerificationReportController = asyncHandler(async (req, res) => {
  const result = await retryVerificationReport({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    triggerMode: req.body?.triggerMode || "sync",
  });

  const statusCode = result.queued ? 202 : 200;
  res
    .status(statusCode)
    .json(
      new ApiResponse(
        statusCode,
        result,
        result.queued
          ? "Verification report queued for retry."
          : "Verification report retried."
      )
    );
});

/**
 * GET /api/verification/reports/:reportId/claims
 */
export const listReportClaimsController = asyncHandler(async (req, res) => {
  const data = await listReportClaims({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    humanStatus: req.query.humanStatus || "",
    disagreementsOnly: req.query.disagreementsOnly === "true",
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Report claims loaded."));
});

/**
 * GET /api/verification/reports/:reportId/claims/:claimId
 */
export const getReportClaimDetailsController = asyncHandler(
  async (req, res) => {
    const data = await getReportClaimDetails({
      organizationId: req.organization._id,
      reportId: req.params.reportId,
      claimId: req.params.claimId,
      userId: req.user._id,
      membershipRole: req.membership.role,
    });

    res
      .status(200)
      .json(new ApiResponse(200, data, "Claim verification details loaded."));
  }
);

/**
 * POST /api/verification/reports/:reportId/claims/:claimId/review
 */
export const submitClaimReviewController = asyncHandler(async (req, res) => {
  const data = await reviewArticleClaimDecision({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    claimId: req.params.claimId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    decision: req.body.decision,
    notes: req.body.notes,
    reason: req.body.reason,
    expectedVersion: req.body.expectedVersion,
    isUpdate: false,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Human claim decision recorded."));
});

/**
 * PATCH /api/verification/reports/:reportId/claims/:claimId/review
 */
export const updateClaimReviewController = asyncHandler(async (req, res) => {
  const data = await reviewArticleClaimDecision({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    claimId: req.params.claimId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    decision: req.body.decision,
    notes: req.body.notes,
    reason: req.body.reason,
    expectedVersion: req.body.expectedVersion,
    isUpdate: true,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Human claim decision updated."));
});

/**
 * GET /api/verification/reports/:reportId/claims/:claimId/history
 */
export const getReportClaimHistoryController = asyncHandler(
  async (req, res) => {
    const data = await getReportClaimHistory({
      organizationId: req.organization._id,
      reportId: req.params.reportId,
      claimId: req.params.claimId,
      userId: req.user._id,
      membershipRole: req.membership.role,
    });

    res
      .status(200)
      .json(new ApiResponse(200, data, "Claim decision history loaded."));
  }
);

/**
 * PATCH /api/verification/reports/:reportId/evidence/:evidenceId/review
 */
export const reviewEvidenceController = asyncHandler(async (req, res) => {
  const data = await reviewReportEvidence({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    evidenceId: req.params.evidenceId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    status: req.body.status,
    reason: req.body.reason,
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Evidence human review recorded."));
});

/**
 * GET /api/verification/reports/:reportId/review-summary
 */
export const getReportReviewSummaryController = asyncHandler(
  async (req, res) => {
    const data = await getReportReviewSummary({
      organizationId: req.organization._id,
      reportId: req.params.reportId,
      userId: req.user._id,
      membershipRole: req.membership.role,
    });

    res
      .status(200)
      .json(new ApiResponse(200, data, "Report editorial review summary loaded."));
  }
);

/**
 * POST /api/verification/reports/:reportId/review-notes
 */
export const addReportEditorialNoteController = asyncHandler(
  async (req, res) => {
    const data = await addReportEditorialNote({
      organizationId: req.organization._id,
      reportId: req.params.reportId,
      userId: req.user._id,
      membershipRole: req.membership.role,
      note: req.body.note,
    });

    res
      .status(200)
      .json(new ApiResponse(200, data, "Editorial review note added."));
  }
);

/**
 * POST /api/verification/reports/:reportId/additional-evidence
 */
export const requestAdditionalEvidenceController = asyncHandler(
  async (req, res) => {
    const data = await requestAdditionalEvidenceForReport({
      organizationId: req.organization._id,
      reportId: req.params.reportId,
      userId: req.user._id,
      membershipRole: req.membership.role,
      summary: req.body.summary,
      claimIds: req.body.claimIds,
    });

    res
      .status(200)
      .json(new ApiResponse(200, data, "Additional evidence requested."));
  }
);

/**
 * PATCH /api/verification/reports/:reportId/additional-evidence/:requestId/resolve
 */
export const resolveAdditionalEvidenceController = asyncHandler(
  async (req, res) => {
    const data = await resolveAdditionalEvidenceRequest({
      organizationId: req.organization._id,
      reportId: req.params.reportId,
      requestId: req.params.requestId,
      userId: req.user._id,
      membershipRole: req.membership.role,
    });

    res
      .status(200)
      .json(
        new ApiResponse(200, data, "Additional evidence request resolved.")
      );
  }
);

/**
 * POST /api/verification/reports/:reportId/ready-for-signoff
 */
export const markReportReadyForSignOffController = asyncHandler(
  async (req, res) => {
    const data = await markReportReadyForSignOff({
      organizationId: req.organization._id,
      reportId: req.params.reportId,
      userId: req.user._id,
      membershipRole: req.membership.role,
      expectedVersion: req.body.expectedVersion,
    });

    res
      .status(200)
      .json(
        new ApiResponse(
          200,
          data,
          "Verification report marked ready for sign-off."
        )
      );
  }
);

/**
 * POST /api/verification/reports/:reportId/sign-off
 */
export const signOffReportController = asyncHandler(async (req, res) => {
  const data = await signOffVerificationReport({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    notes: req.body.notes,
    acknowledgeLimitations: req.body.acknowledgeLimitations,
    acknowledgeUnresolvedRisks: req.body.acknowledgeUnresolvedRisks,
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        data,
        "Final human verification sign-off completed."
      )
    );
});

/**
 * GET /api/verification/reports/:reportId/activities
 */
export const listReportActivitiesController = asyncHandler(async (req, res) => {
  const data = await listReportActivities({
    organizationId: req.organization._id,
    reportId: req.params.reportId,
    userId: req.user._id,
    membershipRole: req.membership.role,
    limit: req.query.limit,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Verification activity history loaded."));
});
