import axios from "axios";
import env from "../config/env.js";

/**
 * Normalized API error for consistent frontend error handling.
 */
export class ApiClientError extends Error {
  constructor(message, statusCode = null, errors = []) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response) {
      const { status, data } = error.response;
      const message =
        data?.message || `Request failed with status code ${status}`;
      return Promise.reject(
        new ApiClientError(message, status, data?.errors || [])
      );
    }

    if (error.request) {
      return Promise.reject(
        new ApiClientError(
          "Unable to reach the PRESSORA backend service.",
          null
        )
      );
    }

    return Promise.reject(new ApiClientError(error.message));
  }
);

export default apiClient;
