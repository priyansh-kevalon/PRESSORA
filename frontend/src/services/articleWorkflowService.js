import { authApiClient } from "./apiClient.js";

export const fetchWorkflowArticles = async (params = {}) => {
  return authApiClient.get("/articles", { params });
};

export const fetchArticleDetail = async (articleId) => {
  return authApiClient.get(`/articles/${articleId}`);
};

export const createWorkflowArticle = async (payload) => {
  return authApiClient.post("/articles", payload);
};

export const updateWorkflowArticle = async (articleId, payload) => {
  return authApiClient.patch(`/articles/${articleId}`, payload);
};

export const submitWorkflowArticle = async (
  articleId,
  { expectedVersion, note = "" } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/submit`, {
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
    ...(note ? { note } : {}),
  });
};

export const withdrawWorkflowArticle = async (
  articleId,
  { expectedVersion } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/withdraw`, {
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
  });
};

export const reopenDraftWorkflowArticle = async (
  articleId,
  { expectedVersion, note = "" } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/reopen-draft`, {
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
    ...(note ? { note } : {}),
  });
};

export const assignArticleReviewer = async (
  articleId,
  { reviewerId, expectedVersion, note = "" } = {}
) => {
  return authApiClient.patch(`/articles/${articleId}/assign`, {
    reviewerId,
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
    ...(note ? { note } : {}),
  });
};

export const startArticleReview = async (
  articleId,
  { expectedVersion } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/start-review`, {
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
  });
};

export const requestArticleChanges = async (
  articleId,
  { comment, expectedVersion } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/request-changes`, {
    comment,
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
  });
};

export const approveWorkflowArticle = async (
  articleId,
  { comment = "", expectedVersion } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/approve`, {
    ...(comment ? { comment } : {}),
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
  });
};

export const rejectWorkflowArticle = async (
  articleId,
  { reason, expectedVersion } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/reject`, {
    reason,
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
  });
};

export const publishWorkflowArticle = async (
  articleId,
  { note = "", expectedVersion } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/publish`, {
    ...(note ? { note } : {}),
    ...(expectedVersion !== undefined && expectedVersion !== null
      ? { expectedVersion }
      : {}),
  });
};

export const fetchArticleComments = async (articleId) => {
  return authApiClient.get(`/articles/${articleId}/comments`);
};

export const addArticleComment = async (
  articleId,
  { comment, type = "feedback" } = {}
) => {
  return authApiClient.post(`/articles/${articleId}/comments`, {
    comment,
    type,
  });
};

export const fetchArticleHistory = async (articleId, params = {}) => {
  return authApiClient.get(`/articles/${articleId}/history`, { params });
};
