import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import Article from "../src/models/Article.js";
import CollectedNews from "../src/models/CollectedNews.js";
import Edition from "../src/models/Edition.js";
import MediaAsset from "../src/models/MediaAsset.js";
import NewsSource, { NEWS_SOURCE_TYPES } from "../src/models/NewsSource.js";
import Newspaper from "../src/models/Newspaper.js";
import NewspaperPage from "../src/models/NewspaperPage.js";
import NewspaperTemplate from "../src/models/NewspaperTemplate.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership from "../src/models/OrganizationMembership.js";
import User from "../src/models/User.js";
import VerificationReport from "../src/models/VerificationReport.js";
import { MEDIA_UPLOAD_DIR } from "../src/middlewares/uploadMiddleware.js";
import { sendCollectedNewsToAiNewsroom } from "../src/services/news/newsCollectionService.js";
import {
  getNewspaperPage,
  listNewspaperPages,
} from "../src/services/newspaperPageService.js";
import {
  formatSafeReport,
} from "../src/services/verification/verificationWorkflowService.js";
import {
  extractManagedMediaFilename,
  verifyMediaFileSignature,
} from "../src/utils/mediaAccessUrl.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_media_phase2b1_test";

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

const assertValidSignedUrlForOrg = async (signedUrl, expectedCanonical, expectedOrgId) => {
  assert.ok(signedUrl && signedUrl.startsWith(expectedCanonical));
  const parsed = new URL(signedUrl, "http://127.0.0.1");
  assert.equal(parsed.pathname, expectedCanonical);
  assert.equal(parsed.searchParams.get("org"), String(expectedOrgId));
  const check = verifyMediaFileSignature({
    filename: extractManagedMediaFilename(signedUrl),
    org: parsed.searchParams.get("org"),
    exp: parsed.searchParams.get("exp"),
    sig: parsed.searchParams.get("sig"),
  });
  assert.equal(check.valid, true);

  // Confirm cookie-less fetch succeeds
  const fetchRes = await fetch(`${baseUrl}${parsed.pathname}${parsed.search}`);
  assert.equal(fetchRes.status, 200);
};

