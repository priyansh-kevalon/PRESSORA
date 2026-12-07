import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import Edition, { EDITION_STATUSES } from "../src/models/Edition.js";
import Newspaper from "../src/models/Newspaper.js";
import NewspaperCategory from "../src/models/NewspaperCategory.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, { MEMBERSHIP_STATUSES } from "../src/models/OrganizationMembership.js";
import User, { USER_ROLES } from "../src/models/User.js";

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/pressora_phase14_article_eligibility_test";

const createHttpClient = (baseUrl) => {
  const cookies = new Map();
  const updateCookies = (response) => {
    const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eqIdx = pair.indexOf("=");
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (val) cookies.set(name, val); else cookies.delete(name);
      }
    }
  };
  const request = async (method, reqPath, body = null, extraHeaders = {}, options = {}) => {
    const headers = { ...extraHeaders };
    if (cookies.size > 0) headers.Cookie = Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
    if (!options.omitCsrf && ["POST","PUT","PATCH","DELETE"].includes(method.toUpperCase())) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf && !headers["X-CSRF-Token"]) headers["X-CSRF-Token"] = csrf;
    }
    if (body !== null) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${reqPath}`, { method, headers, body: body !== null ? JSON.stringify(body) : undefined });
    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json };
  };
  return { request, initCsrf: () => request("GET", "/api/auth/csrf-token") };
};

const createUser = async ({ name, email, role }) => {
  const user = await User.create({ fullName: name, email, passwordHash: "StrongPass#2026!", role, isEmailVerified: true });
  return user;
};
const createOrgWithMembership = async ({ owner, name, slug }) => {
  const org = await Organization.create({ name, slug, owner: owner._id, createdBy: owner._id, updatedBy: owner._id });
  await OrganizationMembership.create({ organization: org._id, user: owner._id, role: "Admin", status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date(), isDefault: true, createdBy: owner._id, updatedBy: owner._id });
  return org;
};
const login = async (client, email) => {
  await client.initCsrf();
  const res = await client.request("POST", "/api/auth/login", { email, password: "StrongPass#2026!" });
  assert.equal(res.status, 200, `login failed for ${email}`);
};

test("approved same-newspaper article is eligible/selectable even when section does not match newspaper categories; other-org and non-approved remain excluded", async (t) => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.db.dropDatabase();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const client = createHttpClient(baseUrl);

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  const admin = await createUser({ name: "Admin One", email: "admin1@test.local", role: USER_ROLES.ADMIN });
  const org = await createOrgWithMembership({ owner: admin, name: "Org One", slug: "org-one" });
  const newspaper = await Newspaper.create({ organization: org._id, name: "Daily One", slug: "daily-one", createdBy: admin._id, updatedBy: admin._id });
  await NewspaperCategory.create({ organization: org._id, newspaper: newspaper._id, name: "National News", slug: "national-news", createdBy: admin._id, updatedBy: admin._id });

  const edition = await Edition.create({
    organization: org._id, newspaper: newspaper._id, name: "Edition A", editionCode: "ED-A", publicationDate: new Date("2026-12-10"),
    status: EDITION_STATUSES.DRAFT, language: "English", region: "Global", timezone: "UTC", pageCount: 4, createdBy: admin._id,
  });

  // Same org/newspaper, approved, but section doesn't match configured category name.
  const approved = await Article.create({ organization: org._id, newspaper: newspaper._id, author: admin._id, title: "PRESSORA Technology News", section: "Technology", status: ARTICLE_STATUSES.APPROVED, summary: "Tech summary", content: "Full technology story body" });
  // Same org/newspaper but not approved - must be excluded.
  const draft = await Article.create({ organization: org._id, newspaper: newspaper._id, author: admin._id, title: "Draft Tech", section: "Technology", status: ARTICLE_STATUSES.DRAFT, content: "Body" });
  const submitted = await Article.create({ organization: org._id, newspaper: newspaper._id, author: admin._id, title: "Submitted Tech", section: "Technology", status: ARTICLE_STATUSES.SUBMITTED, content: "Body" });

  // Other org approved article - must be inaccessible.
  const otherAdmin = await createUser({ name: "Admin Two", email: "admin2@test.local", role: USER_ROLES.ADMIN });
  const org2 = await createOrgWithMembership({ owner: otherAdmin, name: "Org Two", slug: "org-two" });
  const paper2 = await Newspaper.create({ organization: org2._id, name: "Daily Two", slug: "daily-two", createdBy: otherAdmin._id, updatedBy: otherAdmin._id });
  const otherOrgApproved = await Article.create({ organization: org2._id, newspaper: paper2._id, author: otherAdmin._id, title: "Other Org Approved", section: "Technology", status: ARTICLE_STATUSES.APPROVED, content: "Body" });

  await login(client, "admin1@test.local");
  const ws = await client.request("GET", `/api/editions/${edition._id}/articles`, null, { "X-Organization-Id": String(org._id) });
  assert.equal(ws.status, 200);
  const eligible = ws.body?.data?.eligibleArticles || [];
  const titles = eligible.map((a) => a.title);
  assert.ok(titles.includes("PRESSORA Technology News"), "approved same-newspaper article should be eligible");
  assert.ok(!titles.includes("Draft Tech"), "draft must be excluded");
  assert.ok(!titles.includes("Submitted Tech"), "submitted must be excluded");
  assert.ok(!titles.includes("Other Org Approved"), "other-org article must be excluded");

  // Can be added to edition (selection workflow), then appears in selectedArticles (designer source).
  const add = await client.request("POST", `/api/editions/${edition._id}/articles`, { articleId: String(approved._id) }, { "X-Organization-Id": String(org._id) });
  assert.ok(add.status === 200 || add.status === 201, `add failed: status=${add.status} body=${JSON.stringify(add.body)}`);
  const ws2 = await client.request("GET", `/api/editions/${edition._id}/articles`, null, { "X-Organization-Id": String(org._id) });
  const selected = ws2.body?.data?.selectedArticles || [];
  const selectedEntry = selected.find((s) => (s.article?.title || s.title) === "PRESSORA Technology News");
  assert.ok(selectedEntry, "selected article should appear for designer dropdown source");
  assert.equal(selectedEntry.article?.summary, "Tech summary", "selected article summary should be returned for designer rendering");
  assert.equal(selectedEntry.article?.content, "Full technology story body", "selected article content should be returned for designer rendering");

  // Other-org article cannot be added.
  const addOther = await client.request("POST", `/api/editions/${edition._id}/articles`, { articleId: String(otherOrgApproved._id) }, { "X-Organization-Id": String(org._id) });
  assert.notEqual(addOther.status, 200);
});
