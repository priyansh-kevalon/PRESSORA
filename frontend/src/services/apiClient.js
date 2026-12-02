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

let cachedCsrfToken = "";
let cachedOrganizationId =
  typeof window !== "undefined"
    ? window.localStorage.getItem("pressora_active_org_id") || ""
    : "";

export const setCachedCsrfToken = (token) => {
  cachedCsrfToken = token || "";
};

export const setActiveOrganizationId = (orgId) => {
  cachedOrganizationId = orgId || "";
  if (typeof window !== "undefined") {
    if (cachedOrganizationId) {
      window.localStorage.setItem("pressora_active_org_id", cachedOrganizationId);
    } else {
      window.localStorage.removeItem("pressora_active_org_id");
    }
  }
};

export const getActiveOrganizationId = () => cachedOrganizationId;

const readCookie = (name) => {
  if (typeof document === "undefined") return "";
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return "";
};

const ensureCsrfToken = async () => {
  const fromCookie = readCookie("pressora_csrf");
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }

  const response = await axios.get("/api/auth/csrf-token", {
    withCredentials: true,
  });
  const token = response?.data?.data?.csrfToken || "";
  cachedCsrfToken = token;
  return token;
};

const attachResponseInterceptor = (instance) => {
  instance.interceptors.response.use(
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
};

const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 10000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

export const authApiClient = axios.create({
  baseURL: "/api",
  timeout: 10000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);

authApiClient.interceptors.request.use(async (config) => {
  const method = (config.method || "get").toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      config.headers["X-CSRF-Token"] = csrfToken;
    }
  }

  if (cachedOrganizationId && !config.headers["X-Organization-Id"]) {
    config.headers["X-Organization-Id"] = cachedOrganizationId;
  }

  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    delete config.headers["Content-Type"];
  }

  return config;
});

attachResponseInterceptor(apiClient);
attachResponseInterceptor(authApiClient);

export default apiClient;