const uploadTestPng = async (client, orgId, filename = "media.png") => {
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
const cloudinaryUrl =
  "https://res.cloudinary.com/demo/image/upload/v1700000000/pressora/phase2b1.png";

let server;
let baseUrl;
let admin;
let editor1;
let org1Id;
let org2Id;
let media1A;
let media1B;
let media2A;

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
    NewsSource.deleteMany({}),
    CollectedNews.deleteMany({}),
    VerificationReport.deleteMany({}),
  ]);

  const app = createApp();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  admin = createClient(baseUrl);
  await admin.initCsrf();
  await admin.request("POST", "/api/auth/register", {
    fullName: "Phase2B1 MultiOrg Admin",
    email: "p2b1-admin@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });

  const o1 = await admin.request("POST", "/api/organizations", {
    name: "Phase2B1 Org One",
    slug: "phase2b1-org-one",
  });
  org1Id = o1.body.data.organization.id;

  const o2 = await admin.request("POST", "/api/organizations", {
    name: "Phase2B1 Org Two",
    slug: "phase2b1-org-two",
  });
  org2Id = o2.body.data.organization.id;

  editor1 = createClient(baseUrl);
  await editor1.initCsrf();
  await editor1.request("POST", "/api/auth/register", {
    fullName: "Phase2B1 Org1 Editor",
    email: "p2b1-editor@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });
  const addEditorRes = await admin.request(
    "POST",
    `/api/organizations/${org1Id}/members`,
    { email: "p2b1-editor@pressora.test", role: "Editor" },
    { headers: { "x-organization-id": org1Id } }
  );
  assert.equal(addEditorRes.status, 201);

  media1A = await uploadTestPng(admin, org1Id, "org1-a.png");
  media1B = await uploadTestPng(admin, org1Id, "org1-b.png");
  media2A = await uploadTestPng(admin, org2Id, "org2-a.png");

  for (const m of [media1A, media1B, media2A]) {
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

test("1. Articles, workflow transitions, AI articles, and Collected News reuse return signed managed URLs with correct owning org ID", async () => {
  const headersOrg1 = { "x-organization-id": org1Id };

  // Article create -> detail -> submit -> start-review -> approve
  const createRes = await admin.request(
    "POST",
    "/api/articles",
    {
      title: "Signed Workflow Transition Story",
      summary: "Summary content",
      content: "Article content body with verifiable information.",
      featuredImage: { url: media1A.signedUrl, caption: "Pic", altText: "Alt" },
    },
    { headers: headersOrg1 }
  );
  assert.equal(createRes.status, 201);
  const articleId = createRes.body.data.article.id;
  await assertValidSignedUrlForOrg(
    createRes.body.data.article.featuredImage.url,
    media1A.canonicalUrl,
    org1Id
  );

  const detailRes = await admin.request(
    "GET",
    `/api/articles/${articleId}`,
    null,
    { headers: headersOrg1 }
  );
  assert.equal(detailRes.status, 200);
  await assertValidSignedUrlForOrg(
    detailRes.body.data.article.featuredImage.url,
    media1A.canonicalUrl,
    org1Id
  );

  const submitRes = await admin.request(
    "POST",
    `/api/articles/${articleId}/submit`,
    { expectedVersion: detailRes.body.data.article.workflowVersion },
    { headers: headersOrg1 }
  );
  assert.equal(submitRes.status, 200);
  await assertValidSignedUrlForOrg(
    submitRes.body.data.article.featuredImage.url,
    media1A.canonicalUrl,
    org1Id
  );

  const startRes = await editor1.request(
    "POST",
    `/api/articles/${articleId}/start-review`,
    { expectedVersion: submitRes.body.data.article.workflowVersion },
    { headers: headersOrg1 }
  );
  assert.equal(startRes.status, 200);
  await assertValidSignedUrlForOrg(
    startRes.body.data.article.featuredImage.url,
    media1A.canonicalUrl,
    org1Id
  );

  const approveRes = await editor1.request(
    "POST",
    `/api/articles/${articleId}/approve`,
    { expectedVersion: startRes.body.data.article.workflowVersion },
    { headers: headersOrg1 }
  );
  assert.equal(approveRes.status, 200);
  await assertValidSignedUrlForOrg(
    approveRes.body.data.article.featuredImage.url,
    media1A.canonicalUrl,
    org1Id
  );

  // AI Article save, get, update + Cloudinary unchanged
  const aiSaveRes = await admin.request(
    "POST",
    "/api/ai/articles/save",
    {
      title: "AI Signed URL Article",
      summary: "AI summary",
      content: "AI body text",
      featuredImage: { url: media1B.signedUrl },
    },
    { headers: headersOrg1 }
  );
  assert.equal(aiSaveRes.status, 201);
  const aiId = aiSaveRes.body.data.article.id;
  await assertValidSignedUrlForOrg(
    aiSaveRes.body.data.article.featuredImage.url,
    media1B.canonicalUrl,
    org1Id
  );

  const aiGetRes = await admin.request(
    "GET",
    `/api/ai/articles/${aiId}`,
    null,
    { headers: headersOrg1 }
  );
  assert.equal(aiGetRes.status, 200);
  await assertValidSignedUrlForOrg(
    aiGetRes.body.data.article.featuredImage.url,
    media1B.canonicalUrl,
    org1Id
  );

  const aiCloudPatchRes = await admin.request(
    "PATCH",
    `/api/ai/articles/${aiId}`,
    {
      expectedVersion: aiGetRes.body.data.article.workflowVersion,
      featuredImage: { url: cloudinaryUrl },
    },
    { headers: headersOrg1 }
  );
  assert.equal(aiCloudPatchRes.status, 200);
  assert.equal(aiCloudPatchRes.body.data.article.featuredImage.url, cloudinaryUrl);

  // Collected News reusedExistingDraft signs featuredImage.url without mutating DB doc
  const adminUser = await User.findOne({ email: "p2b1-admin@pressora.test" });
  const source = await NewsSource.create({
    organization: org1Id,
    name: "Phase2B1 Wire",
    sourceType: NEWS_SOURCE_TYPES.MANUAL_ENTRY,
    createdBy: adminUser._id,
  });
  const collected = await CollectedNews.create({
    organization: org1Id,
    source: source._id,
    headline: "Wire Headline",
    content: "Wire article content body.",
    linkedArticle: articleId,
  });

  const reuseRes = await admin.request(
    "POST",
    `/api/collected-news/${collected._id}/send-to-newsroom`,
    {},
    { headers: headersOrg1 }
  );
  assert.equal(reuseRes.status, 200);
  assert.equal(reuseRes.body.data.reusedExistingDraft, true);
  assert.equal(reuseRes.body.data.article._id, articleId);
  await assertValidSignedUrlForOrg(
    reuseRes.body.data.article.featuredImage.url,
    media1A.canonicalUrl,
    org1Id
  );

  // Direct service check confirms DB Article remains canonical
  const serviceResult = await sendCollectedNewsToAiNewsroom({
    organizationId: org1Id,
    itemId: collected._id,
    actorId: adminUser._id,
  });
  await assertValidSignedUrlForOrg(
    serviceResult.article.featuredImage.url,
    media1A.canonicalUrl,
    org1Id
  );
  const dbArticle = await Article.findById(articleId).lean();
  assert.equal(dbArticle.featuredImage.url, media1A.canonicalUrl);
});

test("2. Multi-organization logos, dashboard overview, and newspapers return signed URLs for each owning organization", async () => {
  // Set distinct managed logos for Org 1 and Org 2
  const patchOrg1 = await admin.request(
    "PATCH",
    `/api/organizations/${org1Id}`,
    { logo: media1A.signedUrl },
    { headers: { "x-organization-id": org1Id } }
  );
  assert.equal(patchOrg1.status, 200);
  await assertValidSignedUrlForOrg(
    patchOrg1.body.data.organization.logo,
    media1A.canonicalUrl,
    org1Id
  );

  const patchOrg2 = await admin.request(
    "PATCH",
    `/api/organizations/${org2Id}`,
    { logo: media2A.signedUrl },
    { headers: { "x-organization-id": org2Id } }
  );
  assert.equal(patchOrg2.status, 200);
  await assertValidSignedUrlForOrg(
    patchOrg2.body.data.organization.logo,
    media2A.canonicalUrl,
    org2Id
  );

  // Multi-org listing without x-organization-id signs each org with its own ID
  const orgListRes = await admin.request("GET", "/api/organizations");
  assert.equal(orgListRes.status, 200);
  const listed1 = orgListRes.body.data.organizations.find((o) => o.id === org1Id);
  const listed2 = orgListRes.body.data.organizations.find((o) => o.id === org2Id);
  await assertValidSignedUrlForOrg(listed1.logo, media1A.canonicalUrl, org1Id);
  await assertValidSignedUrlForOrg(listed2.logo, media2A.canonicalUrl, org2Id);

  // Dashboard overview and organization detail
  const dashRes = await admin.request("GET", "/api/dashboard/overview", null, {
    headers: { "x-organization-id": org2Id },
  });
  assert.equal(dashRes.status, 200);
  await assertValidSignedUrlForOrg(
    dashRes.body.data.organization.logo,
    media2A.canonicalUrl,
    org2Id
  );

  const orgDoc1 = await Organization.findById(org1Id);
  assert.equal(orgDoc1.logo, media1A.canonicalUrl);
  const safeOrg1 = orgDoc1.toSafeObject();
  await assertValidSignedUrlForOrg(safeOrg1.logo, media1A.canonicalUrl, org1Id);
  assert.equal(orgDoc1.logo, media1A.canonicalUrl);

  // Newspapers: list, detail, create, update sign logo & coverImage; Cloudinary untouched
  const npRes = await admin.request(
    "POST",
    "/api/newspapers",
    {
      name: "Phase2B1 Newspaper",
      slug: "phase2b1-newspaper",
      logo: media1A.signedUrl,
      coverImage: cloudinaryUrl,
      language: "English",
      timezone: "UTC",
    },
    { headers: { "x-organization-id": org1Id } }
  );
  assert.equal(npRes.status, 201);
  const newspaperId = npRes.body.data.newspaper.id;
  await assertValidSignedUrlForOrg(
    npRes.body.data.newspaper.logo,
    media1A.canonicalUrl,
    org1Id
  );
  assert.equal(npRes.body.data.newspaper.coverImage, cloudinaryUrl);

  const npListRes = await admin.request("GET", "/api/newspapers", null, {
    headers: { "x-organization-id": org1Id },
  });
  assert.equal(npListRes.status, 200);
  await assertValidSignedUrlForOrg(
    npListRes.body.data.newspapers[0].logo,
    media1A.canonicalUrl,
    org1Id
  );
  assert.equal(npListRes.body.data.newspapers[0].coverImage, cloudinaryUrl);

  const npDetailRes = await admin.request(
    "GET",
    `/api/newspapers/${newspaperId}`,
    null,
    { headers: { "x-organization-id": org1Id } }
  );
  assert.equal(npDetailRes.status, 200);
  await assertValidSignedUrlForOrg(
    npDetailRes.body.data.newspaper.logo,
    media1A.canonicalUrl,
    org1Id
  );

  const dbNp = await Newspaper.findById(newspaperId).lean();
  assert.equal(dbNp.logo, media1A.canonicalUrl);
  assert.equal(dbNp.coverImage, cloudinaryUrl);
});

test("3. Newspaper pages, print export, templates (built-in + custom), and verification reports sign URLs without mutating Mongoose docs", async () => {
  const headersOrg1 = { "x-organization-id": org1Id };
  const newspaper = await Newspaper.findOne({ organization: org1Id });

  const edRes = await admin.request(
    "POST",
    "/api/editions",
    {
      newspaperId: newspaper._id.toString(),
      name: "Phase2B1 Print Edition",
      editionCode: "P2B1-PRINT",
      publicationDate: "2026-12-16T06:00:00.000Z",
      language: "English",
      timezone: "UTC",
    },
    { headers: headersOrg1 }
  );
  assert.equal(edRes.status, 201);
  const editionId = edRes.body.data.edition.id;

  const pageCreateRes = await admin.request(
    "POST",
    `/api/editions/${editionId}/pages`,
    {
      pageNumber: 1,
      name: "Front Page",
      elements: [
        {
          type: "image",
          position: { x: 10, y: 10, width: 40, height: 30 },
          image: { url: media1A.signedUrl },
        },
        {
          type: "image",
          position: { x: 55, y: 10, width: 35, height: 30 },
          image: { url: cloudinaryUrl },
        },
      ],
    },
    { headers: headersOrg1 }
  );
  assert.equal(pageCreateRes.status, 201);
  const pageId = pageCreateRes.body.data._id;
  await assertValidSignedUrlForOrg(
    pageCreateRes.body.data.elements[0].image.url,
    media1A.canonicalUrl,
    org1Id
  );
  assert.equal(pageCreateRes.body.data.elements[1].image.url, cloudinaryUrl);

  const pagesListRes = await admin.request(
    "GET",
    `/api/editions/${editionId}/pages`,
    null,
    { headers: headersOrg1 }
  );
  assert.equal(pagesListRes.status, 200);
  await assertValidSignedUrlForOrg(
    pagesListRes.body.data[0].elements[0].image.url,
    media1A.canonicalUrl,
    org1Id
  );

  const exportRes = await admin.request(
    "GET",
    `/api/editions/${editionId}/pages/export?pageId=${pageId}`,
    null,
    { headers: headersOrg1 }
  );
  assert.equal(exportRes.status, 200);
  await assertValidSignedUrlForOrg(
    exportRes.body.data.pages[0].elements[0].image.url,
    media1A.canonicalUrl,
    org1Id
  );
  assert.equal(exportRes.body.data.pages[0].elements[1].image.url, cloudinaryUrl);

  // Confirm DB page & direct service return keep DB doc canonical
  await listNewspaperPages({ organizationId: org1Id, editionId });
  await getNewspaperPage({ organizationId: org1Id, pageId });
  const dbPage = await NewspaperPage.findById(pageId).lean();
  assert.equal(dbPage.elements[0].image.url, media1A.canonicalUrl);

  // Templates: custom create/list/get/patch/duplicate signed; built-in untouched
  const tplRes = await admin.request(
    "POST",
    "/api/templates",
    {
      name: "Phase2B1 Custom Template",
      elements: [
        {
          type: "image",
          position: { x: 5, y: 5, width: 45, height: 35 },
          image: { url: media1B.signedUrl },
        },
        {
          type: "image",
          position: { x: 55, y: 5, width: 40, height: 35 },
          image: { url: "" },
        },
      ],
    },
    { headers: headersOrg1 }
  );
  assert.equal(tplRes.status, 201);
  const templateId = tplRes.body.data.template._id;
  await assertValidSignedUrlForOrg(
    tplRes.body.data.template.elements[0].image.url,
    media1B.canonicalUrl,
    org1Id
  );
  assert.equal(tplRes.body.data.template.elements[1].image.url, "");

  const tplListRes = await admin.request("GET", "/api/templates", null, {
    headers: headersOrg1,
  });
  assert.equal(tplListRes.status, 200);
  const builtIn = tplListRes.body.data.templates.find((t) => t.isBuiltIn);
  assert.ok(builtIn);
  const builtInImgEl = builtIn.elements.find((e) => e.type === "image");
  assert.equal(builtInImgEl.image.url, "");
  const customListed = tplListRes.body.data.templates.find(
    (t) => t._id === templateId
  );
  await assertValidSignedUrlForOrg(
    customListed.elements[0].image.url,
    media1B.canonicalUrl,
    org1Id
  );

  const tplDupRes = await admin.request(
    "POST",
    `/api/templates/${templateId}/duplicate`,
    { name: "Phase2B1 Custom Template Copy" },
    { headers: headersOrg1 }
  );
  assert.equal(tplDupRes.status, 201);
  await assertValidSignedUrlForOrg(
    tplDupRes.body.data.template.elements[0].image.url,
    media1B.canonicalUrl,
    org1Id
  );
  const dbTpl = await NewspaperTemplate.findById(templateId).lean();
  assert.equal(dbTpl.elements[0].image.url, media1B.canonicalUrl);

  // Verification report responses return signed imageUrl without mutating Mongoose doc
  const article = await Article.findOne({ organization: org1Id });
  const adminUser = await User.findOne({ email: "p2b1-admin@pressora.test" });
  const reportDoc = await VerificationReport.create({
    organization: org1Id,
    article: article._id,
    triggeredBy: adminUser._id,
    articleSnapshotHash: "p2b1-hash",
    articleVersion: 0,
    mediaVerificationSummary: {
      status: "checked",
      hasFeaturedImage: true,
      imageUrl: media1A.canonicalUrl,
      urlReachable: true,
      checkedAt: new Date(),
    },
  });

  const safeReport = formatSafeReport(reportDoc);
  await assertValidSignedUrlForOrg(
    safeReport.mediaVerificationSummary.imageUrl,
    media1A.canonicalUrl,
    org1Id
  );
  // Mongoose document itself was not mutated
  assert.equal(reportDoc.mediaVerificationSummary.imageUrl, media1A.canonicalUrl);

  const reportGetRes = await admin.request(
    "GET",
    `/api/verification/reports/${reportDoc._id}`,
    null,
    { headers: headersOrg1 }
  );
  assert.equal(reportGetRes.status, 200);
  await assertValidSignedUrlForOrg(
    reportGetRes.body.data.report.mediaVerificationSummary.imageUrl,
    media1A.canonicalUrl,
    org1Id
  );

  const articleVerRes = await admin.request(
    "GET",
    `/api/verification/articles/${article._id}`,
    null,
    { headers: headersOrg1 }
  );
  assert.equal(articleVerRes.status, 200);
  await assertValidSignedUrlForOrg(
    articleVerRes.body.data.report.mediaVerificationSummary.imageUrl,
    media1A.canonicalUrl,
    org1Id
  );
});
