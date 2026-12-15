import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership from "../src/models/OrganizationMembership.js";
import Newspaper from "../src/models/Newspaper.js";
import Edition from "../src/models/Edition.js";
import Article from "../src/models/Article.js";
import NewspaperPage from "../src/models/NewspaperPage.js";

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_page_layout_persist_test";
const TEST_PASS = "PagePersistTest#2026!";

let server;
let baseUrl;
let editorCookie;
let csrfToken;
let org;
let edition;
let articleA;
let articleB;

const extractCookies = (res) => {
  const setCookie = res.headers.getSetCookie?.() || [];
  return setCookie.map((c) => c.split(";")[0]).join("; ");
};

const apiCall = async (method, path, body = null, { cookie = editorCookie, csrf = csrfToken } = {}) => {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (csrf && method !== "GET") headers["X-CSRF-Token"] = csrf;
  if (body) headers["Content-Type"] = "application/json";
  if (org?._id) headers["X-Organization-Id"] = org._id.toString();

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json();
  return { status: res.status, json, res };
};

test.before(async () => {
  process.env.NODE_ENV = "test";
  process.env.MONGO_URI = TEST_DB_URI;
  process.env.JWT_SECRET = "PagePersistJwtSecret2026!!";
  process.env.COOKIE_SECRET = "PagePersistCookieSecret2026!!";

  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  const editor = await User.create({
    fullName: "Layout Desk Editor",
    email: "layout.editor@pressora.test",
    passwordHash: TEST_PASS,
    role: "Editor",
    isEmailVerified: true,
  });

  org = await Organization.create({
    name: "Kevalon Layout Org",
    slug: "kevalon-layout-org",
    owner: editor._id,
    status: "active",
  });

  await OrganizationMembership.create({
    organization: org._id,
    user: editor._id,
    role: "Editor",
    status: "active",
  });

  const newspaper = await Newspaper.create({
    organization: org._id,
    name: "Kevalon Morning",
    slug: "kevalon-morning",
    category: "National News",
    language: "English",
    status: "Active",
    createdBy: editor._id,
  });

  [articleA, articleB] = await Article.create([
    {
      organization: org._id,
      author: editor._id,
      newspaper: newspaper._id,
      title: "Approved Story One",
      section: "Politics",
      summary: "Lead summary A.",
      content: "Paragraph A1.\n\nParagraph A2.",
      status: "Approved",
    },
    {
      organization: org._id,
      author: editor._id,
      newspaper: newspaper._id,
      title: "Approved Story Two",
      section: "Economy",
      summary: "Lead summary B.",
      content: "Paragraph B1.\n\nParagraph B2.",
      status: "Approved",
    },
  ]);

  edition = await Edition.create({
    organization: org._id,
    newspaper: newspaper._id,
    name: "Weekend Layout Edition",
    editionCode: "KL-101",
    publicationDate: new Date("2026-12-08T00:00:00Z"),
    pageCount: 4,
    status: "Draft",
    createdBy: editor._id,
    selectedArticles: [
      { article: articleA._id, order: 1 },
      { article: articleB._id, order: 2 },
    ],
  });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const csrfRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
  const csrfCookie = extractCookies(csrfRes);
  const csrfData = await csrfRes.json();
  csrfToken = csrfData.data.csrfToken;

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
      Cookie: csrfCookie,
    },
    body: JSON.stringify({
      email: "layout.editor@pressora.test",
      password: TEST_PASS,
    }),
  });
  editorCookie = [csrfCookie, extractCookies(loginRes)].filter(Boolean).join("; ");
});

test.after(async () => {
  await mongoose.connection.dropDatabase().catch(() => {});
  await mongoose.disconnect().catch(() => {});
  server?.close();
});

