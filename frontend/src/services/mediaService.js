import { authApiClient } from "./apiClient.js";

export const uploadMediaImage = async (file) => {
  const formData = new FormData();
  formData.append("image", file);
  return authApiClient.post("/media/upload", formData);
};
