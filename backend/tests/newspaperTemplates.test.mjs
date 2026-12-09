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
import NewspaperTemplate from "../src/models/NewspaperTemplate.js";
import { BUILT_IN_NEWSPAPER_TEMPLATES } from "../src/data/builtInNewspaperTemplates.js";

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_templates_test";
const TEST_PASS = "TemplatesTest#2026!";

let server;
let baseUrl;
let orgA;
let orgB;
let editorAuth;
let journalistAuth;
let orgBEditorAuth;
let editionA;
let articleA;

const parseSetCookies = (res) => {
  const cookies = new Map();
  const list = res.headers.getSetCookie?.() || [];
  for (const item of list) {
    const [pair] = item.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  return cookies;
};

const cookieHeaderFromMap = (map) =>
  Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");

const loginUser = async (email, password, orgId) => {
  const csrfRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
  const jar = parseSetCookies(csrfRes);
  const csrfData = await csrfRes.json();
  const csrfToken = csrfData.data.csrfToken;

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
      Cookie: cookieHeaderFromMap(jar),
    },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);
  for (const [k, v] of parseSetCookies(loginRes).entries()) {
    jar.set(k, v);
  }
  return {
    cookie: cookieHeaderFromMap(jar),
    csrfToken: jar.get("pressora_csrf") || csrfToken,
    orgId: String(orgId),
  };
};

const apiCall = async (auth, method, path, body = null) => {
  const headers = {
    Cookie: auth.cookie,
    "X-Organization-Id": auth.orgId,
  };
  if (method !== "GET") {
    headers["X-CSRF-Token"] = auth.csrfToken;
  }
  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json();
  return { status: res.status, json };
};

