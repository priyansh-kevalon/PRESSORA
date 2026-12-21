import { authApiClient } from "./apiClient.js";

export const registerAudienceAccount = (payload) =>
  authApiClient.post("/audience/register", payload);

export const loginAudienceAccount = (payload) =>
  authApiClient.post("/audience/login", payload);

export const logoutAudienceAccount = () =>
  authApiClient.post("/audience/logout");

export const fetchAudienceAccount = () =>
  authApiClient.get("/audience/me");

export const updateAudienceProfile = (payload) =>
  authApiClient.patch("/audience/profile", payload);

export const fetchPublishedArticles = (params = {}) =>
  authApiClient.get("/audience/articles", { params });

export const fetchPublishedArticle = (articleId) =>
  authApiClient.get(`/audience/articles/${articleId}`);

export const fetchAudienceBookmarks = () =>
  authApiClient.get("/audience/bookmarks");

export const addAudienceBookmark = (articleId) =>
  authApiClient.put(`/audience/bookmarks/${articleId}`);

export const removeAudienceBookmark = (articleId) =>
  authApiClient.delete(`/audience/bookmarks/${articleId}`);

export const fetchAudienceHistory = () =>
  authApiClient.get("/audience/history");

export const recordAudienceReading = (articleId) =>
  authApiClient.post(`/audience/history/${articleId}`);
