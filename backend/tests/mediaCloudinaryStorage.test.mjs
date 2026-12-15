import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Writable } from "node:stream";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import env from "../src/config/env.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import MediaAsset from "../src/models/MediaAsset.js";
import { MEDIA_UPLOAD_DIR } from "../src/middlewares/uploadMiddleware.js";
import {
  isTrustedCloudinaryUrl,
  resolveMediaStorageConfig,
  setCloudinaryClientForTesting,
  uploadMediaImage,
} from "../src/services/mediaStorageService.js";
import { inspectArticleMedia } from "../src/services/verification/mediaVerificationService.js";
import { setUrlFetcherMocksForTesting } from "../src/services/ai/urlFetcher.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_media_cloudinary_test";

const buildMinimalPng = (width = 800, height = 600) => {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrLength = Buffer.from([0x00, 0x00, 0x00, 0x0d]);
  const ihdrType = Buffer.from("IHDR", "ascii");
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 2;
  const crc = Buffer.alloc(4);
  return Buffer.concat([signature, ihdrLength, ihdrType, ihdrData, crc]);
};

const createClient = (baseUrl) => {
  const cookies = new Map();

  const updateCookies = (response) => {
    const setCookies = response.headers.getSetCookie
      ? response.headers.getSetCookie()
      : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) continue;
      const name = pair.slice(0, eqIdx).trim();
      const value = pair.slice(eqIdx + 1).trim();
      if (!value) {
        cookies.delete(name);
      } else {
        cookies.set(name, decodeURIComponent(value));
      }
    }
  };

  const request = async (method, reqPath, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join("; ");
    }

    if (
      !options.skipCsrf &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())
    ) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf && !headers["X-CSRF-Token"]) {
        headers["X-CSRF-Token"] = csrf;
      }
    }

    let requestBody;
    if (options.formData) {
      requestBody = options.formData;
    } else if (body !== null) {
      headers["Content-Type"] = "application/json";
      requestBody = JSON.stringify(body);
    }

    const response = await fetch(`${baseUrl}${reqPath}`, {
      method,
      headers,
      body: requestBody,
      redirect: options.redirect || "follow",
    });

    updateCookies(response);
    const contentType = response.headers.get("content-type") || "";
    const json = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;

    return {
      status: response.status,
      headers: response.headers,
      body: json,
    };
  };

  return {
    cookies,
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

const withMediaEnv = async (patch, fn) => {
  const original = {
    isProduction: env.isProduction,
    media: {
      ...env.media,
      cloudinary: { ...env.media.cloudinary },
    },
  };

  if ("isProduction" in patch) {
    env.isProduction = patch.isProduction;
  }
  if (patch.media) {
    env.media = {
      ...original.media,
      ...patch.media,
      cloudinary: {
        ...original.media.cloudinary,
        ...(patch.media.cloudinary || {}),
      },
    };
  }

  try {
    await fn();
  } finally {
    env.isProduction = original.isProduction;
    env.media = original.media;
  }
};

const createMockCloudinary = ({
  cloudName = "pressora-test-cloud",
  failUpload = false,
  hangUpload = false,
  returnedUrl = null,
} = {}) => {
  const uploaded = [];
  const destroyed = [];

  return {
    uploaded,
    destroyed,
    uploader: {
      upload_stream(options, cb) {
        const chunks = [];
        return new Writable({
          write(chunk, _enc, next) {
            chunks.push(chunk);
            next();
          },
          final(done) {
            if (hangUpload) {
              done();
              return;
            }
            if (failUpload) {
              done();
              cb(new Error("Simulated upstream Cloudinary error"));
              return;
            }
            const buffer = Buffer.concat(chunks);
            const publicId = `${options.folder}/${options.public_id}`;
            const secureUrl =
              returnedUrl ||
              `https://res.cloudinary.com/${cloudName}/image/upload/v1700000000/${publicId}.${options.format}`;
            uploaded.push({ options, size: buffer.length, publicId, secureUrl });
            done();
            cb(null, {
              public_id: publicId,
              secure_url: secureUrl,
              bytes: buffer.length,
            });
          },
        });
      },
      async destroy(publicId, opts) {
        destroyed.push({ publicId, opts });
        return { result: "ok" };
      },
    },
  };
};

let server;
let baseUrl;
let org1;
let org2;
let org1Admin;
let org2Admin;
let org1Article;
const createdUploadFiles = [];

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Article.deleteMany({}),
    MediaAsset.deleteMany({}),
  ]);
};

