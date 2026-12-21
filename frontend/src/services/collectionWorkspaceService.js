import { authApiClient } from "./apiClient.js";

export const fetchCollectionCenters = () =>
  authApiClient.get("/collection/centers");

export const fetchCollectionCenterOperators = (centerId) =>
  authApiClient.get(`/collection/centers/${centerId}/operators`);

export const fetchCollectionSubmissions = (params = {}) =>
  authApiClient.get("/collection/submissions", { params });

export const createCollectionSubmission = (payload) =>
  authApiClient.post("/collection/submissions", payload);

export const updateCollectionSubmissionStatus = (submissionId, status) =>
  authApiClient.patch(`/collection/submissions/${submissionId}/status`, { status });

export const assignCollectionSubmission = (submissionId, operatorId) =>
  authApiClient.patch(`/collection/submissions/${submissionId}/assignment`, {
    operatorId,
  });