test("NewspaperPage persists multiple articles, image crop settings, columns, and exports populated multi-story data", async () => {
  const createRes = await apiCall("POST", `/api/editions/${edition._id}/pages`, {
    pageNumber: 1,
    name: "Front Broadsheet",
    pageSize: "A4",
    orientation: "landscape",
    margins: { top: 8, right: 8, bottom: 8, left: 8 },
    columns: { count: 3, gap: 4 },
    elements: [
      {
        type: "article",
        position: { x: 8, y: 8, width: 26, height: 60 },
        zIndex: 1,
        article: articleA._id.toString(),
      },
      {
        type: "article",
        position: { x: 37, y: 8, width: 26, height: 60 },
        zIndex: 2,
        article: articleB._id.toString(),
      },
      {
        type: "image",
        position: { x: 66, y: 8, width: 26, height: 40 },
        zIndex: 3,
        image: {
          url: "/api/media/files/lead.jpg",
          caption: "Harbor crane",
          altText: "Harbor crane photo",
          fit: "contain",
          cropPosition: "top",
        },
      },
    ],
  });

  assert.equal(createRes.status, 201);
  const savedPage = createRes.json.data;
  assert.equal(savedPage.elements.length, 3);
  assert.equal(savedPage.elements[2].image.fit, "contain");
  assert.equal(savedPage.elements[2].image.cropPosition, "top");

  const pageId = savedPage._id;

  // Update layout & verify restoration via export endpoint
  const patchRes = await apiCall("PATCH", `/api/editions/${edition._id}/pages/${pageId}`, {
    columns: { count: 2, gap: 5 },
    elements: [
      {
        type: "article",
        position: { x: 8, y: 8, width: 40, height: 70 },
        zIndex: 1,
        article: articleA._id.toString(),
      },
      {
        type: "article",
        position: { x: 52, y: 8, width: 40, height: 40 },
        zIndex: 2,
        article: articleB._id.toString(),
      },
      {
        type: "image",
        position: { x: 52, y: 52, width: 40, height: 28 },
        zIndex: 3,
        image: {
          url: "/api/media/files/lead.jpg",
          caption: "Updated crop",
          altText: "Crane",
          fit: "cover",
          cropPosition: "bottom",
        },
      },
    ],
  });
  assert.equal(patchRes.status, 200);

  const exportRes = await apiCall("GET", `/api/editions/${edition._id}/pages/export`);
  assert.equal(exportRes.status, 200);
  const exportedPage = exportRes.json.data.pages[0];
  assert.equal(exportedPage.columns.count, 2);
  assert.equal(exportedPage.elements[0].article.title, "Approved Story One");
  assert.equal(exportedPage.elements[1].article.title, "Approved Story Two");
  assert.equal(exportedPage.elements[2].image.fit, "cover");
  assert.equal(exportedPage.elements[2].image.cropPosition, "bottom");

  // Confirm DB state directly
  const dbDoc = await NewspaperPage.findById(pageId);
  assert.equal(dbDoc.elements.length, 3);
});