const registerUser = async (fullName, email, password) => {
  const client = createClient(baseUrl);
  await client.initCsrf();
  const res = await client.request("POST", "/api/auth/register", {
    fullName,
    email,
    password,
    confirmPassword: password,
    acceptTerms: true,
  });
  assert.equal(res.status, 201);
  return { client, user: res.body.data.user };
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  org1Admin = await registerUser(
    "Media Org1 Admin",
    "media.org1@pressora.test",
    "MediaTest@2026!"
  );
  org2Admin = await registerUser(
    "Media Org2 Admin",
    "media.org2@pressora.test",
    "MediaTest@2026!"
  );

  const createOrg1 = await org1Admin.client.request("POST", "/api/organizations", {
    name: "Media Org One",
    slug: "media-org-one",
  });
  assert.equal(createOrg1.status, 201);
  org1 = createOrg1.body.data.organization;

  const createOrg2 = await org2Admin.client.request("POST", "/api/organizations", {
    name: "Media Org Two",
    slug: "media-org-two",
  });
  assert.equal(createOrg2.status, 201);
  org2 = createOrg2.body.data.organization;

  await OrganizationMembership.updateOne(
    { organization: org1._id || org1.id, user: org1Admin.user.id },
    { status: MEMBERSHIP_STATUSES.ACTIVE, role: USER_ROLES.ADMIN }
  );
  await OrganizationMembership.updateOne(
    { organization: org2._id || org2.id, user: org2Admin.user.id },
    { status: MEMBERSHIP_STATUSES.ACTIVE, role: USER_ROLES.ADMIN }
  );

  org1Article = await Article.create({
    organization: org1._id || org1.id,
    author: org1Admin.user.id,
    title: "Cloudinary Verification Test Story",
    summary: "Verifies Cloudinary featured image checks.",
    content: "Detailed article text for media verification integration tests.",
    status: ARTICLE_STATUSES.DRAFT,
  });
});

