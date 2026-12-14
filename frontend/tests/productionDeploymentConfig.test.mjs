import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const createTestServer = async (define = {}) =>
  createViteServer({
    root: frontendRoot,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    define,
    ssr: { noExternal: ["axios"] },
  });

test("frontend env resolves same-origin defaults", async () => {
  const vite = await createTestServer({
    "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(""),
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1"),
    "import.meta.env.VITE_AUTH_API_BASE_URL": JSON.stringify(""),
  });
  try {
    const env = (await vite.ssrLoadModule("/src/config/env.js?t=same")).default;
    assert.equal(env.apiBaseUrl, "/api/v1");
    assert.equal(env.authApiBaseUrl, "/api");
    assert.equal(env.backendOrigin, "");
  } finally {
    await vite.close();
  }
});

test("frontend env resolves split-origin backend URLs", async () => {
  const vite = await createTestServer({
    "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(
      "https://pressora-backend.onrender.com"
    ),
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1"),
    "import.meta.env.VITE_AUTH_API_BASE_URL": JSON.stringify(""),
  });
  try {
    const env = (await vite.ssrLoadModule("/src/config/env.js?t=split")).default;
    assert.equal(
      env.apiBaseUrl,
      "https://pressora-backend.onrender.com/api/v1"
    );
    assert.equal(
      env.authApiBaseUrl,
      "https://pressora-backend.onrender.com/api"
    );
  } finally {
    await vite.close();
  }
});

test("api clients use configured base URLs, credentials, CSRF bootstrap, and org header", async () => {
  const vite = await createTestServer({
    "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(
      "https://pressora-backend.onrender.com"
    ),
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1"),
    "import.meta.env.VITE_AUTH_API_BASE_URL": JSON.stringify(""),
  });
  try {
    const mod = await vite.ssrLoadModule("/src/services/apiClient.js?t=split");
    const {
      default: apiClient,
      authApiClient,
      resolveCsrfBootstrapUrl,
      setActiveOrganizationId,
      setCachedCsrfToken,
    } = mod;

    assert.equal(
      apiClient.defaults.baseURL,
      "https://pressora-backend.onrender.com/api/v1"
    );
    assert.equal(
      authApiClient.defaults.baseURL,
      "https://pressora-backend.onrender.com/api"
    );
    assert.equal(apiClient.defaults.withCredentials, true);
    assert.equal(authApiClient.defaults.withCredentials, true);
    assert.equal(
      resolveCsrfBootstrapUrl(),
      "https://pressora-backend.onrender.com/api/auth/csrf-token"
    );

    setCachedCsrfToken("csrf-test-token");
    setActiveOrganizationId("org-123");

    const requestInterceptors = authApiClient.interceptors.request.handlers.filter(Boolean);
    assert.ok(requestInterceptors.length > 0);
    const handler = requestInterceptors[0].fulfilled;
    const config = await handler({
      method: "post",
      headers: {},
      data: { hello: "world" },
    });

    assert.equal(config.headers["X-CSRF-Token"], "csrf-test-token");
    assert.equal(config.headers["X-Organization-Id"], "org-123");
  } finally {
    await vite.close();
  }
});
