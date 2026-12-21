import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, { MEMBERSHIP_STATUSES } from "../src/models/OrganizationMembership.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import Newspaper from "../src/models/Newspaper.js";
import EditorialActivity from "../src/models/EditorialActivity.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_reporter_panel_test";

const createClient = (baseUrl) => {
  const cookies = new Map();
  const updateCookies = (response) => {
    const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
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
  const request = async (method, path, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries()).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ");
    }
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf && !headers["X-CSRF-Token"]) headers["X-CSRF-Token"] = csrf;
    }
    if (body !== null) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body !== null ? JSON.stringify(body) : undefined });
    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json };
  };
  return { request, initCsrf: () => request("GET", "/api/auth/csrf-token") };
};

let server;
let baseUrl;
const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}), Organization.deleteMany({}), OrganizationMembership.deleteMany({}),
    Article.deleteMany({}), Newspaper.deleteMany({}), EditorialActivity.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();
  const app = createApp();
  await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); }); });
});

test.after(async () => {
  await clearCollections();
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Reporter can manage own articles only; cannot review/publish or access cross-org/others", async () => {
  const password = "Pressora!2026Reporter";
  const adminA = createClient(baseUrl);
  const reporterA = createClient(baseUrl);
  const reporterA2 = createClient(baseUrl);
  const editorA = createClient(baseUrl);
  const chiefA = createClient(baseUrl);
  const adminB = createClient(baseUrl);
  const reporterB = createClient(baseUrl);

  const register = async (client, email, fullName) => {
    await client.initCsrf();
    const res = await client.request("POST", "/api/auth/register", { fullName, email, password, confirmPassword: password, acceptTerms: true });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  };

  await register(adminA, "rep-a-admin@pressora.test", "Admin A");
  await register(reporterA, "rep-a-reporter@pressora.test", "Reporter A");
  await register(reporterA2, "rep-a-reporter2@pressora.test", "Reporter A2");
  await register(editorA, "rep-a-editor@pressora.test", "Editor A");
  await register(chiefA, "rep-a-chief@pressora.test", "Chief A");
  await register(adminB, "rep-b-admin@pressora.test", "Admin B");
  await register(reporterB, "rep-b-reporter@pressora.test", "Reporter B");

  const mkOrg = async (client, name, slug) => {
    const res = await client.request("POST", "/api/organizations", { name, slug });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.data.organization.id;
  };
  const orgA = await mkOrg(adminA, "Reporter Org A", "reporter-org-a");
  const orgB = await mkOrg(adminB, "Reporter Org B", "reporter-org-b");

  const makeMember = async (email, role, orgId) => {
    const user = await User.findOne({ email });
    await OrganizationMembership.create({ organization: new mongoose.Types.ObjectId(orgId), user: user._id, role, status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date() });
    return user;
  };

  const reporterAUser = await makeMember("rep-a-reporter@pressora.test", "Reporter", orgA);
  const reporterA2User = await makeMember("rep-a-reporter2@pressora.test", "Reporter", orgA);
  const editorAUser = await makeMember("rep-a-editor@pressora.test", "Editor", orgA);
  const chiefAUser = await makeMember("rep-a-chief@pressora.test", "ChiefEditor", orgA);
  const reporterBUser = await makeMember("rep-b-reporter@pressora.test", "Reporter", orgB);
  const adminAUser = await User.findOne({ email: "rep-a-admin@pressora.test" });

  const np = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(orgA), name: "Reporter Paper", slug: "reporter-paper", language: "en",
    distribution: { state: "Maharashtra", stateCode: "MH", district: "Mumbai" }, createdBy: adminAUser._id,
  });

  // Dashboard access for Reporter
  const dash = await reporterA.request("GET", "/api/dashboard/overview");
  assert.equal(dash.status, 200, JSON.stringify(dash.body));
  const orgIdReturned = dash.body?.data?.overview?.organization?.id || dash.body?.data?.overview?.organization?._id || dash.body?.data?.organization?.id;
  assert.equal(String(orgIdReturned), String(orgA));

  // Reporter can create own draft
  const create = await reporterA.request("POST", "/api/articles", {
    title: "Reporter own draft", section: "News", status: ARTICLE_STATUSES.DRAFT, newspaperId: String(np._id),
    summary: "Draft summary", content: "Draft content body",
  });
  assert.equal(create.status, 201, JSON.stringify(create.body));
  const ownArticleId = create.body?.data?.article?.id || create.body?.data?.article?._id || create.body?.data?.id;
  assert.ok(ownArticleId, JSON.stringify(create.body));

  // Reporter can edit own draft
  const edit = await reporterA.request("PATCH", `/api/articles/${ownArticleId}`, {
    title: "Reporter own draft updated", summary: "Updated summary", content: "Updated content",
    expectedVersion: create.body?.data?.article?.workflowVersion ?? 1,
  });
  assert.equal(edit.status, 200, JSON.stringify(edit.body));
  assert.equal(edit.body?.data?.article?.title, "Reporter own draft updated");

  // Reporter can submit own draft
  const submit = await reporterA.request("POST", `/api/articles/${ownArticleId}/submit`, {
    expectedVersion: edit.body?.data?.article?.workflowVersion,
  });
  assert.equal(submit.status, 200, JSON.stringify(submit.body));
  assert.equal(submit.body?.data?.article?.status, ARTICLE_STATUSES.SUBMITTED);

  // Reporter cannot approve/publish (no permission / role gate)
  const approve = await reporterA.request("POST", `/api/articles/${ownArticleId}/approve`, { expectedVersion: submit.body?.data?.article?.workflowVersion });
  assert.equal(approve.status, 403, JSON.stringify(approve.body));
  const publish = await reporterA.request("POST", `/api/articles/${ownArticleId}/publish`, { expectedVersion: submit.body?.data?.article?.workflowVersion });
  assert.equal(publish.status, 403, JSON.stringify(publish.body));

  // Another reporter's article in same org: Reporter A cannot edit/submit it
  const otherArticle = await Article.create({
    organization: new mongoose.Types.ObjectId(orgA), author: reporterA2User._id, title: "Other reporter article", section: "News",
    newspaper: np._id, status: ARTICLE_STATUSES.DRAFT, workflowVersion: 1,
  });
  const editOther = await reporterA.request("PATCH", `/api/articles/${otherArticle._id.toString()}`, {
    title: "Hijack", summary: "x", content: "y", expectedVersion: 1,
  });
  assert.ok([403, 404].includes(editOther.status), JSON.stringify(editOther.body));
  const submitOther = await reporterA.request("POST", `/api/articles/${otherArticle._id.toString()}/submit`, { expectedVersion: 1 });
  assert.ok([403, 404].includes(submitOther.status), JSON.stringify(submitOther.body));

  // List shows only own articles for Reporter
  const list = await reporterA.request("GET", "/api/articles");
  assert.equal(list.status, 200, JSON.stringify(list.body));
  const ids = (list.body?.data?.articles || []).map((a) => String(a.id || a._id));
  assert.ok(ids.includes(String(ownArticleId)));
  assert.ok(!ids.includes(String(otherArticle._id))); // other reporter's article not visible

  // Cross-org access denied
  const articleB = await Article.create({
    organization: new mongoose.Types.ObjectId(orgB), author: reporterBUser._id, title: "Org B article", section: "News",
    status: ARTICLE_STATUSES.DRAFT, workflowVersion: 1,
  });
  const crossRead = await reporterA.request("GET", `/api/articles/${articleB._id.toString()}`);
  assert.ok([403, 404].includes(crossRead.status), JSON.stringify(crossRead.body));
  const crossEdit = await reporterA.request("PATCH", `/api/articles/${articleB._id.toString()}`, { title: "Cross-org hijack attempt", summary: "s", content: "c", expectedVersion: 1 });
  assert.ok([403, 404].includes(crossEdit.status), JSON.stringify(crossEdit.body));

  // Reporter cannot perform admin/owner action
  const settings = await reporterA.request("PATCH", `/api/organizations/${orgA}`, { name: "Hijack" });
  assert.equal(settings.status, 403, JSON.stringify(settings.body));

  // Editor and ChiefEditor regression: still can start review on submitted article
  const reviewStart = await editorA.request("POST", `/api/articles/${ownArticleId}/start-review`, {
    expectedVersion: submit.body?.data?.article?.workflowVersion,
  });
  assert.equal(reviewStart.status, 200, JSON.stringify(reviewStart.body));
  assert.equal(reviewStart.body?.data?.article?.status, ARTICLE_STATUSES.UNDER_REVIEW);

  // ChiefEditor can request changes (regression)
  const articleForChief = await Article.create({
    organization: new mongoose.Types.ObjectId(orgA), author: adminAUser._id, title: "Chief review target", section: "News",
    status: ARTICLE_STATUSES.SUBMITTED, workflowVersion: 1, submittedAt: new Date(), submittedBy: adminAUser._id,
  });
  const chiefStart = await chiefA.request("POST", `/api/articles/${articleForChief._id.toString()}/start-review`, { expectedVersion: 1 });
  assert.equal(chiefStart.status, 200, JSON.stringify(chiefStart.body));
  const chiefReq = await chiefA.request("POST", `/api/articles/${articleForChief._id.toString()}/request-changes`, { comment: "Fix it", expectedVersion: chiefStart.body?.data?.article?.workflowVersion });
  assert.equal(chiefReq.status, 200, JSON.stringify(chiefReq.body));
});
