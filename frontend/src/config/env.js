const trimTrailingSlash = (value = "") => String(value).trim().replace(/\/+$/, "");

const rawBackendOrigin = trimTrailingSlash(
  import.meta.env.VITE_BACKEND_ORIGIN || import.meta.env.VITE_API_ORIGIN || ""
);
const rawApiBaseUrl = String(import.meta.env.VITE_API_BASE_URL || "/api/v1").trim();
const rawAuthApiBaseUrl = String(import.meta.env.VITE_AUTH_API_BASE_URL || "").trim();

const isAbsoluteUrl = (value) => /^https?:\/\//i.test(value);

const resolveBackendOrigin = () => {
  if (rawBackendOrigin) return rawBackendOrigin;
  if (isAbsoluteUrl(rawApiBaseUrl)) {
    try {
      return new URL(rawApiBaseUrl).origin;
    } catch {
      return "";
    }
  }
  if (isAbsoluteUrl(rawAuthApiBaseUrl)) {
    try {
      return new URL(rawAuthApiBaseUrl).origin;
    } catch {
      return "";
    }
  }
  return "";
};

const backendOrigin = resolveBackendOrigin();

const joinOriginAndPath = (origin, path, fallbackPath) => {
  const normalizedPath = `/${String(path || fallbackPath).replace(/^\/+/, "")}`;
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
};

const resolveApiBaseUrl = () => {
  if (isAbsoluteUrl(rawApiBaseUrl)) return trimTrailingSlash(rawApiBaseUrl);
  return joinOriginAndPath(backendOrigin, rawApiBaseUrl || "/api/v1", "/api/v1");
};

const resolveAuthApiBaseUrl = () => {
  if (rawAuthApiBaseUrl) {
    if (isAbsoluteUrl(rawAuthApiBaseUrl)) return trimTrailingSlash(rawAuthApiBaseUrl);
    return joinOriginAndPath(backendOrigin, rawAuthApiBaseUrl, "/api");
  }
  return joinOriginAndPath(backendOrigin, "/api", "/api");
};

const apiBaseUrl = resolveApiBaseUrl();
const authApiBaseUrl = resolveAuthApiBaseUrl();

const env = {
  appName: import.meta.env.VITE_APP_NAME || "PRESSORA",
  backendOrigin,
  apiBaseUrl,
  authApiBaseUrl,
};

export default env;
