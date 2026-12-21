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

export const listAssignableVerificationOfficers = () =>
  authApiClient.get("/verification/reports/assignable-officers");

export const assignVerificationReport = (reportId, officerId, expectedVersion) =>
  authApiClient.post(`/verification/reports/${reportId}/assignment`, {
    officerId,
    expectedVersion,
  });

export default verificationApi;
