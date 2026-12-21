import { authApiClient } from "./apiClient.js";

export const fetchNewspaperPages = async (editionId) => {
  return authApiClient.get(`/editions/${editionId}/pages`);
};

export const fetchNewspaperPage = async (editionId, pageId) => {
  return authApiClient.get(`/editions/${editionId}/pages/${pageId}`);
};

export const createNewspaperPage = async (editionId, payload) => {
  return authApiClient.post(`/editions/${editionId}/pages`, payload);
};

export const updateNewspaperPage = async (editionId, pageId, payload) => {
  return authApiClient.patch(`/editions/${editionId}/pages/${pageId}`, payload);
};

export const deleteNewspaperPage = async (editionId, pageId) => {
  return authApiClient.delete(`/editions/${editionId}/pages/${pageId}`);
};

export const fetchEditionPrintExportData = async (editionId, params = {}) => {
  return authApiClient.get(`/editions/${editionId}/pages/export`, { params });
};

export const fetchEditionProductionStatus = async (editionId) =>
  authApiClient.get(`/editions/${editionId}/production`);

export const runEditionProductionCheck = async (editionId) =>
  authApiClient.post(`/editions/${editionId}/production/check`);

export const reportEditionProductionIssue = async (editionId, description) =>
  authApiClient.post(`/editions/${editionId}/production/issues`, { description });
