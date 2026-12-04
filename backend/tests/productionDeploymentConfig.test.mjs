import test from "node:test";
import assert from "node:assert/strict";
import env from "../src/config/env.js";
import createApp from "../src/app.js";
import {
  getAuthCookieOptions,
  getClearCookieOptions,
  getCsrfCookieOptions,
} from "../src/services/tokenService.js";

const withEnv = async (patch, fn) => {
  const original = {
    isProduction: env.isProduction,
    trustProxy: env.trustProxy,
    clientOrigin: env.clientOrigin,
    frontendUrl: env.frontendUrl,
    cookie: { ...env.cookie },
  };

  Object.assign(env, patch);
  if (patch.cookie) {
    env.cookie = { ...original.cookie, ...patch.cookie };
  }

  try {
    await fn();
  } finally {
    env.isProduction = original.isProduction;
    env.trustProxy = original.trustProxy;
    env.clientOrigin = original.clientOrigin;
    env.frontendUrl = original.frontendUrl;
    env.cookie = original.cookie;
  }
};

const listen = (app) =>
  new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });

const close = (server) =>
  new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });

test("cookie config uses secure lax defaults for same-origin production-safe mode", async () => {
  await withEnv(
    { isProduction: true, cookie: { sameSite: "lax", secure: true } },
    async () => {
      const auth = getAuthCookieOptions(false);
      const clear = getClearCookieOptions();
      const csrf = getCsrfCookieOptions();

      assert.equal(auth.httpOnly, true);
      assert.equal(auth.secure, true);
      assert.equal(auth.sameSite, "lax");
      assert.equal(clear.secure, true);
      assert.equal(clear.sameSite, "lax");
      assert.equal(csrf.httpOnly, false);
      assert.equal(csrf.secure, true);
      assert.equal(csrf.sameSite, "lax");
    }
  );
});

test("cookie config supports cross-origin SameSite=None with Secure", async () => {
  await withEnv(
    { isProduction: true, cookie: { sameSite: "none", secure: true } },
    async () => {
      const auth = getAuthCookieOptions(true);
      const csrf = getCsrfCookieOptions();
      assert.equal(auth.sameSite, "none");
      assert.equal(auth.secure, true);
      assert.equal(csrf.sameSite, "none");
      assert.equal(csrf.secure, true);
    }
  );
});

test("CORS allows configured origin and rejects unauthorized origin", async () => {
  await withEnv(
    {
      isProduction: true,
      trustProxy: 1,
      clientOrigin: "https://frontend.example.com",
      frontendUrl: "https://frontend.example.com",
    },
    async () => {
      const app = createApp();
      const { server, baseUrl } = await listen(app);
      try {
        const allowed = await fetch(`${baseUrl}/`, {
          headers: { Origin: "https://frontend.example.com" },
        });
        assert.equal(allowed.status, 200);
        assert.equal(
          allowed.headers.get("access-control-allow-origin"),
          "https://frontend.example.com"
        );
        assert.equal(
          allowed.headers.get("access-control-allow-credentials"),
          "true"
        );

        const rejected = await fetch(`${baseUrl}/`, {
          headers: { Origin: "https://evil.example.com" },
        });
        assert.ok(rejected.status >= 400);
        assert.notEqual(
          rejected.headers.get("access-control-allow-origin"),
          "https://evil.example.com"
        );
        const body = await rejected.json();
        assert.equal(body.success, false);
      } finally {
        await close(server);
      }
    }
  );
});

test("trust proxy is configured and forwarded client IP is respected", async () => {
  await withEnv(
    {
      isProduction: false,
      trustProxy: 1,
      clientOrigin: "http://localhost:5173",
      frontendUrl: "http://localhost:5173",
    },
    async () => {
      const app = createApp();
      assert.equal(app.get("trust proxy"), 1);

      const probeApp = (await import("express")).default();
      probeApp.set("trust proxy", env.trustProxy);
      probeApp.get("/__test-ip", (req, res) => {
        res.json({ ip: req.ip });
      });

      const { server, baseUrl } = await listen(probeApp);
      try {
        const res = await fetch(`${baseUrl}/__test-ip`, {
          headers: { "X-Forwarded-For": "203.0.113.10" },
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.ip, "203.0.113.10");
      } finally {
        await close(server);
      }
    }
  );
});

test("public contact endpoint validates input and accepts enquiry without SMTP", async () => {
  await withEnv(
    {
      isProduction: false,
      trustProxy: 1,
      clientOrigin: "http://localhost:5173",
      frontendUrl: "http://localhost:5173",
      cookie: { sameSite: "lax", secure: false },
    },
    async () => {
      const app = createApp();
      const { server, baseUrl } = await listen(app);
      try {
        const bad = await fetch(`${baseUrl}/api/v1/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enquiryType: "general", email: "bad" }),
        });
        assert.equal(bad.status, 400);

        const ok = await fetch(`${baseUrl}/api/v1/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enquiryType: "general",
            fullName: "Test User",
            email: "test@example.com",
            subject: "Integration check",
            message: "This is a valid contact message for integration testing.",
          }),
        });
        assert.equal(ok.status, 200);
        const body = await ok.json();
        assert.equal(body.success, true);
        assert.equal(body.data.accepted, true);
      } finally {
        await close(server);
      }
    }
  );
});
