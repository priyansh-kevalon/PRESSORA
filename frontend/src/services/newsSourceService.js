import authApiClient from "./apiClient.js";

// News Sources
export const fetchNewsSourcesStats = async () => {
  const { data } = await authApiClient.get("/api/news-sources/stats");
  return data;
};

export const fetchNewsSources = async (params = {}) => {
  const { data } = await authApiClient.get("/api/news-sources", { params });
  return data;
};

export const fetchNewsSourceById = async (sourceId) => {
  const { data } = await authApiClient.get(`/api/news-sources/${sourceId}`);
  return data;
};

export const fetchNewsSourceHistory = async (sourceId, params = {}) => {
  const { data } = await authApiClient.get(
    `/api/news-sources/${sourceId}/history`,
    { params }
  );
  return data;
};

export const createNewsSource = async (payload) => {
  const { data } = await authApiClient.post("/api/news-sources", payload);
  return data;
};

export const updateNewsSource = async (sourceId, payload) => {
  const { data } = await authApiClient.patch(
    `/api/news-sources/${sourceId}`,
    payload
  );
  return data;
};

export const verifyNewsSourceReliability = async (sourceId, payload) => {
  const { data } = await authApiClient.patch(
    `/api/news-sources/${sourceId}/reliability`,
    payload
  );
  return data;
};

export const testNewsSourceConnection = async (sourceId) => {
  const { data } = await authApiClient.post(
    `/api/news-sources/${sourceId}/test`
  );
  return data;
};

export const fetchNewsSourceNow = async (sourceId) => {
  const { data } = await authApiClient.post(
    `/api/news-sources/${sourceId}/fetch`
  );
  return data;
};

export const deleteNewsSource = async (sourceId) => {
  const { data } = await authApiClient.delete(`/api/news-sources/${sourceId}`);
  return data;
};

// Collected News
export const fetchCollectedNews = async (params = {}) => {
  const { data } = await authApiClient.get("/api/collected-news", { params });
  return data;
};

export const fetchCollectedNewsById = async (itemId) => {
  const { data } = await authApiClient.get(`/api/collected-news/${itemId}`);
  return data;
};

export const fetchCollectedDuplicateGroups = async () => {
  const { data } = await authApiClient.get("/api/collected-news/duplicates");
  return data;
};

export const reviewCollectedNews = async (itemId, payload) => {
  const { data } = await authApiClient.patch(
    `/api/collected-news/${itemId}/review`,
    payload
  );
  return data;
};

export const sendCollectedNewsToAiNewsroom = async (itemId, payload = {}) => {
  const { data } = await authApiClient.post(
    `/api/collected-news/${itemId}/send-to-newsroom`,
    payload
  );
  return data;
};

// Manual / URL / Ad-Hoc RSS Import
export const importNewsFromUrl = async (payload) => {
  const { data } = await authApiClient.post("/api/news-import/url", payload);
  return data;
};

export const importNewsFromRss = async (payload) => {
  const { data } = await authApiClient.post("/api/news-import/rss", payload);
  return data;
};

export const importManualNews = async (payload) => {
  const { data } = await authApiClient.post("/api/news-import/manual", payload);
  return data;
};
