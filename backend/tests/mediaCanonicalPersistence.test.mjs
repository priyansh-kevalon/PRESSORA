import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import Edition from "../src/models/Edition.js";
import MediaAsset from "../src/models/MediaAsset.js";
import Newspaper from "../src/models/Newspaper.js";
import NewspaperPage from "../src/models/NewspaperPage.js";
import NewspaperTemplate from "../src/models/NewspaperTemplate.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import User, { USER_ROLES } from "../src/models/User.js";
import VerificationReport from "../src/models/VerificationReport.js";
import { MEDIA_UPLOAD_DIR } from "../src/middlewares/uploadMiddleware.js";
import { inspectArticleMedia } from "../src/services/verification/mediaVerificationService.js";
import { signMediaFileUrl } from "../src/utils/mediaAccessUrl.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_media_phase2a_test";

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
    });
    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, headers: response.headers, body: json };
  };

  return {
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

const uploadTestPng = async (client, orgId, filename = "photo.png") => {
  const formData = new FormData();
  formData.append(
    "image",
    new Blob([buildMinimalPng()], { type: "image/png" }),
    filename
  );
  const res = await client.request("POST", "/api/media/upload", null, {
    formData,
    headers: { "x-organization-id": orgId },
  });
  assert.equal(res.status, 201);
  return {
    signedUrl: res.body.data.file.url,
    filename: res.body.data.file.filename,
    canonicalUrl: `/api/media/files/${res.body.data.file.filename}`,
  };
};

const tempFiles = [];
let server;
let baseUrl;
let adminA;
let adminB;
let orgAId;
let orgBId;
let mediaA1;
let mediaA2;
let mediaB1;
const cloudinaryUrl =
  "https://res.cloudinary.com/demo/image/upload/v1700000000/pressora/canonical-check.png";

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    MediaAsset.deleteMany({}),
    Newspaper.deleteMany({}),
    Edition.deleteMany({}),
    NewspaperPage.deleteMany({}),
    NewspaperTemplate.deleteMany({}),
    Article.deleteMany({}),
    VerificationReport.deleteMany({}),
  ]);

  const app = createApp();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  adminA = createClient(baseUrl);
  await adminA.initCsrf();
  await adminA.request("POST", "/api/auth/register", {
    fullName: "Phase2A OrgA Admin",
    email: "p2a-orga@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });
  const orgARes = await adminA.request("POST", "/api/organizations", {
    name: "Phase2A Newsroom A",
    slug: "phase2a-newsroom-a",
  });
  orgAId = orgARes.body.data.organization.id;

  adminB = createClient(baseUrl);
  await adminB.initCsrf();
  await adminB.request("POST", "/api/auth/register", {
    fullName: "Phase2A OrgB Admin",
    email: "p2a-orgb@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });
  const orgBRes = await adminB.request("POST", "/api/organizations", {
    name: "Phase2A Newsroom B",
    slug: "phase2a-newsroom-b",
  });
  orgBId = orgBRes.body.data.organization.id;

  mediaA1 = await uploadTestPng(adminA, orgAId, "a1.png");
  mediaA2 = await uploadTestPng(adminA, orgAId, "a2.png");
  mediaB1 = await uploadTestPng(adminB, orgBId, "b1.png");

  for (const m of [mediaA1, mediaA2, mediaB1]) {
    tempFiles.push(path.join(MEDIA_UPLOAD_DIR, m.filename));
  }
});

test.after(async () => {
  for (const filePath of tempFiles) {
    await fs.unlink(filePath).catch(() => {});
  }
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("1. Article, Dashboard Article, and AI Article write paths strip media signatures before MongoDB save", async () => {
  const headers = { "x-organization-id": orgAId };

  // Workflow Article create
  const createRes = await adminA.request(
    "POST",
    "/api/articles",
    {
      title: "Canonical Article Create Test",
      summary: "Summary text",
      content: "Full article content body.",
      featuredImage: { url: mediaA1.signedUrl, caption: "Cap", altText: "Alt" },
    },
    { headers }
  );
  assert.equal(createRes.status, 201);
  const articleId = createRes.body.data.article.id;
  let stored = await Article.findById(articleId).lean();
  assert.equal(stored.featuredImage.url, mediaA1.canonicalUrl);

  // Workflow Article update with absolute origin + signature
  const patchRes = await adminA.request(
    "PATCH",
    `/api/articles/${articleId}`,
    {
      featuredImage: {
        url: `${baseUrl}${mediaA2.signedUrl}`,
        caption: "Updated",
      },
    },
    { headers }
  );
  assert.equal(patchRes.status, 200);
  stored = await Article.findById(articleId).lean();
  assert.equal(stored.featuredImage.url, mediaA2.canonicalUrl);

  // Dashboard Article create preserves Cloudinary URL unchanged
  const dashRes = await adminA.request(
    "POST",
    "/api/dashboard/articles",
    {
      title: "Dashboard Cloudinary Article",
      summary: "Summary text",
      content: "Dashboard article content.",
      featuredImage: { url: cloudinaryUrl },
    },
    { headers }
  );
  assert.equal(dashRes.status, 201);
  const storedDash = await Article.findById(dashRes.body.data.article.id).lean();
  assert.equal(storedDash.featuredImage.url, cloudinaryUrl);

  // AI Article save & update
  const aiSaveRes = await adminA.request(
    "POST",
    "/api/ai/articles/save",
    {
      title: "AI Canonical Save Test",
      summary: "AI summary",
      content: "AI generated verified news copy.",
      featuredImage: { url: mediaA1.signedUrl, caption: "AI Pic" },
    },
    { headers }
  );
  assert.equal(aiSaveRes.status, 201);
  const aiArticleId = aiSaveRes.body.data.article.id;
  let storedAi = await Article.findById(aiArticleId).lean();
  assert.equal(storedAi.featuredImage.url, mediaA1.canonicalUrl);

  const aiPatchRes = await adminA.request(
    "PATCH",
    `/api/ai/articles/${aiArticleId}`,
    {
      expectedVersion: aiSaveRes.body.data.article.workflowVersion,
      featuredImage: { url: mediaA2.signedUrl },
    },
    { headers }
  );
  assert.equal(aiPatchRes.status, 200);
  storedAi = await Article.findById(aiArticleId).lean();
  assert.equal(storedAi.featuredImage.url, mediaA2.canonicalUrl);
});

test("2. Newspaper, NewspaperPage, NewspaperTemplate, and Organization write paths persist canonical URLs and keep Cloudinary untouched", async () => {
  const headers = { "x-organization-id": orgAId };

  // Organization create & update
  const newOrgRes = await adminA.request("POST", "/api/organizations", {
    name: "Phase2A Brand Org",
    slug: "phase2a-brand-org",
    logo: mediaA1.signedUrl,
  });
  assert.equal(newOrgRes.status, 201);
  const brandOrgId = newOrgRes.body.data.organization.id;
  let storedOrg = await Organization.findById(brandOrgId).lean();
  assert.equal(storedOrg.logo, mediaA1.canonicalUrl);

  const orgPatchRes = await adminA.request(
    "PATCH",
    `/api/organizations/${brandOrgId}`,
    { logo: cloudinaryUrl },
    { headers: { "x-organization-id": brandOrgId } }
  );
  assert.equal(orgPatchRes.status, 200);
  storedOrg = await Organization.findById(brandOrgId).lean();
  assert.equal(storedOrg.logo, cloudinaryUrl);

  // Newspaper create & update
  const npRes = await adminA.request(
    "POST",
    "/api/newspapers",
    {
      name: "Phase2A Daily",
      slug: "phase2a-daily",
      logo: mediaA1.signedUrl,
      coverImage: mediaA2.signedUrl,
      language: "English",
      timezone: "UTC",
    },
    { headers }
  );
  assert.equal(npRes.status, 201);
  const newspaperId = npRes.body.data.newspaper.id;
  let storedNp = await Newspaper.findById(newspaperId).lean();
  assert.equal(storedNp.logo, mediaA1.canonicalUrl);
  assert.equal(storedNp.coverImage, mediaA2.canonicalUrl);

  const npPatchRes = await adminA.request(
    "PATCH",
    `/api/newspapers/${newspaperId}`,
    { logo: mediaA2.signedUrl, coverImage: cloudinaryUrl },
    { headers }
  );
  assert.equal(npPatchRes.status, 200);
  storedNp = await Newspaper.findById(newspaperId).lean();
  assert.equal(storedNp.logo, mediaA2.canonicalUrl);
  assert.equal(storedNp.coverImage, cloudinaryUrl);

  // Edition & NewspaperPage create & update
  const edRes = await adminA.request(
    "POST",
    "/api/editions",
    {
      newspaperId,
      name: "Morning Edition",
      editionCode: "P2A-001",
      publicationDate: "2026-12-15T06:00:00.000Z",
      language: "English",
      timezone: "UTC",
    },
    { headers }
  );
  assert.equal(edRes.status, 201);
  const editionId = edRes.body.data.edition.id;

  const pagePayload = {
    pageNumber: 1,
    name: "Page 1",
    elements: [
      {
        type: "image",
        position: { x: 10, y: 10, width: 40, height: 30 },
        image: { url: mediaA1.signedUrl, caption: "Local signed" },
      },
      {
        type: "image",
        position: { x: 55, y: 10, width: 35, height: 30 },
        image: { url: cloudinaryUrl, caption: "Cloud" },
      },
    ],
  };
  const pageCreateRes = await adminA.request(
    "POST",
    `/api/editions/${editionId}/pages`,
    pagePayload,
    { headers }
  );
  assert.equal(pageCreateRes.status, 201);
  // Caller payload remains unmutated
  assert.equal(pagePayload.elements[0].image.url, mediaA1.signedUrl);
  const pageId = pageCreateRes.body.data._id;
  let storedPage = await NewspaperPage.findById(pageId).lean();
  assert.equal(storedPage.elements[0].image.url, mediaA1.canonicalUrl);
  assert.equal(storedPage.elements[1].image.url, cloudinaryUrl);

  const pagePatchRes = await adminA.request(
    "PATCH",
    `/api/editions/${editionId}/pages/${pageId}`,
    {
      elements: [
        {
          type: "image",
          position: { x: 15, y: 15, width: 40, height: 30 },
          image: { url: mediaA2.signedUrl, caption: "Updated local signed" },
        },
      ],
    },
    { headers }
  );
  assert.equal(pagePatchRes.status, 200);
  storedPage = await NewspaperPage.findById(pageId).lean();
  assert.equal(storedPage.elements[0].image.url, mediaA2.canonicalUrl);

  // NewspaperTemplate create, update, duplicate
  const tplCreateRes = await adminA.request(
    "POST",
    "/api/templates",
    {
      name: "Phase2A Template",
      elements: [
        {
          type: "image",
          position: { x: 5, y: 5, width: 45, height: 35 },
          image: { url: mediaA1.signedUrl, altText: "Hero" },
        },
      ],
    },
    { headers }
  );
  assert.equal(tplCreateRes.status, 201);
  const templateId = tplCreateRes.body.data.template._id;
  let storedTpl = await NewspaperTemplate.findById(templateId).lean();
  assert.equal(storedTpl.elements[0].image.url, mediaA1.canonicalUrl);

  const tplPatchRes = await adminA.request(
    "PATCH",
    `/api/templates/${templateId}`,
    {
      elements: [
        {
          type: "image",
          position: { x: 5, y: 5, width: 45, height: 35 },
          image: { url: mediaA2.signedUrl, altText: "Hero 2" },
        },
        {
          type: "image",
          position: { x: 55, y: 5, width: 35, height: 35 },
          image: { url: cloudinaryUrl, altText: "Cloud Hero" },
        },
      ],
    },
    { headers }
  );
  assert.equal(tplPatchRes.status, 200);
  storedTpl = await NewspaperTemplate.findById(templateId).lean();
  assert.equal(storedTpl.elements[0].image.url, mediaA2.canonicalUrl);
  assert.equal(storedTpl.elements[1].image.url, cloudinaryUrl);

  // Even if an existing template somehow holds a signed URL, duplicate strips it cleanly
  await NewspaperTemplate.updateOne(
    { _id: templateId },
    { $set: { "elements.0.image.url": mediaA1.signedUrl } }
  );
  const dupRes = await adminA.request(
    "POST",
    `/api/templates/${templateId}/duplicate`,
    { name: "Phase2A Template Copy" },
    { headers }
  );
  assert.equal(dupRes.status, 201);
  const storedDup = await NewspaperTemplate.findById(
    dupRes.body.data.template._id
  ).lean();
  assert.equal(storedDup.elements[0].image.url, mediaA1.canonicalUrl);
  assert.equal(storedDup.elements[1].image.url, cloudinaryUrl);
});

test("3. User profile update strips own active-org media signature and rejects cross-org or unauthorized media references with 403", async () => {
  // Own active-org signed URL succeeds and stores canonically
  const ownOkRes = await adminA.request("PATCH", "/api/users/me/profile", {
    profileImage: mediaA1.signedUrl,
    jobTitle: "Chief Editor",
  });
  assert.equal(ownOkRes.status, 200);
  let storedUser = await User.findOne({ email: "p2a-orga@pressora.test" }).lean();
  assert.equal(storedUser.profileImage, mediaA1.canonicalUrl);

  // Cross-org media reference (signed or canonical) rejected with 403
  const crossSignedRes = await adminA.request("PATCH", "/api/users/me/profile", {
    profileImage: mediaB1.signedUrl,
  });
  assert.equal(crossSignedRes.status, 403);

  const crossCanonicalRes = await adminA.request(
    "PATCH",
    "/api/users/me/profile",
    { profileImage: mediaB1.canonicalUrl }
  );
  assert.equal(crossCanonicalRes.status, 403);

  // Non-existent MediaAsset UUID rejected with 403
  const nonexistentRes = await adminA.request("PATCH", "/api/users/me/profile", {
    profileImage: `/api/media/files/${crypto.randomUUID()}.png`,
  });
  assert.equal(nonexistentRes.status, 403);

  // Malformed /api/media/files/... path rejected with 403
  const malformedRes = await adminA.request("PATCH", "/api/users/me/profile", {
    profileImage: "/api/media/files/../../package.json",
  });
  assert.equal(malformedRes.status, 403);

  // Suspended membership in OrgB cannot use OrgB's asset
  const orgBRecord = await Organization.findById(orgBId);
  const suspendedMem = await OrganizationMembership.create({
    user: storedUser._id,
    organization: orgBRecord._id,
    role: USER_ROLES.JOURNALIST,
    status: MEMBERSHIP_STATUSES.SUSPENDED,
  });
  const suspendedRes = await adminA.request("PATCH", "/api/users/me/profile", {
    profileImage: mediaB1.canonicalUrl,
  });
  assert.equal(suspendedRes.status, 403);
  await OrganizationMembership.deleteOne({ _id: suspendedMem._id });

  // Previous profileImage remains intact after 403 rejections
  storedUser = await User.findById(storedUser._id).lean();
  assert.equal(storedUser.profileImage, mediaA1.canonicalUrl);

  // External Cloudinary URL and clearing remain compatible
  const cloudProfileRes = await adminA.request("PATCH", "/api/users/me/profile", {
    profileImage: cloudinaryUrl,
  });
  assert.equal(cloudProfileRes.status, 200);
  storedUser = await User.findById(storedUser._id).lean();
  assert.equal(storedUser.profileImage, cloudinaryUrl);

  // Validation rules remain enforced
  const validationRes = await adminA.request("PATCH", "/api/users/me/profile", {
    role: USER_ROLES.ADMIN,
  });
  assert.equal(validationRes.status, 400);
});

test("4. Verification accepts both canonical and signed local media URLs, rejects tampering, and saves canonical URLs in VerificationReport", async () => {
  const adminUser = await User.findOne({ email: "p2a-orga@pressora.test" });

  // Force-seed an article carrying an already-signed local URL (legacy pre-2A edge case)
  const article = await Article.create({
    organization: orgAId,
    author: adminUser._id,
    title: "Verification Signed Media Article",
    section: "General",
    summary: "Summary",
    content: "Verified copy",
    status: ARTICLE_STATUSES.SUBMITTED,
    featuredImage: {
      url: mediaA1.signedUrl,
      caption: "Signed photo caption",
      altText: "Signed photo alt",
    },
  });

  const report = await VerificationReport.create({
    organization: orgAId,
    article: article._id,
    triggeredBy: adminUser._id,
    articleSnapshotHash: "snapshot-hash-1",
    articleVersion: 0,
  });

  // 4a. Signed local media URL inspects cleanly and stores canonical URL in VerificationReport
  const signedInspection = await inspectArticleMedia({
    organizationId: orgAId,
    articleId: article._id,
    userId: adminUser._id,
    membershipRole: USER_ROLES.ADMIN,
    reportId: report._id,
  });
  assert.equal(signedInspection.urlReachable, true);
  assert.equal(signedInspection.imageUrl, mediaA1.canonicalUrl);
  assert.deepEqual(signedInspection.dimensions, { width: 320, height: 180 });

  let savedReport = await VerificationReport.findById(report._id).lean();
  assert.equal(savedReport.mediaVerificationSummary.imageUrl, mediaA1.canonicalUrl);

  // 4b. Unsigned canonical local media URL remains compatible
  const unsignedDiskUuid = `${crypto.randomUUID()}.png`;
  const unsignedDiskPath = path.join(MEDIA_UPLOAD_DIR, unsignedDiskUuid);
  tempFiles.push(unsignedDiskPath);
  await fs.writeFile(unsignedDiskPath, buildMinimalPng(640, 360));

  const canonicalInspection = await inspectArticleMedia({
    organizationId: orgAId,
    articleId: article._id,
    userId: adminUser._id,
    membershipRole: USER_ROLES.ADMIN,
    mediaUrlOverride: `/api/media/files/${unsignedDiskUuid}`,
    reportId: report._id,
  });
  assert.equal(canonicalInspection.urlReachable, true);
  assert.equal(
    canonicalInspection.imageUrl,
    `/api/media/files/${unsignedDiskUuid}`
  );

  // 4c. Missing signed media file fails cleanly AND stores canonical URL without query params
  const missingUuid = `${crypto.randomUUID()}.png`;
  const missingSignedUrl = signMediaFileUrl({
    filename: missingUuid,
    organizationId: orgAId,
  });
  const missingInspection = await inspectArticleMedia({
    organizationId: orgAId,
    articleId: article._id,
    userId: adminUser._id,
    membershipRole: USER_ROLES.ADMIN,
    mediaUrlOverride: missingSignedUrl,
    reportId: report._id,
  });
  assert.equal(missingInspection.status, "failed");
  assert.equal(missingInspection.urlReachable, false);
  assert.equal(missingInspection.imageUrl, `/api/media/files/${missingUuid}`);

  savedReport = await VerificationReport.findById(report._id).lean();
  assert.equal(
    savedReport.mediaVerificationSummary.imageUrl,
    `/api/media/files/${missingUuid}`
  );

  // 4d. Unexpected query tampering and path traversal still fail
  const queryTampered = await inspectArticleMedia({
    organizationId: orgAId,
    articleId: article._id,
    userId: adminUser._id,
    membershipRole: USER_ROLES.ADMIN,
    mediaUrlOverride: `${mediaA1.signedUrl}&extra=1`,
  });
  assert.equal(queryTampered.status, "failed");

  const traversal = await inspectArticleMedia({
    organizationId: orgAId,
    articleId: article._id,
    userId: adminUser._id,
    membershipRole: USER_ROLES.ADMIN,
    mediaUrlOverride: "/api/media/files/../../package.json",
  });
  assert.equal(traversal.status, "failed");
});
