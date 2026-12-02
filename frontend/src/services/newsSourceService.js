import { authApiClient } from "./apiClient.js";

// News Sources
export const fetchNewsSourcesStats = async () =>
  authApiClient.get("/news-sources/stats");

export const fetchNewsSources = async (params = {}) =>
  authApiClient.get("/news-sources", { params });

export const fetchNewsSourceById = async (sourceId) =>
  authApiClient.get(`/news-sources/${sourceId}`);

export const fetchNewsSourceHistory = async (sourceId, params = {}) =>
  authApiClient.get(`/news-sources/${sourceId}/history`, { params });

export const createNewsSource = async (payload) =>
  authApiClient.post("/news-sources", payload);

export const updateNewsSource = async (sourceId, payload) =>
  authApiClient.patch(`/news-sources/${sourceId}`, payload);

export const verifyNewsSourceReliability = async (sourceId, payload) =>
  authApiClient.patch(`/news-sources/${sourceId}/reliability`, payload);

export const testNewsSourceConnection = async (sourceId) =>
  authApiClient.post(`/news-sources/${sourceId}/test`, {}, { timeout: 20000 });

export const fetchNewsSourceNow = async (sourceId) =>
  authApiClient.post(`/news-sources/${sourceId}/fetch`, {}, { timeout: 30000 });

export const deleteNewsSource = async (sourceId) =>
  authApiClient.delete(`/news-sources/${sourceId}`);

// Collected News
export const fetchCollectedNews = async (params = {}) =>
  authApiClient.get("/collected-news", { params });

export const fetchCollectedNewsById = async (itemId) =>
  authApiClient.get(`/collected-news/${itemId}`);

export const fetchCollectedDuplicateGroups = async () =>
  authApiClient.get("/collected-news/duplicates");

export const reviewCollectedNews = async (itemId, payload) =>
  authApiClient.patch(`/collected-news/${itemId}/review`, payload);

export const sendCollectedNewsToAiNewsroom = async (itemId, payload = {}) =>
  authApiClient.post(`/collected-news/${itemId}/send-to-newsroom`, payload);

// Manual / URL / Ad-Hoc RSS Import
export const importNewsFromUrl = async (payload) =>
  authApiClient.post("/news-import/url", payload, { timeout: 20000 });

export const importNewsFromRss = async (payload) =>
  authApiClient.post("/news-import/rss", payload, { timeout: 25000 });

export const importManualNews = async (payload) =>
  authApiClient.post("/news-import/manual", payload);
