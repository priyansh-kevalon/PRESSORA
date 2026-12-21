import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, { MEMBERSHIP_STATUSES } from "../src/models/OrganizationMembership.js";
import Newspaper from "../src/models/Newspaper.js";
import Edition, { EDITION_STATUSES } from "../src/models/Edition.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import ScopedAssignment, { SCOPED_ASSIGNMENT_STATUSES } from "../src/models/ScopedAssignment.js";
import EditionProductionReport from "../src/models/EditionProductionReport.js";
import { SCOPE_TYPES } from "../src/config/scopeTypes.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_designer_prepress_test";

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
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Newspaper.deleteMany({}),
    Edition.deleteMany({}),
    Article.deleteMany({}),
    ScopedAssignment.deleteMany({}),
    EditionProductionReport.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await clearCollections();
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("Designer/Prepress scoped workspaces enforce permissions and org/scope isolation", async (t) => {
  const password = "Pressora!2026DP";
  const admin = createClient(baseUrl);
  const designer = createClient(baseUrl);
  const prepress = createClient(baseUrl);
  const editor = createClient(baseUrl);
  const reporter = createClient(baseUrl);
  const editionMgr = createClient(baseUrl);
  const otherOrgAdmin = createClient(baseUrl);

  const register = async (client, email, fullName) => {
    await client.initCsrf();
    const res = await client.request("POST", "/api/auth/register", { fullName, email, password, confirmPassword: password, acceptTerms: true });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  };
  await register(admin, "dp-admin@pressora.test", "Admin");
  await register(designer, "dp-designer@pressora.test", "Designer");
  await register(prepress, "dp-prepress@pressora.test", "Prepress");
  await register(editor, "dp-editor@pressora.test", "Editor");
  await register(reporter, "dp-reporter@pressora.test", "Reporter");
  await register(editionMgr, "dp-editionmgr@pressora.test", "Edition Manager");
  await register(otherOrgAdmin, "dp-other@pressora.test", "Other Admin");

  const orgARes = await admin.request("POST", "/api/organizations", { name: "DP Org A", slug: "dp-org-a" });
  assert.equal(orgARes.status, 201, JSON.stringify(orgARes.body));
  const orgAId = orgARes.body.data.organization.id;
  const orgBRes = await otherOrgAdmin.request("POST", "/api/organizations", { name: "DP Org B", slug: "dp-org-b" });
  assert.equal(orgBRes.status, 201, JSON.stringify(orgBRes.body));
  const orgBId = orgBRes.body.data.organization.id;

  const adminUser = await User.findOne({ email: "dp-admin@pressora.test" }).select("_id");
  const designerUser = await User.findOne({ email: "dp-designer@pressora.test" }).select("_id");
  const prepressUser = await User.findOne({ email: "dp-prepress@pressora.test" }).select("_id");
  const reporterUser = await User.findOne({ email: "dp-reporter@pressora.test" }).select("_id");
  const editionMgrUser = await User.findOne({ email: "dp-editionmgr@pressora.test" }).select("_id");
  const otherAdminUser = await User.findOne({ email: "dp-other@pressora.test" }).select("_id");

  const [designerMem, prepressMem] = await Promise.all([
    OrganizationMembership.create({ organization: orgAId, user: designerUser._id, role: "Designer", status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date() }),
    OrganizationMembership.create({ organization: orgAId, user: prepressUser._id, role: "PrepressOperator", status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date() }),
  ]);
  await Promise.all([
    OrganizationMembership.create({ organization: orgAId, user: (await User.findOne({email:"dp-editor@pressora.test"}))._id, role: "Editor", status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date() }),
    OrganizationMembership.create({ organization: orgAId, user: reporterUser._id, role: "Reporter", status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date() }),
    OrganizationMembership.create({ organization: orgAId, user: editionMgrUser._id, role: "EditionManager", status: MEMBERSHIP_STATUSES.ACTIVE, joinedAt: new Date() }),
  ]);

  const paperA = await Newspaper.create({ organization: new mongoose.Types.ObjectId(orgAId), name: "Assigned Paper", slug: "assigned-paper", language: "English", createdBy: adminUser._id, distribution: { state: "Maharashtra", stateCode: "MH", district: "Pune" } });
  const paperB = await Newspaper.create({ organization: new mongoose.Types.ObjectId(orgAId), name: "Other Paper", slug: "other-paper", language: "English", createdBy: adminUser._id, distribution: { state: "Delhi", stateCode: "DL", district: "New Delhi" } });
  const editionAssigned = await Edition.create({ organization: new mongoose.Types.ObjectId(orgAId), newspaper: paperA._id, name: "Assigned Edition", editionCode: "AS-1", publicationDate: new Date("2026-03-01T00:00:00.000Z"), language: "English", status: EDITION_STATUSES.APPROVED, createdBy: adminUser._id });
  const editionOther = await Edition.create({ organization: new mongoose.Types.ObjectId(orgAId), newspaper: paperB._id, name: "Other Edition", editionCode: "OT-1", publicationDate: new Date("2026-03-01T00:00:00.000Z"), language: "English", status: EDITION_STATUSES.IN_PROGRESS, createdBy: adminUser._id });

  const otherPaper = await Newspaper.create({ organization: new mongoose.Types.ObjectId(orgBId), name: "B Paper", slug: "b-paper", language: "English", createdBy: otherAdminUser._id });
  const otherEdition = await Edition.create({ organization: new mongoose.Types.ObjectId(orgBId), newspaper: otherPaper._id, name: "B Edition", editionCode: "B-1", publicationDate: new Date("2026-03-01T00:00:00.000Z"), language: "English", status: EDITION_STATUSES.APPROVED, createdBy: otherAdminUser._id });

  await ScopedAssignment.create({ organization: orgAId, membership: designerMem._id, user: designerUser._id, role: "Designer", scopeType: SCOPE_TYPES.PUBLICATION, scopeRef: paperA._id, status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE, assignedBy: adminUser._id });
  await ScopedAssignment.create({ organization: orgAId, membership: prepressMem._id, user: prepressUser._id, role: "PrepressOperator", scopeType: SCOPE_TYPES.EDITION, scopeRef: editionAssigned._id, status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE, assignedBy: adminUser._id });
  await ScopedAssignment.create({ organization: orgAId, membership: (await OrganizationMembership.findOne({ organization: orgAId, user: editionMgrUser._id }))._id, user: editionMgrUser._id, role: "EditionManager", scopeType: SCOPE_TYPES.EDITION, scopeRef: editionAssigned._id, status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE, assignedBy: adminUser._id });
  await ScopedAssignment.create({ organization: orgAId, membership: prepressMem._id, user: prepressUser._id, role: "PrepressOperator", scopeType: SCOPE_TYPES.EDITION, scopeRef: editionOther._id, status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE, assignedBy: adminUser._id });

  const article = await Article.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    newspaper: paperA._id,
    author: reporterUser._id,
    title: "Assigned article title for prepress checks",
    summary: "Summary for article",
    content: "Long enough content for article workflow checks in prepress/designer tests.",
    category: null,
    status: ARTICLE_STATUSES.APPROVED,
    workflowVersion: 1,
  });

  const headersA = { "X-Organization-Id": orgAId };
  const headersB = { "X-Organization-Id": orgBId };

  await t.test("dashboard access is role-specific and scoped", async () => {
    const d = await designer.request("GET", "/api/dashboard/overview", null, { headers: headersA });
    const p = await prepress.request("GET", "/api/dashboard/overview", null, { headers: headersA });
    assert.equal(d.status, 200, JSON.stringify(d.body));
    assert.equal(p.status, 200, JSON.stringify(p.body));
    assert.equal(d.body?.data?.role, "Designer");
    assert.equal(p.body?.data?.role, "PrepressOperator");

    const dEd = await designer.request("GET", "/api/editions?limit=50", null, { headers: headersA });
    const pEd = await prepress.request("GET", "/api/editions?limit=50", null, { headers: headersA });
    assert.equal(dEd.status, 200);
    assert.equal(pEd.status, 200);
    const dIds = (dEd.body?.data?.editions || []).map((e) => e.id);
    const pIds = (pEd.body?.data?.editions || []).map((e) => e.id);
    assert.ok(dIds.includes(String(editionAssigned._id)));
    assert.ok(!dIds.includes(String(editionOther._id)));
    assert.deepEqual(pIds, [String(editionAssigned._id)]);
    const prepressUnapproved = await prepress.request("GET", `/api/editions/${editionOther._id}/pages`, null, { headers: headersA });
    assert.equal(prepressUnapproved.status, 403, JSON.stringify(prepressUnapproved.body));
  });

  await t.test("Designer can manage assigned page layouts and preview, but not templates/edition metadata", async () => {
    const listPages = await designer.request("GET", `/api/editions/${editionAssigned._id}/pages`, null, { headers: headersA });
    assert.equal(listPages.status, 200, JSON.stringify(listPages.body));

    const createPage = await designer.request("POST", `/api/editions/${editionAssigned._id}/pages`, { templateId: null, elements: [], pageNumber: 1 }, { headers: headersA });
    assert.equal(createPage.status, 201, JSON.stringify(createPage.body));
    const page = createPage.body?.data?.page || createPage.body?.data;
    const pageId = page?._id || page?.id;
    assert.ok(pageId);

    const updatePage = await designer.request("PATCH", `/api/editions/${editionAssigned._id}/pages/${pageId}`, { elements: [{ type: "text", position: { x: 1, y: 1, width: 20, height: 10 }, text: { content: "Hello" } }] }, { headers: headersA });
    assert.equal(updatePage.status, 200, JSON.stringify(updatePage.body));

    const preview = await designer.request("GET", `/api/editions/${editionAssigned._id}/pages/export`, null, { headers: headersA });
    assert.equal(preview.status, 200, JSON.stringify(preview.body));

    const templates = await designer.request("GET", "/api/templates?status=All", null, { headers: headersA });
    assert.equal(templates.status, 200, JSON.stringify(templates.body));

    const createTemplate = await designer.request("POST", "/api/templates", { name: "Designer Template", category: "Custom", pageSize: "A4", orientation: "portrait", elements: [] }, { headers: headersA });
    assert.equal(createTemplate.status, 403, JSON.stringify(createTemplate.body));

    const updateEdition = await designer.request("PATCH", `/api/editions/${editionAssigned._id}`, { name: "Hijack", expectedVersion: 1 }, { headers: headersA });
    assert.equal(updateEdition.status, 403, JSON.stringify(updateEdition.body));

    const outOfScope = await designer.request("GET", `/api/editions/${editionOther._id}/pages`, null, { headers: headersA });
    assert.equal(outOfScope.status, 403, JSON.stringify(outOfScope.body));
    const designerFeedback = await designer.request("GET", `/api/editions/${editionAssigned._id}/production`, null, { headers: headersA });
    assert.equal(designerFeedback.status, 200, JSON.stringify(designerFeedback.body));
    const designerCheck = await designer.request("POST", `/api/editions/${editionAssigned._id}/production/check`, {}, { headers: headersA });
    assert.equal(designerCheck.status, 403, JSON.stringify(designerCheck.body));
  });

  await t.test("Prepress can preview/validate assigned pages but cannot mutate layouts or editions", async () => {
    const exportRes = await prepress.request("GET", `/api/editions/${editionAssigned._id}/pages/export`, null, { headers: headersA });
    assert.equal(exportRes.status, 200, JSON.stringify(exportRes.body));

    const check = await prepress.request("POST", `/api/editions/${editionAssigned._id}/production/check`, {}, { headers: headersA });
    assert.equal(check.status, 200, JSON.stringify(check.body));
    assert.equal(check.body?.data?.report?.latestCheck?.status, "needs_attention");
    assert.ok(check.body?.data?.report?.latestCheck?.issues?.length > 0);

    const issue = await prepress.request("POST", `/api/editions/${editionAssigned._id}/production/issues`, { description: "Confirm the plate alignment before handoff." }, { headers: headersA });
    assert.equal(issue.status, 201, JSON.stringify(issue.body));
    assert.equal(issue.body?.data?.report?.issueReports?.length, 1);
    const designerFeedback = await designer.request("GET", `/api/editions/${editionAssigned._id}/production`, null, { headers: headersA });
    assert.equal(designerFeedback.status, 200, JSON.stringify(designerFeedback.body));
    assert.equal(designerFeedback.body?.data?.report?.issueReports?.[0]?.description, "Confirm the plate alignment before handoff.");
    const editorFeedback = await editor.request("GET", `/api/editions/${editionAssigned._id}/production`, null, { headers: headersA });
    assert.equal(editorFeedback.status, 200, JSON.stringify(editorFeedback.body));

    const designerIssue = await designer.request("POST", `/api/editions/${editionAssigned._id}/production/issues`, { description: "Not allowed to report." }, { headers: headersA });
    assert.equal(designerIssue.status, 403, JSON.stringify(designerIssue.body));

    const createPage = await prepress.request("POST", `/api/editions/${editionAssigned._id}/pages`, { templateId: null, elements: [], pageNumber: 2 }, { headers: headersA });
    assert.equal(createPage.status, 403, JSON.stringify(createPage.body));

    const updateEdition = await prepress.request("PATCH", `/api/editions/${editionAssigned._id}`, { name: "Nope", expectedVersion: 1 }, { headers: headersA });
    assert.equal(updateEdition.status, 403, JSON.stringify(updateEdition.body));

    const outOfScope = await prepress.request("GET", `/api/editions/${editionOther._id}/pages/export`, null, { headers: headersA });
    assert.equal(outOfScope.status, 403, JSON.stringify(outOfScope.body));
    const crossOrgReport = await prepress.request("GET", `/api/editions/${otherEdition._id}/production`, null, { headers: headersB });
    assert.ok([401, 403, 404].includes(crossOrgReport.status), JSON.stringify(crossOrgReport.body));
    const templates = await prepress.request("GET", "/api/templates", null, { headers: headersA });
    assert.equal(templates.status, 403, JSON.stringify(templates.body));
  });

  await t.test("No unauthorized article approval or edition publishing for Designer/Prepress; cross-org denied", async () => {
    for (const client of [designer, prepress]) {
      const approve = await client.request("POST", `/api/articles/${article._id.toString()}/approve`, { expectedVersion: 1 }, { headers: headersA });
      assert.equal(approve.status, 403, JSON.stringify(approve.body));
      const publish = await client.request("POST", `/api/articles/${article._id.toString()}/publish`, { expectedVersion: 1 }, { headers: headersA });
      assert.equal(publish.status, 403, JSON.stringify(publish.body));
      const publishEdition = await client.request("POST", `/api/editions/${editionAssigned._id}/publish`, {}, { headers: headersA });
      assert.notEqual(publishEdition.status, 200, JSON.stringify(publishEdition.body));
      assert.notEqual(publishEdition.status, 201, JSON.stringify(publishEdition.body));
      const crossOrg = await client.request("GET", `/api/editions/${otherEdition._id}/pages`, null, { headers: headersB });
      assert.ok([401, 403, 404].includes(crossOrg.status), JSON.stringify(crossOrg.body));
    }
  });

  await t.test("Existing Editor/Reporter/EditionManager regressions remain intact", async () => {
    const edUpdate = await editor.request("PATCH", `/api/editions/${editionAssigned._id}`, { name: "Assigned Edition Updated", expectedVersion: 1 }, { headers: headersA });
    assert.equal(edUpdate.status, 200, JSON.stringify(edUpdate.body));

    const rep = await reporter.request("GET", "/api/dashboard/overview", null, { headers: headersA });
    assert.equal(rep.status, 200);
    const repPage = await reporter.request("GET", `/api/editions/${editionAssigned._id}/pages`, null, { headers: headersA });
    assert.equal(repPage.status, 403, JSON.stringify(repPage.body));

    const em = await editionMgr.request("GET", `/api/editions/${editionAssigned._id}/pages`, null, { headers: headersA });
    assert.equal(em.status, 200, JSON.stringify(em.body));
    const emOut = await editionMgr.request("GET", `/api/editions/${editionOther._id}/pages`, null, { headers: headersA });
    assert.equal(emOut.status, 403, JSON.stringify(emOut.body));

    const notifications = await editor.request("GET", "/api/notifications", null, { headers: headersA });
    assert.equal(notifications.status, 200, JSON.stringify(notifications.body));
    assert.ok((notifications.body?.data?.notifications || []).some((notification) => notification.type === "production.issue_reported"));
  });
});
