import { authApiClient } from "./apiClient.js";
import { createVerificationApi } from "./verificationApiFactory.js";

const verificationApi = createVerificationApi(authApiClient);

export const {
  listVerificationReports,
  getArticleVerification,
  runArticleVerification,
  getVerificationReportDetails,
  retryVerificationReport,
  listReportClaims,
  getReportClaimDetails,
  submitClaimReview,
  updateClaimReview,
  getReportClaimHistory,
  reviewReportEvidence,
  getReportReviewSummary,
  addReportEditorialNote,
  requestAdditionalEvidence,
  resolveAdditionalEvidenceRequest,
  markReportReadyForSignOff,
  signOffVerificationReport,
  listReportActivities,
} = verificationApi;

export default verificationApi;
