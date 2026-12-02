import { authApiClient } from "./apiClient.js";

export const fetchAiStatus = async () => authApiClient.get("/ai/status");

export const generateAiNews = async (payload) =>
  authApiClient.post("/ai/news/generate", payload, { timeout: 45000 });

export const generateAiHeadlines = async (payload) =>
  authApiClient.post("/ai/headlines/generate", payload, { timeout: 35000 });

export const summarizeAiNews = async (payload) =>
  authApiClient.post("/ai/summarize", payload, { timeout: 35000 });

export const rewriteAiArticle = async (payload) =>
  authApiClient.post("/ai/rewrite", payload, { timeout: 45000 });

export const correctAiGrammar = async (payload) =>
  authApiClient.post("/ai/grammar", payload, { timeout: 35000 });

export const optimizeAiSeo = async (payload) =>
  authApiClient.post("/ai/seo/optimize", payload, { timeout: 35000 });

export const categorizeAiNews = async (payload) =>
  authApiClient.post("/ai/categorize", payload, { timeout: 35000 });

export const translateAiArticle = async (payload) =>
  authApiClient.post("/ai/translate", payload, { timeout: 45000 });

export const checkAiDuplicates = async (payload) =>
  authApiClient.post("/ai/duplicates/check", payload, { timeout: 30000 });

export const suggestAiImages = async (payload) =>
  authApiClient.post("/ai/images/suggest", payload, { timeout: 35000 });

export const fetchAiHistory = async (params = {}) =>
  authApiClient.get("/ai/history", { params });

export const fetchAiHistoryById = async (id) =>
  authApiClient.get(`/ai/history/${id}`);

export const fetchAiUsageAnalytics = async () =>
  authApiClient.get("/ai/usage");

export const fetchAiArticleById = async (articleId) =>
  authApiClient.get(`/ai/articles/${articleId}`);

export const saveAiArticle = async (payload) =>
  authApiClient.post("/ai/articles/save", payload);

export const updateAiArticle = async (articleId, payload) =>
  authApiClient.patch(`/ai/articles/${articleId}`, payload);
