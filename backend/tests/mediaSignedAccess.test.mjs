import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import env from "../src/config/env.js";
import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import MediaAsset from "../src/models/MediaAsset.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import { MEDIA_UPLOAD_DIR } from "../src/middlewares/uploadMiddleware.js";
import { signAuthJwt } from "../src/services/tokenService.js";
import {
  createMediaSignature,
  MAX_MEDIA_TTL_SECONDS,
  MIN_MEDIA_TTL_SECONDS,
  signMediaFileUrl,
  signMediaUrlIfManaged,
  stripMediaFileSignature,
  verifyMediaFileSignature,
} from "../src/utils/mediaAccessUrl.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_media_security_test";

const buildMinimalPng = (width = 320, height = 180) => {
  const buf = Buffer.alloc(24);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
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
      if (!value) cookies.delete(name);
      else cookies.set(name, decodeURIComponent(value));
    }
  };

  const request = async (method, urlPath, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join("; ");
    }
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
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

    const response = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: requestBody,
      redirect: options.redirect || "follow",
    });
    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, headers: response.headers, body: json };
  };

  return {
    cookies,
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

const createdFiles = [];
let server;
let baseUrl;

const clearAll = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    MediaAsset.deleteMany({}),
    EditorialActivity.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearAll();
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  for (const filename of createdFiles) {
    await fs.unlink(path.join(MEDIA_UPLOAD_DIR, filename)).catch(() => {});
  }
  await clearAll();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test("1. mediaAccessUrl signs with domain separation, enforces TTL bounds, validates timingSafeEqual, and strips signatures", () => {
  const filename = `${crypto.randomUUID()}.png`;
  const orgId = new mongoose.Types.ObjectId().toString();
  const otherOrgId = new mongoose.Types.ObjectId().toString();
  const now = 1_800_000_000;

  // Domain separation: raw JWT secret HMAC directly over payload must NOT match
  const signedShort = signMediaFileUrl({
    filename,
    organizationId: orgId,
    ttlSeconds: 5, // clamped up to MIN_MEDIA_TTL_SECONDS
    nowSeconds: now,
  });
  const parsedShort = new URL(signedShort, "http://pressora.local");
  const expShort = Number(parsedShort.searchParams.get("exp"));
  assert.equal(expShort - now, MIN_MEDIA_TTL_SECONDS);

  const directJwtHmac = crypto
    .createHmac("sha256", env.jwt.secret)
    .update(`${filename.toLowerCase()}:${orgId.toLowerCase()}:${expShort}`)
    .digest("hex");
  assert.notEqual(parsedShort.searchParams.get("sig"), directJwtHmac);

  // Max TTL clamp check
  const signedLong = signMediaFileUrl({
    filename,
    organizationId: orgId,
    ttlSeconds: 999_999,
    nowSeconds: now,
  });
  const expLong = Number(
    new URL(signedLong, "http://pressora.local").searchParams.get("exp")
  );
  assert.equal(expLong - now, MAX_MEDIA_TTL_SECONDS);

  // Valid signature verification
  const validCheck = verifyMediaFileSignature({
    filename,
    org: orgId,
    exp: expShort,
    sig: parsedShort.searchParams.get("sig"),
    nowSeconds: now + 10,
  });
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.remainingSeconds, MIN_MEDIA_TTL_SECONDS - 10);

  // Expired signature
  assert.equal(
    verifyMediaFileSignature({
      filename,
      org: orgId,
      exp: expShort,
      sig: parsedShort.searchParams.get("sig"),
      nowSeconds: expShort,
    }).valid,
    false
  );

  // Tampered org / filename / signature
  assert.equal(
    verifyMediaFileSignature({
      filename,
      org: otherOrgId,
      exp: expShort,
      sig: parsedShort.searchParams.get("sig"),
      nowSeconds: now + 10,
    }).valid,
    false
  );
  assert.equal(
    verifyMediaFileSignature({
      filename: `${crypto.randomUUID()}.png`,
      org: orgId,
      exp: expShort,
      sig: parsedShort.searchParams.get("sig"),
      nowSeconds: now + 10,
    }).valid,
    false
  );
  const sig = parsedShort.searchParams.get("sig");
  const flippedSig = `${sig.slice(0, -1)}${sig.endsWith("0") ? "1" : "0"}`;
  assert.equal(
    verifyMediaFileSignature({
      filename,
      org: orgId,
      exp: expShort,
      sig: flippedSig,
      nowSeconds: now + 10,
    }).valid,
    false
  );

  // Canonical DB stripping keeps raw path and leaves Cloudinary URLs untouched
  assert.equal(stripMediaFileSignature(signedShort), `/api/media/files/${filename}`);
  assert.equal(
    stripMediaFileSignature(
      "https://res.cloudinary.com/demo/image/upload/v1/sample.png"
    ),
    "https://res.cloudinary.com/demo/image/upload/v1/sample.png"
  );
  assert.equal(
    signMediaUrlIfManaged(
      "https://res.cloudinary.com/demo/image/upload/v1/sample.png",
      orgId
    ),
    "https://res.cloudinary.com/demo/image/upload/v1/sample.png"
  );
});

