import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import Newspaper from "../src/models/Newspaper.js";
import NewspaperCategory from "../src/models/NewspaperCategory.js";
import Notification from "../src/models/Notification.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import User, { USER_ROLES } from "../src/models/User.js";
import VerificationActivity from "../src/models/VerificationActivity.js";
import VerificationReport from "../src/models/VerificationReport.js";
import { updateAiArticleInOrganization } from "../src/services/ai/aiHistoryService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase11_integrity_test";

const createHttpClient = (baseUrl) => {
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

  const request = async (method, reqPath, body = null, extraHeaders = {}) => {
    const headers = { ...extraHeaders };
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join("; ");
    }
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf && !headers["X-CSRF-Token"]) headers["X-CSRF-Token"] = csrf;
    }
    if (body !== null) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${reqPath}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json };
  };

  return { request, initCsrf: () => request("GET", "/api/auth/csrf-token") };
};

let server;
let baseUrl;
let orgA;
let orgB;
let adminA;
let editorA;
let journalistA;
let journalistA2;
let adminB;
let newspaperA;
let categoryA;
let adminAClient;
let journalistAClient;
let journalistA2Client;
let adminBClient;

const clearCollections = async () => {
  await Promise.all([
    Notification.deleteMany({}),
    EditorialActivity.deleteMany({}),
    VerificationActivity.deleteMany({}),
    VerificationReport.deleteMany({}),
    Article.deleteMany({}),
    NewspaperCategory.deleteMany({}),
    Newspaper.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
  ]);
};

const loginAs = async (email) => {
  const c = createHttpClient(baseUrl);
  await c.initCsrf();
  const res = await c.request("POST", "/api/auth/login", {
    email,
    password: "StrongPass#2026!",
  });
  assert.equal(res.status, 200, `login failed for ${email}`);
  return c;
};

const hOrgA = () => ({ "x-organization-id": orgA._id.toString() });
const hOrgB = () => ({ "x-organization-id": orgB._id.toString() });