test("P2-BUG-04: Single-page GET/PATCH/DELETE enforce matching editionId and organization isolation", async () => {
  const editionB = await Edition.create({
    organization: org._id,
    newspaper: edition.newspaper,
    name: "Second Layout Edition",
    editionCode: "KL-102",
    publicationDate: new Date("2026-12-09T00:00:00Z"),
    pageCount: 4,
    status: "Draft",
    createdBy: edition.createdBy,
    selectedArticles: [{ article: articleA._id, order: 1 }],
  });

  const createPageARes = await apiCall("POST", `/api/editions/${edition._id}/pages`, {
    pageNumber: 2,
    name: "Edition A Page 2",
    pageSize: "A4",
    orientation: "portrait",
    elements: [],
  });
  assert.equal(createPageARes.status, 201);
  const pageAId = createPageARes.json.data._id;

  const createPageBRes = await apiCall("POST", `/api/editions/${editionB._id}/pages`, {
    pageNumber: 1,
    name: "Edition B Page 1",
    pageSize: "A4",
    orientation: "portrait",
    elements: [],
  });
  assert.equal(createPageBRes.status, 201);
  const pageBId = createPageBRes.json.data._id;

  // Correct edition/page works for GET and PATCH
  const validGet = await apiCall("GET", `/api/editions/${edition._id}/pages/${pageAId}`);
  assert.equal(validGet.status, 200);
  assert.equal(validGet.json.data._id, pageAId);

  const validPatch = await apiCall("PATCH", `/api/editions/${edition._id}/pages/${pageAId}`, {
    name: "Edition A Page 2 Updated",
  });
  assert.equal(validPatch.status, 200);
  assert.equal(validPatch.json.data.name, "Edition A Page 2 Updated");

  // Mismatched editionB/pageA is rejected across GET, PATCH, DELETE without altering DB
  const mismatchGet = await apiCall("GET", `/api/editions/${editionB._id}/pages/${pageAId}`);
  assert.equal(mismatchGet.status, 404);

  const mismatchPatch = await apiCall("PATCH", `/api/editions/${editionB._id}/pages/${pageAId}`, {
    name: "Tampered Across Editions",
  });
  assert.equal(mismatchPatch.status, 404);

  const mismatchDelete = await apiCall("DELETE", `/api/editions/${editionB._id}/pages/${pageAId}`);
  assert.equal(mismatchDelete.status, 404);

  const intactPageA = await NewspaperPage.findById(pageAId);
  assert.ok(intactPageA);
  assert.equal(intactPageA.name, "Edition A Page 2 Updated");

  // Nonexistent edition or page returns 404
  const fakeId = new mongoose.Types.ObjectId().toString();
  assert.equal((await apiCall("GET", `/api/editions/${fakeId}/pages/${pageAId}`)).status, 404);
  assert.equal((await apiCall("PATCH", `/api/editions/${fakeId}/pages/${pageAId}`, { name: "X" })).status, 404);
  assert.equal((await apiCall("DELETE", `/api/editions/${fakeId}/pages/${pageAId}`)).status, 404);
  assert.equal((await apiCall("GET", `/api/editions/${edition._id}/pages/${fakeId}`)).status, 404);
  assert.equal((await apiCall("PATCH", `/api/editions/${edition._id}/pages/${fakeId}`, { name: "X" })).status, 404);
  assert.equal((await apiCall("DELETE", `/api/editions/${edition._id}/pages/${fakeId}`)).status, 404);

  // Cross-organization edition/page access is rejected
  const otherUser = await User.create({
    fullName: "Other Org Editor",
    email: "other.layout@pressora.test",
    passwordHash: TEST_PASS,
    role: "Editor",
    isEmailVerified: true,
  });
  const otherOrg = await Organization.create({
    name: "Other Layout Org",
    slug: "other-layout-org",
    owner: otherUser._id,
    status: "active",
  });
  await OrganizationMembership.create({
    organization: otherOrg._id,
    user: otherUser._id,
    role: "Editor",
    status: "active",
  });
  const otherPaper = await Newspaper.create({
    organization: otherOrg._id,
    name: "Other Org Daily",
    slug: "other-org-daily",
    category: "General",
    language: "English",
    status: "Active",
    createdBy: otherUser._id,
  });
  const otherEdition = await Edition.create({
    organization: otherOrg._id,
    newspaper: otherPaper._id,
    name: "Other Org Edition",
    editionCode: "OO-101",
    publicationDate: new Date("2026-12-10T00:00:00Z"),
    pageCount: 4,
    status: "Draft",
    createdBy: otherUser._id,
  });
  const otherPage = await NewspaperPage.create({
    organization: otherOrg._id,
    newspaper: otherPaper._id,
    edition: otherEdition._id,
    pageNumber: 1,
    name: "Other Org Page",
    createdBy: otherUser._id,
  });

  const csrfRes2 = await fetch(`${baseUrl}/api/auth/csrf-token`);
  const csrfCookie2 = extractCookies(csrfRes2);
  const csrfToken2 = (await csrfRes2.json()).data.csrfToken;
  const loginRes2 = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken2,
      Cookie: csrfCookie2,
    },
    body: JSON.stringify({
      email: "other.layout@pressora.test",
      password: TEST_PASS,
    }),
  });
  assert.equal(loginRes2.status, 200);
  const otherCookie = [csrfCookie2, extractCookies(loginRes2)].filter(Boolean).join("; ");

  const crossOrgCall = async (method, reqPath, body = null) => {
    const headers = {
      Cookie: otherCookie,
      "X-Organization-Id": otherOrg._id.toString(),
    };
    if (method !== "GET") headers["X-CSRF-Token"] = csrfToken2;
    if (body) headers["Content-Type"] = "application/json";
    const res = await fetch(`${baseUrl}${reqPath}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const json = await res.json();
    return { status: res.status, json };
  };

  assert.equal((await crossOrgCall("GET", `/api/editions/${edition._id}/pages/${pageAId}`)).status, 404);
  assert.equal((await crossOrgCall("PATCH", `/api/editions/${edition._id}/pages/${pageAId}`, { name: "Hack" })).status, 404);
  assert.equal((await crossOrgCall("DELETE", `/api/editions/${edition._id}/pages/${pageAId}`)).status, 404);
  assert.equal((await apiCall("GET", `/api/editions/${otherEdition._id}/pages/${otherPage._id}`)).status, 404);
  assert.equal((await apiCall("GET", `/api/editions/${edition._id}/pages/${otherPage._id}`)).status, 404);

  // Correct edition/page DELETE succeeds and removes only pageA
  const validDelete = await apiCall("DELETE", `/api/editions/${edition._id}/pages/${pageAId}`);
  assert.equal(validDelete.status, 200);
  assert.equal(await NewspaperPage.findById(pageAId), null);
  assert.ok(await NewspaperPage.findById(pageBId));
});
