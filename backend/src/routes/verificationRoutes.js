import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  addReportEditorialNoteController,
  assignVerificationReportController,
  getArticleVerificationController,
  getReportClaimDetailsController,
  getReportClaimHistoryController,
  getReportReviewSummaryController,
  getVerificationReportController,
  listReportActivitiesController,
  listReportClaimsController,
  listVerificationReportsController,
  listAssignableVerificationOfficersController,
  markReportReadyForSignOffController,
  requestAdditionalEvidenceController,
  resolveAdditionalEvidenceController,
  retryVerificationReportController,
  reviewEvidenceController,
  runArticleVerificationController,
  signOffReportController,
  submitClaimReviewController,
  updateClaimReviewController,
} from "../controllers/verificationController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { verificationRateLimiter } from "../middlewares/rateLimitMiddleware.js";
import {
  validateAddEditorialNote,
  validateAdditionalEvidenceRequest,
  validateListReportActivitiesQuery,
  validateListReportClaimsQuery,
  validateListVerificationReportsQuery,
  validateReadyForSignOff,
  validateReportClaimParams,
  validateResolveAdditionalEvidence,
  validateRetryVerificationReport,
  validateReviewEvidence,
  validateRunArticleVerification,
  validateSignOffReport,
  validateSubmitClaimReview,
  validateUpdateClaimReview,
  validateVerificationArticleParam,
  validateVerificationReportParam,
} from "../middlewares/verificationValidation.js";

const router = Router();

router.use(protect, requireOrganization());

router.post(
  "/articles/:articleId/run",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_RUN),
  verificationRateLimiter,
  validateRunArticleVerification,
  runArticleVerificationController
);

router.get(
  "/articles/:articleId",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateVerificationArticleParam,
  getArticleVerificationController
);

router.get(
  "/reports",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateListVerificationReportsQuery,
  listVerificationReportsController
);

router.get(
  "/reports/assignable-officers",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_ASSIGN),
  listAssignableVerificationOfficersController
);
router.post(
  "/reports/:reportId/assignment",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_ASSIGN),
  validateVerificationReportParam,
  assignVerificationReportController
);

router.get(
  "/reports/:reportId",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateVerificationReportParam,
  getVerificationReportController
);

router.post(
  "/reports/:reportId/retry",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_RUN),
  verificationRateLimiter,
  validateRetryVerificationReport,
  retryVerificationReportController
);

// Stage 4 Human Claim Verification & Evidence Review Routes
router.get(
  "/reports/:reportId/claims",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateListReportClaimsQuery,
  listReportClaimsController
);

router.get(
  "/reports/:reportId/claims/:claimId",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateReportClaimParams,
  getReportClaimDetailsController
);

router.post(
  "/reports/:reportId/claims/:claimId/review",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_REVIEW),
  verificationRateLimiter,
  validateSubmitClaimReview,
  submitClaimReviewController
);

router.patch(
  "/reports/:reportId/claims/:claimId/review",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_REVIEW),
  verificationRateLimiter,
  validateUpdateClaimReview,
  updateClaimReviewController
);

router.get(
  "/reports/:reportId/claims/:claimId/history",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateReportClaimParams,
  getReportClaimHistoryController
);

router.patch(
  "/reports/:reportId/evidence/:evidenceId/review",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_REVIEW),
  verificationRateLimiter,
  validateReviewEvidence,
  reviewEvidenceController
);

// Stage 4 Report-Level Review, Readiness, Final Human Sign-Off & Audit History
router.get(
  "/reports/:reportId/review-summary",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateVerificationReportParam,
  getReportReviewSummaryController
);

router.post(
  "/reports/:reportId/review-notes",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_REVIEW),
  verificationRateLimiter,
  validateAddEditorialNote,
  addReportEditorialNoteController
);

router.post(
  "/reports/:reportId/additional-evidence",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_REVIEW),
  verificationRateLimiter,
  validateAdditionalEvidenceRequest,
  requestAdditionalEvidenceController
);

router.patch(
  "/reports/:reportId/additional-evidence/:requestId/resolve",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_REVIEW),
  verificationRateLimiter,
  validateResolveAdditionalEvidence,
  resolveAdditionalEvidenceController
);

router.post(
  "/reports/:reportId/ready-for-signoff",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_REVIEW),
  verificationRateLimiter,
  validateReadyForSignOff,
  markReportReadyForSignOffController
);

router.post(
  "/reports/:reportId/sign-off",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_SIGNOFF),
  verificationRateLimiter,
  validateSignOffReport,
  signOffReportController
);

router.get(
  "/reports/:reportId/activities",
  authorizeOrganizationPermissions(PERMISSIONS.VERIFICATION_VIEW),
  validateListReportActivitiesQuery,
  listReportActivitiesController
);

export default router;
