import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  getArticleVerificationController,
  getVerificationReportController,
  listVerificationReportsController,
  retryVerificationReportController,
  runArticleVerificationController,
} from "../controllers/verificationController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { verificationRateLimiter } from "../middlewares/rateLimitMiddleware.js";
import {
  validateListVerificationReportsQuery,
  validateRetryVerificationReport,
  validateRunArticleVerification,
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

export default router;
