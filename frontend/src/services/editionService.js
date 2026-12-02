import { authApiClient } from "./apiClient.js";

export const fetchEditions = async (params = {}) => {
  return authApiClient.get("/editions", { params });
};

export const createEdition = async (payload) => {
  return authApiClient.post("/editions", payload);
};

export const fetchEditionDetails = async (editionId) => {
  return authApiClient.get(`/editions/${editionId}`);
};

export const updateEdition = async (editionId, payload) => {
  return authApiClient.patch(`/editions/${editionId}`, payload);
};

export const duplicateEdition = async (editionId, payload = {}) => {
  return authApiClient.post(`/editions/${editionId}/duplicate`, payload);
};

export const deleteOrArchiveEdition = async (
  editionId,
  { permanent = false } = {}
) => {
  return authApiClient.delete(`/editions/${editionId}`, {
    params: permanent ? { permanent: "true" } : undefined,
  });
};

export const fetchEditionArticlesWorkspace = async (editionId, params = {}) => {
  return authApiClient.get(`/editions/${editionId}/articles`, { params });
};

export const addArticleToEdition = async (editionId, articleId) => {
  return authApiClient.post(`/editions/${editionId}/articles`, { articleId });
};

export const reorderEditionArticles = async (editionId, orderedArticleIds) => {
  return authApiClient.patch(`/editions/${editionId}/articles/reorder`, {
    orderedArticleIds,
  });
};

export const removeArticleFromEdition = async (editionId, articleId) => {
  return authApiClient.delete(`/editions/${editionId}/articles/${articleId}`);
};