test.after(async () => {
  setCloudinaryClientForTesting(null);
  setUrlFetcherMocksForTesting({ fetchFn: null, dnsLookupFn: null });
  await clearCollections();
  for (const filename of createdUploadFiles) {
    await fs.unlink(path.join(MEDIA_UPLOAD_DIR, filename)).catch(() => undefined);
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test("mediaCloudinaryStorage — configuration & strict production guard", () => {
  const devDefault = resolveMediaStorageConfig({
    isProduction: false,
    media: { provider: "", cloudinary: {} },
  });
  assert.equal(devDefault.provider, "local");

  // Production without Cloudinary credentials MUST NOT silently fall back to local
  assert.throws(
    () =>
      resolveMediaStorageConfig({
        isProduction: true,
        media: { provider: "", cloudinary: {} },
      }),
    (err) => err.statusCode === 503
  );

  // Explicit local provider in production MUST be rejected
  assert.throws(
    () =>
      resolveMediaStorageConfig({
        isProduction: true,
        media: {
          provider: "local",
          cloudinary: {
            cloudName: "demo",
            apiKey: "key",
            apiSecret: "secret",
          },
        },
      }),
    (err) => err.statusCode === 503
  );

  // Valid production Cloudinary config succeeds
  const prodConfig = resolveMediaStorageConfig({
    isProduction: true,
    media: {
      provider: "cloudinary",
      uploadTimeoutMs: 12000,
      cloudinary: {
        cloudName: "demo-cloud",
        apiKey: "api-key",
        apiSecret: "api-secret",
        folder: "/pressora/",
      },
    },
  });
  assert.equal(prodConfig.provider, "cloudinary");
  assert.equal(prodConfig.folder, "pressora");
  assert.equal(prodConfig.timeoutMs, 12000);
});

test("mediaCloudinaryStorage — isTrustedCloudinaryUrl enforces HTTPS & valid Cloudinary paths", () => {
  assert.equal(
    isTrustedCloudinaryUrl(
      "https://res.cloudinary.com/pressora-test/image/upload/v1700/sample.png"
    ),
    true
  );
  assert.equal(
    isTrustedCloudinaryUrl(
      "https://res.cloudinary.com/pressora-test/image/upload/v1700/sample.png",
      { expectedCloudName: "pressora-test" }
    ),
    true
  );
  assert.equal(
    isTrustedCloudinaryUrl(
      "https://res.cloudinary.com/other-cloud/image/upload/v1700/sample.png",
      { expectedCloudName: "pressora-test" }
    ),
    false
  );
  assert.equal(
    isTrustedCloudinaryUrl(
      "http://res.cloudinary.com/pressora-test/image/upload/v1700/sample.png"
    ),
    false
  );
  assert.equal(
    isTrustedCloudinaryUrl(
      "https://res.cloudinary.com.evil.com/pressora-test/image/upload/sample.png"
    ),
    false
  );
  assert.equal(
    isTrustedCloudinaryUrl("https://evil.example.com/image/upload/sample.png"),
    false
  );
  assert.equal(
    isTrustedCloudinaryUrl(
      "https://res.cloudinary.com/pressora-test/raw/upload/v1700/file.txt"
    ),
    false
  );
  assert.equal(
    isTrustedCloudinaryUrl(
      "https://user:pass@res.cloudinary.com/pressora-test/image/upload/sample.png"
    ),
    false
  );
});

test("mediaCloudinaryStorage — local compatibility, serving, and 404/traversal checks", async () => {
  const pngBuffer = buildMinimalPng(640, 480);
  const formData = new FormData();
  formData.append("image", new Blob([pngBuffer], { type: "image/png" }), "local-test.png");

  const uploadRes = await org1Admin.client.request("POST", "/api/media/upload", null, {
    headers: { "x-organization-id": org1.id },
    formData,
  });

  assert.equal(uploadRes.status, 201);
  assert.equal(uploadRes.body.data.file.storageProvider, "local");
  assert.equal(uploadRes.body.data.asset.storageProvider, "local");
  assert.ok(uploadRes.body.data.file.url.startsWith("/api/media/files/"));
  createdUploadFiles.push(uploadRes.body.data.file.filename);

  // Local image serves cleanly via returned signed URL with private short-lived Cache-Control
  const fetchRes = await fetch(`${baseUrl}${uploadRes.body.data.file.url}`);
  assert.equal(fetchRes.status, 200);
  assert.equal(fetchRes.headers.get("x-content-type-options"), "nosniff");
  assert.equal(fetchRes.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.match(fetchRes.headers.get("cache-control") || "", /^private, max-age=\d+$/);

  // Unauthenticated request to missing UUID fails closed (401), authenticated request returns 404
  const missingUuid = `${crypto.randomUUID()}.png`;
  const anonMissingRes = await fetch(`${baseUrl}/api/media/files/${missingUuid}`);
  assert.equal(anonMissingRes.status, 401);

  const missingRes = await org1Admin.client.request("GET", `/api/media/files/${missingUuid}`);
  assert.equal(missingRes.status, 404);

  // Path traversal / invalid filename returns 400
  const traversalRes = await fetch(`${baseUrl}/api/media/files/not-a-valid-uuid.png`);
  assert.equal(traversalRes.status, 400);
});

test("mediaCloudinaryStorage — Cloudinary upload, organization isolation, RBAC/CSRF, and redirect serving", async () => {
  const mockCloud = createMockCloudinary({ cloudName: "pressora-test-cloud" });
  setCloudinaryClientForTesting(mockCloud);

  const pngBuffer = buildMinimalPng(1000, 700);
  const formData = new FormData();
  formData.append("image", new Blob([pngBuffer], { type: "image/png" }), "cloud-hero.png");

  try {
    await withMediaEnv(
      {
        isProduction: true,
        media: {
          provider: "cloudinary",
          uploadTimeoutMs: 5000,
          cloudinary: {
            cloudName: "pressora-test-cloud",
            apiKey: "test-api-key",
            apiSecret: "test-api-secret",
            folder: "pressora",
          },
        },
      },
      async () => {
        // Unauthenticated blocked (401)
        const unauthClient = createClient(baseUrl);
        const unauthForm = new FormData();
        unauthForm.append("image", new Blob([pngBuffer], { type: "image/png" }), "x.png");
        const unauthRes = await unauthClient.request("POST", "/api/media/upload", null, {
          formData: unauthForm,
        });
        assert.equal(unauthRes.status, 401);

        // Missing CSRF blocked (403)
        const noCsrfForm = new FormData();
        noCsrfForm.append("image", new Blob([pngBuffer], { type: "image/png" }), "x.png");
        const noCsrfRes = await org1Admin.client.request(
          "POST",
          "/api/media/upload",
          null,
          {
            skipCsrf: true,
            headers: { "x-organization-id": org1.id },
            formData: noCsrfForm,
          }
        );
        assert.equal(noCsrfRes.status, 403);

        // Production without Cloudinary credentials returns 503 via HTTP (never silently falls back to local)
        await withMediaEnv(
          {
            isProduction: true,
            media: {
              provider: "",
              cloudinary: { cloudName: "", apiKey: "", apiSecret: "" },
            },
          },
          async () => {
            const unconfForm = new FormData();
            unconfForm.append("image", new Blob([pngBuffer], { type: "image/png" }), "unconf.png");
            const unconfRes = await org1Admin.client.request(
              "POST",
              "/api/media/upload",
              null,
              { headers: { "x-organization-id": org1.id }, formData: unconfForm }
            );
            assert.equal(unconfRes.status, 503);
          }
        );

        // Authenticated upload with CSRF succeeds via mocked Cloudinary
        const uploadRes = await org1Admin.client.request(
          "POST",
          "/api/media/upload",
          null,
          {
            headers: { "x-organization-id": org1.id },
            formData,
          }
        );
        assert.equal(uploadRes.status, 201);
        assert.equal(uploadRes.body.data.file.storageProvider, "cloudinary");
        assert.equal(uploadRes.body.data.asset.storageProvider, "cloudinary");
        assert.ok(
          uploadRes.body.data.file.storageKey.startsWith(
            `pressora/organizations/${org1.id}/media/`
          )
        );
        assert.ok(
          isTrustedCloudinaryUrl(uploadRes.body.data.asset.url, {
            expectedCloudName: "pressora-test-cloud",
          })
        );
        assert.equal(mockCloud.uploaded.length, 1);

        // Organization isolation: Org1 sees asset, Org2 does NOT
        const org1List = await org1Admin.client.request("GET", "/api/media", null, {
          headers: { "x-organization-id": org1.id },
        });
        assert.equal(org1List.status, 200);
        assert.ok(
          org1List.body.data.assets.some(
            (a) => a.filename === uploadRes.body.data.file.filename
          )
        );

        const org2List = await org2Admin.client.request("GET", "/api/media", null, {
          headers: { "x-organization-id": org2.id },
        });
        assert.equal(org2List.status, 200);
        assert.equal(
          org2List.body.data.assets.some(
            (a) => a.filename === uploadRes.body.data.file.filename
          ),
          false
        );

        // Cross-org upload with Org2 user on Org1 header blocked (403)
        const crossForm = new FormData();
        crossForm.append("image", new Blob([pngBuffer], { type: "image/png" }), "x.png");
        const crossRes = await org2Admin.client.request(
          "POST",
          "/api/media/upload",
          null,
          {
            headers: { "x-organization-id": org1.id },
            formData: crossForm,
          }
        );
        assert.equal(crossRes.status, 403);

        // Unauthenticated unsigned legacy redirect request is denied (401); authenticated org member redirects 302
        const anonRedirectRes = await fetch(
          `${baseUrl}/api/media/files/${uploadRes.body.data.file.filename}`,
          { redirect: "manual" }
        );
        assert.equal(anonRedirectRes.status, 401);

        const redirectRes = await fetch(
          `${baseUrl}/api/media/files/${uploadRes.body.data.file.filename}`,
          {
            redirect: "manual",
            headers: {
              Cookie: Array.from(org1Admin.client.cookies.entries())
                .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
                .join("; "),
            },
          }
        );
        assert.equal(redirectRes.status, 302);
        assert.equal(redirectRes.headers.get("location"), uploadRes.body.data.asset.url);
        assert.match(redirectRes.headers.get("cache-control") || "", /^private, max-age=\d+$/);
        assert.equal(
          redirectRes.headers.get("cross-origin-resource-policy"),
          "cross-origin"
        );
      }
    );
  } finally {
    setCloudinaryClientForTesting(null);
  }
});

test("mediaCloudinaryStorage — DB save failure rolls back Cloudinary object; validation enforces MIME, magic bytes & 2MB limit", async () => {
  const mockCloud = createMockCloudinary({ cloudName: "pressora-test-cloud" });
  setCloudinaryClientForTesting(mockCloud);

  const pngBuffer = buildMinimalPng(400, 300);

  try {
    await withMediaEnv(
      {
        media: {
          provider: "cloudinary",
          uploadTimeoutMs: 5000,
          cloudinary: {
            cloudName: "pressora-test-cloud",
            apiKey: "test-api-key",
            apiSecret: "test-api-secret",
            folder: "pressora",
          },
        },
      },
      async () => {
        // 1) Invalid MIME (text/plain / SVG) rejected 400 without calling Cloudinary
        const badMimeForm = new FormData();
        badMimeForm.append(
          "image",
          new Blob(["<svg></svg>"], { type: "image/svg+xml" }),
          "bad.svg"
        );
        const badMimeRes = await org1Admin.client.request(
          "POST",
          "/api/media/upload",
          null,
          { headers: { "x-organization-id": org1.id }, formData: badMimeForm }
        );
        assert.equal(badMimeRes.status, 400);
        assert.equal(mockCloud.uploaded.length, 0);

        // 2) Invalid magic bytes rejected 400 without calling Cloudinary
        const badMagicForm = new FormData();
        badMagicForm.append(
          "image",
          new Blob(["fake-png-contents-not-png"], { type: "image/png" }),
          "spoof.png"
        );
        const badMagicRes = await org1Admin.client.request(
          "POST",
          "/api/media/upload",
          null,
          { headers: { "x-organization-id": org1.id }, formData: badMagicForm }
        );
        assert.equal(badMagicRes.status, 400);
        assert.equal(mockCloud.uploaded.length, 0);

        // 3) Over 2MB upload rejected 400 by Multer without calling Cloudinary
        const hugeBuffer = Buffer.concat([
          pngBuffer,
          Buffer.alloc(2 * 1024 * 1024 + 32, 0x00),
        ]);
        const hugeForm = new FormData();
        hugeForm.append("image", new Blob([hugeBuffer], { type: "image/png" }), "big.png");
        const hugeRes = await org1Admin.client.request(
          "POST",
          "/api/media/upload",
          null,
          { headers: { "x-organization-id": org1.id }, formData: hugeForm }
        );
        assert.equal(hugeRes.status, 400);
        assert.equal(mockCloud.uploaded.length, 0);

        // 4) DB persistence failure cleans up uploaded Cloudinary object
        const originalCreate = MediaAsset.create.bind(MediaAsset);
        MediaAsset.create = async () => {
          throw new Error("Simulated Mongo write error");
        };
        try {
          const rollbackForm = new FormData();
          rollbackForm.append(
            "image",
            new Blob([pngBuffer], { type: "image/png" }),
            "rollback.png"
          );
          const rollbackRes = await org1Admin.client.request(
            "POST",
            "/api/media/upload",
            null,
            { headers: { "x-organization-id": org1.id }, formData: rollbackForm }
          );
          assert.equal(rollbackRes.status, 500);
          assert.equal(mockCloud.uploaded.length, 1);
          assert.equal(mockCloud.destroyed.length, 1);
          assert.equal(
            mockCloud.destroyed[0].publicId,
            mockCloud.uploaded[0].publicId
          );
        } finally {
          MediaAsset.create = originalCreate;
        }
      }
    );

    // 5) Upstream Cloudinary failure returns sanitized 502
    const failingCloud = createMockCloudinary({ failUpload: true });
    setCloudinaryClientForTesting(failingCloud);
    await withMediaEnv(
      {
        media: {
          provider: "cloudinary",
          uploadTimeoutMs: 5000,
          cloudinary: {
            cloudName: "pressora-test-cloud",
            apiKey: "test-api-key",
            apiSecret: "test-api-secret",
          },
        },
      },
      async () => {
        await assert.rejects(
          uploadMediaImage({
            file: {
              mimetype: "image/png",
              size: pngBuffer.length,
              buffer: pngBuffer,
            },
            organizationId: org1.id,
          }),
          (err) => err.statusCode === 502
        );
      }
    );

    // 6) Upload timeout returns sanitized 504
    const hangingCloud = createMockCloudinary({ hangUpload: true });
    setCloudinaryClientForTesting(hangingCloud);
    await withMediaEnv(
      {
        media: {
          provider: "cloudinary",
          uploadTimeoutMs: 100,
          cloudinary: {
            cloudName: "pressora-test-cloud",
            apiKey: "test-api-key",
            apiSecret: "test-api-secret",
          },
        },
      },
      async () => {
        await assert.rejects(
          uploadMediaImage({
            file: {
              mimetype: "image/png",
              size: pngBuffer.length,
              buffer: pngBuffer,
            },
            organizationId: org1.id,
          }),
          (err) => err.statusCode === 504
        );
      }
    );
  } finally {
    setCloudinaryClientForTesting(null);
  }
});

test("mediaCloudinaryStorage — verification service supports trusted Cloudinary URLs and rejects untrusted ones", async () => {
  const pngBuffer = buildMinimalPng(1200, 800);

  await withMediaEnv(
    {
      media: {
        provider: "cloudinary",
        cloudinary: {
          cloudName: "pressora-test-cloud",
          apiKey: "k",
          apiSecret: "s",
        },
      },
    },
    async () => {
      setUrlFetcherMocksForTesting({
        dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
        fetchFn: async () =>
          new Response(pngBuffer, {
            status: 200,
            headers: { "content-type": "image/png" },
          }),
      });

      const validCloudRes = await inspectArticleMedia({
        organizationId: org1.id,
        articleId: org1Article._id,
        userId: org1Admin.user.id,
        membershipRole: USER_ROLES.ADMIN,
        mediaUrlOverride:
          "https://res.cloudinary.com/pressora-test-cloud/image/upload/v1700000000/pressora/sample.png",
      });
      assert.notEqual(validCloudRes.status, "failed");
      assert.equal(validCloudRes.urlReachable, true);
      assert.deepEqual(validCloudRes.dimensions, { width: 1200, height: 800 });

      // Untrusted / HTTP / wrong cloudName Cloudinary URL fails safely
      const httpCloudRes = await inspectArticleMedia({
        organizationId: org1.id,
        articleId: org1Article._id,
        userId: org1Admin.user.id,
        membershipRole: USER_ROLES.ADMIN,
        mediaUrlOverride:
          "http://res.cloudinary.com/pressora-test-cloud/image/upload/v1700000000/pressora/sample.png",
      });
      assert.equal(httpCloudRes.status, "failed");
      assert.equal(httpCloudRes.urlReachable, false);

      const otherCloudRes = await inspectArticleMedia({
        organizationId: org1.id,
        articleId: org1Article._id,
        userId: org1Admin.user.id,
        membershipRole: USER_ROLES.ADMIN,
        mediaUrlOverride:
          "https://res.cloudinary.com/unauthorized-cloud/image/upload/v1700000000/sample.png",
      });
      assert.equal(otherCloudRes.status, "failed");
      assert.equal(otherCloudRes.urlReachable, false);

      const arbitraryHttpRes = await inspectArticleMedia({
        organizationId: org1.id,
        articleId: org1Article._id,
        userId: org1Admin.user.id,
        membershipRole: USER_ROLES.ADMIN,
        mediaUrlOverride: "http://example.com/arbitrary-image.png",
      });
      assert.equal(arbitraryHttpRes.status, "failed");
      assert.equal(arbitraryHttpRes.urlReachable, false);
    }
  );
  setUrlFetcherMocksForTesting({ fetchFn: null, dnsLookupFn: null });
});