test.before(async () => {
  process.env.NODE_ENV = "test";
  process.env.MONGO_URI = TEST_DB_URI;
  process.env.JWT_SECRET = "TemplatesJwtSecret2026!!";
  process.env.COOKIE_SECRET = "TemplatesCookieSecret2026!!";

  await mongoose.connect(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  const [editorUser, journalistUser, orgBEditor] = await User.create([
    {
      fullName: "Org A Editor",
      email: "editor.a@pressora.test",
      passwordHash: TEST_PASS,
      role: "Editor",
      isEmailVerified: true,
    },
    {
      fullName: "Org A Journalist",
      email: "journalist.a@pressora.test",
      passwordHash: TEST_PASS,
      role: "Journalist",
      isEmailVerified: true,
    },
    {
      fullName: "Org B Editor",
      email: "editor.b@pressora.test",
      passwordHash: TEST_PASS,
      role: "Editor",
      isEmailVerified: true,
    },
  ]);

  orgA = await Organization.create({
    name: "Pressora Metro Newsroom",
    slug: "pressora-metro-newsroom",
    owner: editorUser._id,
    status: "active",
  });

  orgB = await Organization.create({
    name: "Competitor Daily",
    slug: "competitor-daily",
    owner: orgBEditor._id,
    status: "active",
  });

  await OrganizationMembership.create([
    { organization: orgA._id, user: editorUser._id, role: "Editor", status: "active" },
    { organization: orgA._id, user: journalistUser._id, role: "Journalist", status: "active" },
    { organization: orgB._id, user: orgBEditor._id, role: "Editor", status: "active" },
  ]);

  const newspaperA = await Newspaper.create({
    organization: orgA._id,
    name: "Metro Daily",
    slug: "metro-daily",
    category: "National News",
    language: "English",
    status: "Active",
    createdBy: editorUser._id,
  });

  articleA = await Article.create({
    organization: orgA._id,
    author: journalistUser._id,
    newspaper: newspaperA._id,
    title: "Transit Upgrade Begins",
    section: "Metro",
    summary: "Short summary.",
    content: "Full article body paragraph.",
    status: "Approved",
  });

  editionA = await Edition.create({
    organization: orgA._id,
    newspaper: newspaperA._id,
    name: "Morning Print",
    editionCode: "MD-01",
    publicationDate: new Date("2026-12-08T00:00:00Z"),
    pageCount: 4,
    status: "Draft",
    createdBy: editorUser._id,
    selectedArticles: [{ article: articleA._id, order: 1 }],
  });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  editorAuth = await loginUser("editor.a@pressora.test", TEST_PASS, orgA._id);
  journalistAuth = await loginUser("journalist.a@pressora.test", TEST_PASS, orgA._id);
  orgBEditorAuth = await loginUser("editor.b@pressora.test", TEST_PASS, orgB._id);
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("1. Built-in templates seed cleanly with all 9 required layouts and filters work", async () => {
  const res = await apiCall(editorAuth, "GET", "/api/templates");
  assert.equal(res.status, 200);
  const templates = res.json.data.templates;
  assert.equal(templates.length, BUILT_IN_NEWSPAPER_TEMPLATES.length);

  const expectedNames = [
    "Classic Daily Newspaper",
    "Modern Editorial",
    "Three-Column News",
    "Front Page Layout",
    "Business Newspaper",
    "Sports Newspaper",
    "Technology Newspaper",
    "Magazine Style",
    "Minimal News Layout",
  ];
  for (const name of expectedNames) {
    assert.ok(templates.some((t) => t.name === name && t.isBuiltIn === true), `Missing built-in: ${name}`);
  }

  const sportsRes = await apiCall(editorAuth, "GET", "/api/templates?category=Sports&search=Sports");
  assert.equal(sportsRes.status, 200);
  assert.equal(sportsRes.json.data.templates.length, 1);
  assert.equal(sportsRes.json.data.templates[0].name, "Sports Newspaper");
});

test("2. Built-in templates cannot be edited or deleted directly (403 Forbidden)", async () => {
  const builtIn = await NewspaperTemplate.findOne({ isBuiltIn: true, slug: "classic-daily-newspaper" });
  assert.ok(builtIn);

  const patchRes = await apiCall(editorAuth, "PATCH", `/api/templates/${builtIn._id}`, {
    name: "Hacked Built-in",
  });
  assert.equal(patchRes.status, 403);

  const delRes = await apiCall(editorAuth, "DELETE", `/api/templates/${builtIn._id}`);
  assert.equal(delRes.status, 403);
});

test("3. Creating custom template strips any article ObjectId bindings and duplicates cleanly", async () => {
  const createRes = await apiCall(editorAuth, "POST", "/api/templates", {
    name: "Metro Lead Grid",
    description: "Custom metro grid",
    category: "General News",
    pageSize: "A3",
    orientation: "portrait",
    margins: { top: 12, right: 12, bottom: 14, left: 12 },
    columns: { count: 4, gap: 6 },
    masthead: { enabled: true, title: "METRO DAILY", tagline: "Morning", showDivider: true },
    header: { enabled: true, title: "CITY DESK", subtitle: "", showDate: true },
    footer: { enabled: true, leftText: "Metro News", showPageNumber: true },
    elements: [
      {
        zoneId: "z-1",
        zoneLabel: "Main Story",
        type: "article",
        position: { x: 2, y: 4, width: 60, height: 50 },
        zIndex: 2,
        article: String(articleA._id),
      },
      {
        zoneId: "z-2",
        zoneLabel: "Photo Frame",
        type: "image",
        position: { x: 64, y: 4, width: 34, height: 35 },
        zIndex: 2,
        image: { url: "", caption: "Photo", altText: "Photo", fit: "cover", cropPosition: "center" },
      },
    ],
  });

  assert.equal(createRes.status, 201);
  const created = createRes.json.data.template;
  assert.equal(created.isBuiltIn, false);
  assert.equal(String(created.organization), String(orgA._id));
  assert.equal(created.elements[0].article, null);

  // Duplicate built-in template and customize the org copy
  const builtIn = await NewspaperTemplate.findOne({ isBuiltIn: true, slug: "modern-editorial" });
  const dupRes = await apiCall(editorAuth, "POST", `/api/templates/${builtIn._id}/duplicate`, {
    name: "Metro Opinion Custom",
  });
  assert.equal(dupRes.status, 201);
  const dup = dupRes.json.data.template;
  assert.equal(dup.isBuiltIn, false);
  assert.equal(dup.name, "Metro Opinion Custom");

  const editDup = await apiCall(editorAuth, "PATCH", `/api/templates/${dup._id}`, {
    columns: { count: 3, gap: 5 },
  });
  assert.equal(editDup.status, 200);
  assert.equal(editDup.json.data.template.columns.count, 3);
});

test("4. Organization isolation & Journalist RBAC protections hold on all template endpoints", async () => {
  const customOrgA = await NewspaperTemplate.findOne({
    organization: orgA._id,
    name: "Metro Lead Grid",
  });
  assert.ok(customOrgA);

  // Org B cannot see Org A's custom template
  const listB = await apiCall(orgBEditorAuth, "GET", "/api/templates");
  assert.equal(listB.status, 200);
  assert.equal(listB.json.data.templates.some((t) => String(t._id) === String(customOrgA._id)), false);

  const getB = await apiCall(orgBEditorAuth, "GET", `/api/templates/${customOrgA._id}`);
  assert.equal(getB.status, 403);

  const patchB = await apiCall(orgBEditorAuth, "PATCH", `/api/templates/${customOrgA._id}`, { name: "Steal" });
  assert.equal(patchB.status, 403);

  const dupB = await apiCall(orgBEditorAuth, "POST", `/api/templates/${customOrgA._id}/duplicate`, {});
  assert.equal(dupB.status, 403);

  const delB = await apiCall(orgBEditorAuth, "DELETE", `/api/templates/${customOrgA._id}`);
  assert.equal(delB.status, 403);

  // Journalist in Org A can view, but cannot mutate templates
  const jList = await apiCall(journalistAuth, "GET", "/api/templates");
  assert.equal(jList.status, 200);

  const jCreate = await apiCall(journalistAuth, "POST", "/api/templates", {
    name: "Journalist Unauthorized",
    pageSize: "A4",
    orientation: "portrait",
  });
  assert.equal(jCreate.status, 403);

  const jPatch = await apiCall(journalistAuth, "PATCH", `/api/templates/${customOrgA._id}`, { name: "X" });
  assert.equal(jPatch.status, 403);

  const jDup = await apiCall(journalistAuth, "POST", `/api/templates/${customOrgA._id}/duplicate`, {});
  assert.equal(jDup.status, 403);

  const jDel = await apiCall(journalistAuth, "DELETE", `/api/templates/${customOrgA._id}`);
  assert.equal(jDel.status, 403);
});

test("5. Deleting template blocked (409 Conflict) while in use by an edition page, succeeds after unlink", async () => {
  const customTpl = await NewspaperTemplate.findOne({
    organization: orgA._id,
    name: "Metro Opinion Custom",
  });
  assert.ok(customTpl);

  // Create an edition page using this template
  const pageRes = await apiCall(editorAuth, "POST", `/api/editions/${editionA._id}/pages`, {
    pageNumber: 1,
    name: "Opinion Page",
    pageSize: customTpl.pageSize,
    orientation: customTpl.orientation,
    margins: customTpl.margins,
    columns: customTpl.columns,
    templateId: String(customTpl._id),
    header: customTpl.header,
    footer: customTpl.footer,
    elements: [
      {
        type: "article",
        position: { x: 2, y: 10, width: 60, height: 60 },
        zIndex: 2,
        article: String(articleA._id),
      },
    ],
  });
  assert.equal(pageRes.status, 201);
  const createdPage = pageRes.json.data;
  assert.equal(String(createdPage.templateId), String(customTpl._id));

  // Verify usageCount reflects 1 active page
  const getTplRes = await apiCall(editorAuth, "GET", `/api/templates/${customTpl._id}`);
  assert.equal(getTplRes.status, 200);
  assert.equal(getTplRes.json.data.template.usageCount, 1);

  // Attempting to delete template while in use must return 409 Conflict
  const blockedDelete = await apiCall(editorAuth, "DELETE", `/api/templates/${customTpl._id}`);
  assert.equal(blockedDelete.status, 409);

  // Unlink templateId on page, then delete must succeed cleanly
  const unlinkRes = await apiCall(
    editorAuth,
    "PATCH",
    `/api/editions/${editionA._id}/pages/${createdPage._id}`,
    { templateId: null }
  );
  assert.equal(unlinkRes.status, 200);

  const deletedRes = await apiCall(editorAuth, "DELETE", `/api/templates/${customTpl._id}`);
  assert.equal(deletedRes.status, 200);
});
