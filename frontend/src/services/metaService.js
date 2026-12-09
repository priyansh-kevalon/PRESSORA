import { authApiClient } from "./apiClient.js";

export const fetchIndiaStates = async () => {
  return authApiClient.get("/meta/india/states");
};

export const fetchIndiaDistricts = async (stateCode) => {
  return authApiClient.get(`/meta/india/states/${encodeURIComponent(stateCode)}/districts`);
};

export const fetchLanguages = async () => {
  return authApiClient.get("/meta/languages");
};
