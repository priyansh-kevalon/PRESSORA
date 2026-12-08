import { authApiClient } from "./apiClient.js";

export const fetchNewspaperTemplates = async (params = {}) => {
  const response = await authApiClient.get("/templates", { params });
  return response.data?.data?.templates || [];
};

export const fetchNewspaperTemplate = async (templateId) => {
  const response = await authApiClient.get(`/templates/${templateId}`);
  return response.data?.data?.template;
};

export const createNewspaperTemplate = async (payload) => {
  const response = await authApiClient.post("/templates", payload);
  return response.data?.data?.template;
};

export const updateNewspaperTemplate = async (templateId, payload) => {
  const response = await authApiClient.patch(`/templates/${templateId}`, payload);
  return response.data?.data?.template;
};

export const duplicateNewspaperTemplate = async (templateId, payload = {}) => {
  const response = await authApiClient.post(`/templates/${templateId}/duplicate`, payload);
  return response.data?.data?.template;
};

export const deleteNewspaperTemplate = async (templateId) => {
  const response = await authApiClient.delete(`/templates/${templateId}`);
  return response.data?.data;
};
