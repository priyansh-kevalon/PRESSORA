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
  "mongodb://127.0.0.1:27017/pressora_chief_editor_panel_test";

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

test("ChiefEditor can review/assign in own org, is blocked cross-org, and Editor behavior remains intact", async () => {
  const password = "Pressora!2026Chief";
  const adminA = createClient(baseUrl);
  const chiefA = createClient(baseUrl);
  const editorA = createClient(baseUrl);
  const reporterA = createClient(baseUrl);
  const journalistA = createClient(baseUrl);
  const adminB = createClient(baseUrl);
  const chiefB = createClient(baseUrl);

  const register = async (client, email, fullName) => {
    await client.initCsrf();
    const res = await client.request("POST", "/api/auth/register", { fullName, email, password, confirmPassword: password, acceptTerms: true });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  };

  await register(adminA, "chief-a-admin@pressora.test", "Admin A");
  await register(chiefA, "chief-a-chief@pressora.test", "Chief A");
  await register(editorA, "chief-a-editor@pressora.test", "Editor A");
  await register(reporterA, "chief-a-reporter@pressora.test", "Reporter A");
  await register(journalistA, "chief-a-journalist@pressora.test", "Journalist A");
  await register(adminB, "chief-b-admin@pressora.test", "Admin B");
  await register(chiefB, "chief-b-chief@pressora.test", "Chief B");

  const mkOrg = async (client, name, slug) => {
    const res = await client.request("POST", "/api/organizations", { name, slug });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.data.organization.id;
  };
  const orgA = await mkOrg(adminA, "Chief Org A", "chief-org-a");
  const orgB = await mkOrg(adminB, "Chief Org B", "chief-org-b");

  const makeMember = async (email, role, orgId) => {
    const user = await User.findOne({ email });
    await OrganizationMembership.create({ organization: new mongoose.Types.ObjectId(orgId), user: user._id, role, status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date() });
    return user;
  };

  const chiefAUser = await makeMember("chief-a-chief@pressora.test", "ChiefEditor", orgA);
  const editorAUser = await makeMember("chief-a-editor@pressora.test", "Editor", orgA);
  await makeMember("chief-a-reporter@pressora.test", "Reporter", orgA);
  await makeMember("chief-a-journalist@pressora.test", "Journalist", orgA);
  const chiefBUser = await makeMember("chief-b-chief@pressora.test", "ChiefEditor", orgB);
  const adminAUser = await User.findOne({ email: "chief-a-admin@pressora.test" });

  const np = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(orgA), name: "Chief Paper", slug: "chief-paper", language: "en",
    distribution: { state: "Maharashtra", stateCode: "MH", district: "Mumbai" }, createdBy: adminAUser._id,
  });

  const articleA = await Article.create({
    organization: new mongoose.Types.ObjectId(orgA), author: adminAUser._id, title: "Chief review article", section: "News",
    newspaper: np._id, status: ARTICLE_STATUSES.SUBMITTED, workflowVersion: 1, submittedAt: new Date(), submittedBy: adminAUser._id,
  });
  const articleB = await Article.create({
    organization: new mongoose.Types.ObjectId(orgB), author: chiefBUser._id, title: "Other org article", section: "News",
    status: ARTICLE_STATUSES.SUBMITTED, workflowVersion: 1, submittedAt: new Date(), submittedBy: chiefBUser._id,
  });

  // Dashboard access (ChiefEditor is allowed)
  const dash = await chiefA.request("GET", "/api/dashboard/overview");
  assert.equal(dash.status, 200, JSON.stringify(dash.body));
  const orgIdReturned = dash.body?.data?.overview?.organization?.id || dash.body?.data?.overview?.organization?._id || dash.body?.data?.organization?.id;
  assert.equal(String(orgIdReturned), String(orgA));

  // List scoped to own org only
  const list = await chiefA.request("GET", `/api/articles?status=Submitted`);
  assert.equal(list.status, 200, JSON.stringify(list.body));
  const ids = (list.body?.data?.articles || []).map((a) => a.id);
  assert.ok(ids.includes(articleA._id.toString()));
  assert.ok(!ids.includes(articleB._id.toString()));

  // ChiefEditor can assign reviewer
  const assign = await chiefA.request("PATCH", `/api/articles/${articleA._id.toString()}/assign`, {
    reviewerId: editorAUser._id.toString(), expectedVersion: 1, note: "Please review",
  });
  assert.equal(assign.status, 200, JSON.stringify(assign.body));
  assert.ok([ARTICLE_STATUSES.SUBMITTED, ARTICLE_STATUSES.UNDER_REVIEW].includes(assign.body?.data?.article?.status));

  // ChiefEditor can start review on an unassigned submitted article and request changes (CAS enforced)
  const articleForReview = await Article.create({
    organization: new mongoose.Types.ObjectId(orgA), author: adminAUser._id, title: "Chief review flow article", section: "News",
    newspaper: np._id, status: ARTICLE_STATUSES.SUBMITTED, workflowVersion: 1, submittedAt: new Date(), submittedBy: adminAUser._id,
  });
  const startReview = await chiefA.request("POST", `/api/articles/${articleForReview._id.toString()}/start-review`, { expectedVersion: 1 });
  assert.equal(startReview.status, 200, JSON.stringify(startReview.body));
  assert.equal(startReview.body?.data?.article?.status, ARTICLE_STATUSES.UNDER_REVIEW);

  const requestChanges = await chiefA.request("POST", `/api/articles/${articleForReview._id.toString()}/request-changes`, {
    comment: "Needs source attribution",
    expectedVersion: startReview.body?.data?.article?.workflowVersion,
  });
  assert.equal(requestChanges.status, 200, JSON.stringify(requestChanges.body));
  assert.equal(requestChanges.body?.data?.article?.status, ARTICLE_STATUSES.CHANGES_REQUESTED);

  // Approve path: must not be an authz bypass (business/verification gate may reject with 4xx, but never 401/403 for permitted ChiefEditor)
  const articleApprove = await Article.create({
    organization: new mongoose.Types.ObjectId(orgA), author: adminAUser._id, title: "Chief approval article", section: "News",
    status: ARTICLE_STATUSES.UNDER_REVIEW, workflowVersion: 2, submittedAt: new Date(), submittedBy: adminAUser._id, assignedReviewer: chiefAUser._id,
  });
  const approve = await chiefA.request("POST", `/api/articles/${articleApprove._id.toString()}/approve`, { expectedVersion: 2, note: "Looks good" });
  assert.notEqual(approve.status, 401, JSON.stringify(approve.body));
  assert.notEqual(approve.status, 403, JSON.stringify(approve.body));
  assert.ok([200, 400, 409].includes(approve.status), JSON.stringify(approve.body));

  // No admin/owner action allowed
  const settings = await chiefA.request("PATCH", `/api/organizations/${orgA}`, { name: "Hijack" });
  assert.equal(settings.status, 403, JSON.stringify(settings.body));

  // Cross-org isolation
  const crossRead = await chiefA.request("GET", `/api/articles/${articleB._id.toString()}`);
  assert.ok([403, 404].includes(crossRead.status), JSON.stringify(crossRead.body));
  const crossAssign = await chiefA.request("PATCH", `/api/articles/${articleB._id.toString()}/assign`, { reviewerId: chiefAUser._id.toString(), expectedVersion: 1 });
  assert.ok([403, 404].includes(crossAssign.status), JSON.stringify(crossAssign.body));

  // Editor regression: existing Editor can still perform review actions
  const articleEditor = await Article.create({
    organization: new mongoose.Types.ObjectId(orgA), author: adminAUser._id, title: "Editor regression article", section: "News",
    status: ARTICLE_STATUSES.SUBMITTED, workflowVersion: 1, submittedAt: new Date(), submittedBy: adminAUser._id,
  });
  const editorStart = await editorA.request("POST", `/api/articles/${articleEditor._id.toString()}/start-review`, { expectedVersion: 1 });
  assert.equal(editorStart.status, 200, JSON.stringify(editorStart.body));
  assert.equal(editorStart.body?.data?.article?.status, ARTICLE_STATUSES.UNDER_REVIEW);

  // ChiefEditor verification access: allowed for another author's article in own org,
  // denied cross-org, and unauthorized/other-author roles remain denied
  const chiefOwnOrgVerification = await chiefA.request("GET", `/api/verification/articles/${articleA._id.toString()}`);
  assert.equal(chiefOwnOrgVerification.status, 200, JSON.stringify(chiefOwnOrgVerification.body));
  const chiefCrossOrgVerification = await chiefA.request("GET", `/api/verification/articles/${articleB._id.toString()}`);
  assert.equal(chiefCrossOrgVerification.status, 404, JSON.stringify(chiefCrossOrgVerification.body));
  const reporterVerificationDenied = await reporterA.request("GET", `/api/verification/articles/${articleA._id.toString()}`);
  assert.equal(reporterVerificationDenied.status, 403, JSON.stringify(reporterVerificationDenied.body));
  const journalistOtherVerificationDenied = await journalistA.request("GET", `/api/verification/articles/${articleA._id.toString()}`);
  assert.equal(journalistOtherVerificationDenied.status, 403, JSON.stringify(journalistOtherVerificationDenied.body));

  // Audit/activity recorded
  const activities = await EditorialActivity.find({ organization: new mongoose.Types.ObjectId(orgA) }).lean();
  assert.ok(activities.length > 0);
});
