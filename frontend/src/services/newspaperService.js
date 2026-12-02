import { authApiClient } from "./apiClient.js";

export const fetchNewspapers = async (params = {}) => {
  return authApiClient.get("/newspapers", { params });
};

export const createNewspaper = async (payload) => {
  return authApiClient.post("/newspapers", payload);
};

export const fetchNewspaperDetails = async (newspaperId) => {
  return authApiClient.get(`/newspapers/${newspaperId}`);
};

export const updateNewspaper = async (newspaperId, payload) => {
  return authApiClient.patch(`/newspapers/${newspaperId}`, payload);
};

export const deleteOrArchiveNewspaper = async (
  newspaperId,
  { permanent = false } = {}
) => {
  return authApiClient.delete(`/newspapers/${newspaperId}`, {
    params: permanent ? { permanent: "true" } : undefined,
  });
};

export const fetchNewspaperCategories = async (newspaperId, params = {}) => {
  return authApiClient.get(`/newspapers/${newspaperId}/categories`, { params });
};

export const createNewspaperCategory = async (newspaperId, payload) => {
  return authApiClient.post(`/newspapers/${newspaperId}/categories`, payload);
};

export const updateNewspaperCategory = async (
  newspaperId,
  categoryId,
  payload
) => {
  return authApiClient.patch(
    `/newspapers/${newspaperId}/categories/${categoryId}`,
    payload
  );
};

export const reorderNewspaperCategories = async (
  newspaperId,
  orderedCategoryIds
) => {
  return authApiClient.patch(
    `/newspapers/${newspaperId}/categories/reorder`,
    { orderedCategoryIds }
  );
};

export const deleteNewspaperCategory = async (newspaperId, categoryId) => {
  return authApiClient.delete(
    `/newspapers/${newspaperId}/categories/${categoryId}`
  );
};