test("2. GET /api/media/files/:filename enforces signed URLs, tenant ownership, active membership, orphan rejection, and private Cache-Control", async () => {
  const password = "Pressora!2026User";

  const registerAndOrg = async (name, email, orgName) => {
    const client = createClient(baseUrl);
    await client.initCsrf();
    const reg = await client.request("POST", "/api/auth/register", {
      fullName: name,
      email,
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(reg.status, 201);
    const orgRes = await client.request("POST", "/api/organizations", { name: orgName });
    assert.equal(orgRes.status, 201);
    return { client, user: reg.body.data.user, org: orgRes.body.data.organization };
  };

  const tenantA = await registerAndOrg("Alpha Admin", "alpha@pressora.org", "Alpha Press");
  const tenantB = await registerAndOrg("Beta Admin", "beta@pressora.org", "Beta Press");

  // Upload local PNG into Tenant A
  const form = new FormData();
  form.append("image", new Blob([buildMinimalPng()], { type: "image/png" }), "alpha.png");
  const uploadRes = await tenantA.client.request("POST", "/api/media/upload", null, {
    headers: { "x-organization-id": tenantA.org.id },
    formData: form,
  });
  assert.equal(uploadRes.status, 201);
  const { filename, url: signedUrl } = uploadRes.body.data.file;
  createdFiles.push(filename);

  // Stored DB record remains canonical without signature query params
  const dbAsset = await MediaAsset.findOne({ filename }).lean();
  assert.equal(dbAsset.url, `/api/media/files/${filename}`);

  // GET /api/media list dynamically returns signed URLs
  const listRes = await tenantA.client.request("GET", "/api/media", null, {
    headers: { "x-organization-id": tenantA.org.id },
  });
  assert.equal(listRes.status, 200);
  assert.match(listRes.body.data.assets[0].url, /\?org=.*&exp=.*&sig=/);

  // 1) Unsigned unauthenticated request denied (401)
  const anonUnsigned = await fetch(`${baseUrl}/api/media/files/${filename}`);
  assert.equal(anonUnsigned.status, 401);

  // 2) Valid signed URL succeeds without cookies (split-origin <img> compatibility) and respects private cache cap <= 300s
  const anonSigned = await fetch(`${baseUrl}${signedUrl}`);
  assert.equal(anonSigned.status, 200);
  const cc = anonSigned.headers.get("cache-control") || "";
  assert.match(cc, /^private, max-age=\d+$/);
  const maxAge = Number(cc.split("=")[1]);
  assert.ok(maxAge > 0 && maxAge <= 300);

  // Short-TTL remaining cap: 90s remaining => max-age <= 90
  const shortSigned = signMediaFileUrl({
    filename,
    organizationId: tenantA.org.id,
    ttlSeconds: 90,
  });
  const shortFetch = await fetch(`${baseUrl}${shortSigned}`);
  assert.equal(shortFetch.status, 200);
  const shortMaxAge = Number(
    (shortFetch.headers.get("cache-control") || "").split("=")[1]
  );
  assert.ok(shortMaxAge > 0 && shortMaxAge <= 90);

  // 3) Expired signed URL rejected (403)
  const expiredExp = Math.floor(Date.now() / 1000) - 30;
  const expiredSig = createMediaSignature({
    filename,
    organizationId: tenantA.org.id,
    exp: expiredExp,
  });
  const expiredRes = await fetch(
    `${baseUrl}/api/media/files/${filename}?org=${tenantA.org.id}&exp=${expiredExp}&sig=${expiredSig}`
  );
  assert.equal(expiredRes.status, 403);

  // 4) Tampered signature & cross-org signature rejected (403)
  const crossOrgSigned = signMediaFileUrl({
    filename,
    organizationId: tenantB.org.id,
  });
  assert.equal((await fetch(`${baseUrl}${crossOrgSigned}`)).status, 403);
  const tamperedChar = signedUrl.endsWith("f") ? "e" : "f";
  const tamperedSignedUrl = `${signedUrl.slice(0, -1)}${tamperedChar}`;
  assert.equal(
    (await fetch(`${baseUrl}${tamperedSignedUrl}`)).status,
    403
  );

  // 5) Authenticated owner (cookie + Bearer) succeeds on unsigned path
  const ownerAuthed = await tenantA.client.request("GET", `/api/media/files/${filename}`);
  assert.equal(ownerAuthed.status, 200);
  assert.match(ownerAuthed.headers.get("cache-control") || "", /^private, max-age=300$/);

  const ownerUser = await User.findById(tenantA.user.id);
  const bearerToken = signAuthJwt(ownerUser, false);
  const ownerBearer = await fetch(`${baseUrl}/api/media/files/${filename}`, {
    headers: { Authorization: `Bearer ${bearerToken}` },
  });
  assert.equal(ownerBearer.status, 200);

  // 6) Foreign organization authenticated member rejected (403)
  const foreignAuthed = await tenantB.client.request("GET", `/api/media/files/${filename}`);
  assert.equal(foreignAuthed.status, 403);

  // 7) Revoked / suspended membership rejected (403)
  await OrganizationMembership.updateOne(
    { organization: tenantA.org.id, user: tenantA.user.id },
    { $set: { status: MEMBERSHIP_STATUSES.SUSPENDED } }
  );
  const revokedRes = await tenantA.client.request("GET", `/api/media/files/${filename}`);
  assert.equal(revokedRes.status, 403);
  await OrganizationMembership.updateOne(
    { organization: tenantA.org.id, user: tenantA.user.id },
    { $set: { status: MEMBERSHIP_STATUSES.ACTIVE } }
  );

  // 8) Orphan local file on disk without MediaAsset record is denied (404 even with signature/auth)
  const orphanFilename = `${crypto.randomUUID()}.png`;
  await fs.mkdir(MEDIA_UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(MEDIA_UPLOAD_DIR, orphanFilename), buildMinimalPng());
  createdFiles.push(orphanFilename);

  const orphanAuthed = await tenantA.client.request(
    "GET",
    `/api/media/files/${orphanFilename}`
  );
  assert.equal(orphanAuthed.status, 404);
  const orphanSigned = signMediaFileUrl({
    filename: orphanFilename,
    organizationId: tenantA.org.id,
  });
  assert.equal((await fetch(`${baseUrl}${orphanSigned}`)).status, 404);

  // 9) Cloudinary legacy redirect authorization (protects redirect trigger, not public CDN URL itself)
  const legacyCloudFilename = `${crypto.randomUUID()}.png`;
  await MediaAsset.create({
    organization: tenantA.org.id,
    filename: legacyCloudFilename,
    originalName: "legacy-cloud.png",
    mimeType: "image/png",
    size: 1234,
    url: `https://res.cloudinary.com/pressora-demo/image/upload/v1/pressora/organizations/${tenantA.org.id}/media/${legacyCloudFilename}`,
    storageProvider: "cloudinary",
    storageKey: `pressora/organizations/${tenantA.org.id}/media/${legacyCloudFilename}`,
    uploadedBy: tenantA.user.id,
  });

  // Unsigned anonymous blocked (401), Tenant B blocked (403), Tenant B signature blocked (403)
  assert.equal(
    (await fetch(`${baseUrl}/api/media/files/${legacyCloudFilename}`, { redirect: "manual" })).status,
    401
  );
  assert.equal(
    (
      await tenantB.client.request("GET", `/api/media/files/${legacyCloudFilename}`, null, {
        redirect: "manual",
      })
    ).status,
    403
  );
  const badCloudSig = signMediaFileUrl({
    filename: legacyCloudFilename,
    organizationId: tenantB.org.id,
  });
  assert.equal(
    (await fetch(`${baseUrl}${badCloudSig}`, { redirect: "manual" })).status,
    403
  );

  // Signed Tenant A URL authorizes 302 redirect with private Cache-Control
  const goodCloudSig = signMediaFileUrl({
    filename: legacyCloudFilename,
    organizationId: tenantA.org.id,
  });
  const goodCloudRedirect = await fetch(`${baseUrl}${goodCloudSig}`, {
    redirect: "manual",
  });
  assert.equal(goodCloudRedirect.status, 302);
  assert.match(goodCloudRedirect.headers.get("cache-control") || "", /^private, max-age=\d+$/);
});
