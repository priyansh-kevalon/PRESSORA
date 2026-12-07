import { authApiClient } from "./apiClient.js";

export const getMediaAssets = async (params = {}) => {
  return authApiClient.get("/media", { params });
};

export const uploadMediaImage = async (file) => {
  const formData = new FormData();
  formData.append("image", file);

  return authApiClient.post("/media/upload", formData);
};
