/**
 * Builds Stage 1-4 verification API functions around the shared authApiClient.
 * Separating this factory allows isolated Node unit testing of exact endpoints
 * and payloads without modifying global environment bindings.
 */
export const createVerificationApi = (client) => ({
  listVerificationReports: async ({
    status = "",
    riskLevel = "",
    articleId = "",
    page = 1,
    limit = 20,
  } = {}) =>
    client.get("/verification/reports", {
      params: {
        ...(status && { status }),
        ...(riskLevel && { riskLevel }),
        ...(articleId && { articleId }),
        page,
        limit,
      },
    }),

  getArticleVerification: async (articleId) =>
    client.get(`/verification/articles/${articleId}`),

  runArticleVerification: async (
    articleId,
    { triggerMode = "sync", editorUrls = [], officialNotes = [] } = {}
  ) =>
    client.post(
      `/verification/articles/${articleId}/run`,
      {
        triggerMode,
        ...(editorUrls.length > 0 && { editorUrls }),
        ...(officialNotes.length > 0 && { officialNotes }),
      },
      { timeout: triggerMode === "sync" ? 45000 : 15000 }
    ),

  getVerificationReportDetails: async (reportId) =>
    client.get(`/verification/reports/${reportId}`),

  retryVerificationReport: async (reportId, { triggerMode = "sync" } = {}) =>
    client.post(
      `/verification/reports/${reportId}/retry`,
      { triggerMode },
      { timeout: triggerMode === "sync" ? 45000 : 15000 }
    ),

  listReportClaims: async (
    reportId,
    { humanStatus = "", disagreementsOnly = false } = {}
  ) =>
    client.get(`/verification/reports/${reportId}/claims`, {
      params: {
        ...(humanStatus && { humanStatus }),
        ...(disagreementsOnly ? { disagreementsOnly: "true" } : {}),
      },
    }),

  getReportClaimDetails: async (reportId, claimId) =>
    client.get(`/verification/reports/${reportId}/claims/${claimId}`),

  submitClaimReview: async (
    reportId,
    claimId,
    { decision, notes = "", reason = "", expectedVersion }
  ) =>
    client.post(`/verification/reports/${reportId}/claims/${claimId}/review`, {
      decision,
      ...(notes ? { notes } : {}),
      ...(reason ? { reason } : {}),
      ...(expectedVersion !== undefined && expectedVersion !== null
        ? { expectedVersion }
        : {}),
    }),

  updateClaimReview: async (
    reportId,
    claimId,
    { decision, notes = "", reason, expectedVersion }
  ) =>
    client.patch(`/verification/reports/${reportId}/claims/${claimId}/review`, {
      decision,
      ...(notes ? { notes } : {}),
      reason,
      expectedVersion,
    }),

  getReportClaimHistory: async (reportId, claimId) =>
    client.get(`/verification/reports/${reportId}/claims/${claimId}/history`),

  reviewReportEvidence: async (
    reportId,
    evidenceId,
    { status, reason = "", expectedVersion }
  ) =>
    client.patch(`/verification/reports/${reportId}/evidence/${evidenceId}/review`, {
      status,
      ...(reason ? { reason } : {}),
      ...(expectedVersion !== undefined && expectedVersion !== null
        ? { expectedVersion }
        : {}),
    }),

  getReportReviewSummary: async (reportId) =>
    client.get(`/verification/reports/${reportId}/review-summary`),

  addReportEditorialNote: async (reportId, { note }) =>
    client.post(`/verification/reports/${reportId}/review-notes`, { note }),

  requestAdditionalEvidence: async (reportId, { summary, claimIds = [] }) =>
    client.post(`/verification/reports/${reportId}/additional-evidence`, {
      summary,
      ...(claimIds.length > 0 ? { claimIds } : {}),
    }),

  resolveAdditionalEvidenceRequest: async (reportId, requestId) =>
    client.patch(
      `/verification/reports/${reportId}/additional-evidence/${requestId}/resolve`
    ),

  markReportReadyForSignOff: async (reportId, { expectedVersion } = {}) =>
    client.post(`/verification/reports/${reportId}/ready-for-signoff`, {
      ...(expectedVersion !== undefined && expectedVersion !== null
        ? { expectedVersion }
        : {}),
    }),

  signOffVerificationReport: async (
    reportId,
    {
      notes = "",
      acknowledgeLimitations,
      acknowledgeUnresolvedRisks = false,
      expectedVersion,
    }
  ) =>
    client.post(`/verification/reports/${reportId}/sign-off`, {
      ...(notes ? { notes } : {}),
      acknowledgeLimitations,
      ...(acknowledgeUnresolvedRisks ? { acknowledgeUnresolvedRisks: true } : {}),
      ...(expectedVersion !== undefined && expectedVersion !== null
        ? { expectedVersion }
        : {}),
    }),

  listReportActivities: async (reportId, { limit = 50 } = {}) =>
    client.get(`/verification/reports/${reportId}/activities`, {
      params: { limit },
    }),
});