const createDraftArticle = async (overrides = {}) => {
  const base = {
    organization: orgA._id,
    newspaper: newspaperA._id,
    category: categoryA._id,
    author: journalistA._id,
    title: "Draft AI article",
    summary: "Summary for testing integrity.",
    content: "This is enough content for a valid draft article body.",
    status: ARTICLE_STATUSES.DRAFT,
    workflowVersion: 0,
    revisionNumber: 1,
    submissionCount: 0,
  };
  return Article.create({ ...base, ...overrides });
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await clearCollections();

  [adminA, editorA, journalistA, journalistA2, adminB] = await User.create([
    {
      fullName: "Integrity Admin A",
      email: "integrity-admin-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    },
    {
      fullName: "Integrity Editor A",
      email: "integrity-editor-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
    {
      fullName: "Integrity Journalist A",
      email: "integrity-j1-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
    {
      fullName: "Integrity Journalist A2",
      email: "integrity-j2-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
    {
      fullName: "Integrity Admin B",
      email: "integrity-admin-b@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    },
  ]);

  [orgA, orgB] = await Organization.create([
    { name: "Integrity Org A", slug: "integrity-org-a", owner: adminA._id },
    { name: "Integrity Org B", slug: "integrity-org-b", owner: adminB._id },
  ]);

  await OrganizationMembership.create([
    { user: adminA._id, organization: orgA._id, role: USER_ROLES.ADMIN, status: MEMBERSHIP_STATUSES.ACTIVE },
    { user: editorA._id, organization: orgA._id, role: USER_ROLES.EDITOR, status: MEMBERSHIP_STATUSES.ACTIVE },
    { user: journalistA._id, organization: orgA._id, role: USER_ROLES.JOURNALIST, status: MEMBERSHIP_STATUSES.ACTIVE },
    { user: journalistA2._id, organization: orgA._id, role: USER_ROLES.JOURNALIST, status: MEMBERSHIP_STATUSES.ACTIVE },
    { user: adminB._id, organization: orgB._id, role: USER_ROLES.ADMIN, status: MEMBERSHIP_STATUSES.ACTIVE },
  ]);

  newspaperA = await Newspaper.create({
    organization: orgA._id,
    name: "Integrity Times",
    slug: "integrity-times",
    language: "en",
    createdBy: adminA._id,
  });
  categoryA = await NewspaperCategory.create({
    organization: orgA._id,
    newspaper: newspaperA._id,
    name: "General",
    slug: "general",
    createdBy: adminA._id,
  });

  const app = createApp();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  [adminAClient, journalistAClient, journalistA2Client, adminBClient] =
    await Promise.all([
      loginAs("integrity-admin-a@pressora.test"),
      loginAs("integrity-j1-a@pressora.test"),
      loginAs("integrity-j2-a@pressora.test"),
      loginAs("integrity-admin-b@pressora.test"),
    ]);
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await clearCollections();
  await mongoose.connection.close();
});

test.beforeEach(async () => {
  await Promise.all([
    Notification.deleteMany({}),
    EditorialActivity.deleteMany({}),
    VerificationActivity.deleteMany({}),
    VerificationReport.deleteMany({}),
    Article.deleteMany({}),
  ]);
});

// -------------------- PART 1: AI PATCH WORKFLOW BYPASS --------------------

test("AI PATCH allows permitted content edit on own draft and records audit history", async () => {
  const article = await createDraftArticle({ title: "Original title" });
  const res = await journalistAClient.request(
    "PATCH",
    `/api/ai/articles/${article._id.toString()}`,
    { title: "Updated title", summary: "Updated summary", expectedVersion: 0 },
    hOrgA()
  );

  assert.equal(res.status, 200);
  assert.equal(res.body?.success, true);
  assert.equal(res.body?.data?.article?.title, "Updated title");
  assert.equal(res.body?.data?.article?.status, ARTICLE_STATUSES.DRAFT);

  const stored = await Article.findById(article._id).lean();
  assert.equal(stored.title, "Updated title");
  assert.equal(stored.status, ARTICLE_STATUSES.DRAFT);
  assert.equal(stored.workflowVersion, 1);

  const audit = await EditorialActivity.find({
    article: article._id,
    action: "ai_article_updated",
  }).lean();
  assert.equal(audit.length, 1);
  assert.equal(String(audit[0].actor), String(journalistA._id));
  assert.equal(audit[0].fromStatus, ARTICLE_STATUSES.DRAFT);
  assert.equal(audit[0].toStatus, ARTICLE_STATUSES.DRAFT);
});

test("AI PATCH rejects workflow status transition attempt (validator blocks bypass)", async () => {
  const article = await createDraftArticle({ title: "Status bypass attempt" });
  const res = await journalistAClient.request(
    "PATCH",
    `/api/ai/articles/${article._id.toString()}`,
    { status: ARTICLE_STATUSES.SUBMITTED, expectedVersion: 0 },
    hOrgA()
  );

  assert.equal(res.status, 400);
  assert.equal(res.body?.success, false);
  assert.match(
    JSON.stringify(res.body),
    /Workflow status cannot be changed via AI article edit/i
  );

  const stored = await Article.findById(article._id).lean();
  assert.equal(stored.status, ARTICLE_STATUSES.DRAFT);
  assert.equal(stored.workflowVersion, 0);
  assert.equal(stored.submittedBy, null);
});

test("AI PATCH rejects protected workflow fields", async () => {
  const article = await createDraftArticle({ title: "Protected field attempt" });
  const res = await journalistAClient.request(
    "PATCH",
    `/api/ai/articles/${article._id.toString()}`,
    { verificationSummary: { overallStatus: "verified_by_human" }, expectedVersion: 0 },
    hOrgA()
  );

  assert.equal(res.status, 400);
  assert.match(JSON.stringify(res.body), /verificationSummary cannot be modified/i);
});

test("AI PATCH service-layer defense rejects status/protected fields even if validator is bypassed", async () => {
  const article = await createDraftArticle({ title: "Service defense" });

  await assert.rejects(
    () =>
      updateAiArticleInOrganization({
        organizationId: orgA._id,
        membershipRole: USER_ROLES.JOURNALIST,
        user: journalistA,
        articleId: article._id.toString(),
        updates: { status: ARTICLE_STATUSES.SUBMITTED, expectedVersion: 0 },
      }),
    (err) => err?.statusCode === 400 && /canonical workflow actions/i.test(err.message)
  );

  await assert.rejects(
    () =>
      updateAiArticleInOrganization({
        organizationId: orgA._id,
        membershipRole: USER_ROLES.JOURNALIST,
        user: journalistA,
        articleId: article._id.toString(),
        updates: { author: journalistA2._id, expectedVersion: 0 },
      }),
    (err) => err?.statusCode === 400 && /Protected workflow fields/i.test(err.message)
  );

  const stored = await Article.findById(article._id).lean();
  assert.equal(stored.status, ARTICLE_STATUSES.DRAFT);
  assert.equal(String(stored.author), String(journalistA._id));
});

test("AI PATCH blocks unauthorized edit by another journalist in same org", async () => {
  const article = await createDraftArticle({ title: "Owned by J1" });
  const res = await journalistA2Client.request(
    "PATCH",
    `/api/ai/articles/${article._id.toString()}`,
    { title: "Hijack attempt", expectedVersion: 0 },
    hOrgA()
  );

  assert.equal(res.status, 403);
  const stored = await Article.findById(article._id).lean();
  assert.equal(stored.title, "Owned by J1");
});

test("AI PATCH blocks cross-organization access", async () => {
  const article = await createDraftArticle({ title: "Org A article" });
  // Admin from org B uses org B context; article is in org A and not visible in org B.
  const res = await adminBClient.request(
    "PATCH",
    `/api/ai/articles/${article._id.toString()}`,
    { title: "Cross-org edit", expectedVersion: 0 },
    hOrgB()
  );

  assert.ok([403, 404].includes(res.status));
  const stored = await Article.findById(article._id).lean();
  assert.equal(stored.title, "Org A article");
  assert.equal(String(stored.organization), String(orgA._id));
});

test("AI PATCH blocks edits to approved and published articles", async () => {
  const approved = await createDraftArticle({
    title: "Approved article",
    status: ARTICLE_STATUSES.APPROVED,
    approvedBy: editorA._id,
    approvedAt: new Date(),
    revisionNumber: 1,
    submissionCount: 1,
  });
  const published = await createDraftArticle({
    title: "Published article",
    status: ARTICLE_STATUSES.PUBLISHED,
    publishedBy: adminA._id,
    publishedAt: new Date(),
    revisionNumber: 1,
    submissionCount: 1,
  });

  const approvedRes = await adminAClient.request(
    "PATCH",
    `/api/ai/articles/${approved._id.toString()}`,
    { title: "Should not edit approved", expectedVersion: 0 },
    hOrgA()
  );
  const publishedRes = await adminAClient.request(
    "PATCH",
    `/api/ai/articles/${published._id.toString()}`,
    { title: "Should not edit published", expectedVersion: 0 },
    hOrgA()
  );

  assert.ok([400, 403, 409].includes(approvedRes.status));
  assert.ok([400, 403, 409].includes(publishedRes.status));

  const approvedStored = await Article.findById(approved._id).lean();
  const publishedStored = await Article.findById(published._id).lean();
  assert.equal(approvedStored.title, "Approved article");
  assert.equal(publishedStored.title, "Published article");
});
