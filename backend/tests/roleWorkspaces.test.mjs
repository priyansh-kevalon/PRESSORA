import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import AdvertisingInventory from "../src/models/AdvertisingInventory.js";
import CollectionCenter from "../src/models/CollectionCenter.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import Newspaper from "../src/models/Newspaper.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import ScopedAssignment, {
  SCOPED_ASSIGNMENT_STATUSES,
} from "../src/models/ScopedAssignment.js";
import VerificationActivity from "../src/models/VerificationActivity.js";
import VerificationReport from "../src/models/VerificationReport.js";
import User from "../src/models/User.js";
import { SCOPE_TYPES } from "../src/config/scopeTypes.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_role_workspaces_test";

const createClient = (baseUrl) => {
  const cookies = new Map();
  const request = async (method, path, body = null, organizationId = "") => {
    const headers = {};
    if (cookies.size) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
        .join("; ");
    }
    if (organizationId) headers["X-Organization-Id"] = String(organizationId);
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }
    if (body !== null) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === null ? undefined : JSON.stringify(body),
    });
    for (const raw of response.headers.getSetCookie?.() || []) {
      const [pair] = raw.split(";");
      const index = pair.indexOf("=");
      if (index < 0) continue;
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      if (value) cookies.set(name, decodeURIComponent(value));
      else cookies.delete(name);
    }
    return { status: response.status, body: await response.json() };
  };
  return { request };
};

let server;
let baseUrl;

const clearCollections = async () => {
  await Promise.all([
    AdvertisingInventory.deleteMany({}),
    CollectionCenter.deleteMany({}),
    ScopedAssignment.deleteMany({}),
    VerificationActivity.deleteMany({}),
    VerificationReport.deleteMany({}),
    EditorialActivity.deleteMany({}),
    Article.deleteMany({}),
    Newspaper.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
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

test("staff workspaces enforce their role permissions, organization boundaries, and collection scope", async () => {
  const password = "RolePanels!2026";
  const clients = {};
  const emails = [
    "roles-admin-a@pressora.test",
    "roles-admin-b@pressora.test",
    "roles-advertising@pressora.test",
    "roles-collection-manager@pressora.test",
    "roles-collection-operator@pressora.test",
    "roles-verification-officer@pressora.test",
    "roles-verification-supervisor@pressora.test",
    "roles-auditor@pressora.test",
    "roles-draw-officer@pressora.test",
    "roles-other-officer@pressora.test",
  ];
  for (const email of emails) {
    clients[email] = createClient(baseUrl);
    const client = clients[email];
    await client.request("GET", "/api/auth/csrf-token");
    const response = await client.request("POST", "/api/auth/register", {
      fullName: email.split("@")[0],
      email,
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
  }
  const userByEmail = new Map(
    (await User.find({ email: { $in: emails } })).map((user) => [user.email, user])
  );
  const adminA = clients[emails[0]];
  const adminB = clients[emails[1]];
  const orgAResponse = await adminA.request("POST", "/api/organizations", {
    name: "Role Workspace Org A",
    slug: "role-workspace-org-a",
  });
  const orgBResponse = await adminB.request("POST", "/api/organizations", {
    name: "Role Workspace Org B",
    slug: "role-workspace-org-b",
  });
  assert.equal(orgAResponse.status, 201, JSON.stringify(orgAResponse.body));
  assert.equal(orgBResponse.status, 201, JSON.stringify(orgBResponse.body));
  const orgA = orgAResponse.body.data.organization.id;
  const orgB = orgBResponse.body.data.organization.id;
  const emailRolePairs = [
    [emails[2], "AdvertisingManager"],
    [emails[3], "CollectionManager"],
    [emails[4], "CollectionOperator"],
    [emails[5], "VerificationOfficer"],
    [emails[6], "VerificationSupervisor"],
    [emails[7], "Auditor"],
    [emails[8], "DrawOfficer"],
    [emails[9], "VerificationOfficer"],
  ];
  const memberships = new Map();
  for (const [email, role] of emailRolePairs) {
    const membership = await OrganizationMembership.create({
      organization: orgA,
      user: userByEmail.get(email)._id,
      role,
      status: MEMBERSHIP_STATUSES.ACTIVE,
      joinedAt: new Date(),
    });
    memberships.set(email, membership);
  }
  const clientFor = (email) => clients[email];
  const managerEmail = emails[3];
  const operatorEmail = emails[4];
  const officerEmail = emails[5];
  const supervisorEmail = emails[6];
  const auditorEmail = emails[7];
  const drawEmail = emails[8];

  const paperA = await Newspaper.create({
    organization: orgA,
    name: "Role Workspace Paper A",
    slug: "role-workspace-paper-a",
    language: "English",
    createdBy: userByEmail.get(emails[0])._id,
  });
  const articleA = await Article.create({
    organization: orgA,
    newspaper: paperA._id,
    author: userByEmail.get(emails[0])._id,
    title: "Role workspace editorial boundary",
    content: "Published workflow must remain restricted to authorized editorial roles.",
    status: ARTICLE_STATUSES.DRAFT,
  });
  for (const [email] of emailRolePairs) {
    const approval = await clientFor(email).request(
      "POST",
      `/api/articles/${articleA._id}/approve`,
      { expectedVersion: articleA.workflowVersion },
      orgA
    );
    assert.equal(approval.status, 403, `${email} must not approve articles.`);
  }

  const advertising = clientFor(emails[2]);
  const inventoryResponse = await advertising.request(
    "POST",
    "/api/advertising/inventory",
    {
      newspaperId: paperA._id,
      placement: "front_page",
      label: "Front-page slot",
      startsOn: "2026-04-01",
      endsOn: "2026-04-30",
      capacity: 2,
    },
    orgA
  );
  assert.equal(inventoryResponse.status, 201, JSON.stringify(inventoryResponse.body));
  const inventoryId = inventoryResponse.body.data.inventory._id;
  const campaign = await advertising.request(
    "POST",
    `/api/advertising/inventory/${inventoryId}/campaigns`,
    {
      advertiserName: "Local Advertiser",
      title: "Spring campaign",
      startsOn: "2026-04-01",
      endsOn: "2026-04-10",
      slots: 1,
    },
    orgA
  );
  assert.equal(campaign.status, 201, JSON.stringify(campaign.body));
  const deactivate = await advertising.request(
    "PATCH",
    `/api/advertising/inventory/${inventoryId}`,
    { isActive: false },
    orgA
  );
  assert.equal(deactivate.status, 409);
  assert.equal(
    (await advertising.request("GET", "/api/advertising/dashboard", null, orgB)).status,
    403
  );

  const centerAResponse = await adminA.request(
    "POST",
    "/api/collection/centers",
    { name: "Collection Center A", code: "CENTER-A", region: "North" },
    orgA
  );
  const centerBResponse = await adminA.request(
    "POST",
    "/api/collection/centers",
    { name: "Collection Center B", code: "CENTER-B", region: "South" },
    orgA
  );
  assert.equal(centerAResponse.status, 201);
  assert.equal(centerBResponse.status, 201);
  const centerA = centerAResponse.body.data.center;
  const centerB = centerBResponse.body.data.center;
  const assignmentRows = [
    [emails[3], SCOPE_TYPES.COLLECTION_CENTER, centerA._id, memberships.get(emails[3])],
    [emails[4], SCOPE_TYPES.COLLECTION_CENTER, centerA._id, memberships.get(emails[4])],
    [emails[5], SCOPE_TYPES.PUBLICATION, paperA._id, memberships.get(emails[5])],
  ];
  for (const [email, scopeType, scopeRef, membership] of assignmentRows) {
    await ScopedAssignment.create({
      organization: orgA,
      membership: membership._id,
      user: userByEmail.get(email)._id,
      role: membership.role,
      scopeType,
      scopeRef,
      status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
      assignedBy: userByEmail.get(emails[0])._id,
    });
  }

  const manager = clientFor(managerEmail);
  const centers = await manager.request("GET", "/api/collection/centers", null, orgA);
  assert.equal(centers.status, 200);
  assert.deepEqual(centers.body.data.centers.map((center) => center._id), [String(centerA._id)]);
  assert.equal(
    (await manager.request("POST", "/api/collection/centers", {
      name: "Unauthorized Center",
      code: "CENTER-X",
    }, orgA)).status,
    403
  );
  const operator = clientFor(operatorEmail);
  const submission = await operator.request(
    "POST",
    "/api/collection/submissions",
    {
      centerId: centerA._id,
      headline: "Local council submits a public notice",
      content: "Details for the assigned collection center.",
      sourceName: "Community desk",
    },
    orgA
  );
  assert.equal(submission.status, 201, JSON.stringify(submission.body));
  const submissionId = submission.body.data.submission._id;
  assert.equal(
    (await operator.request(
      "PATCH",
      `/api/collection/submissions/${submissionId}/status`,
      { status: "accepted" },
      orgA
    )).status,
    403
  );
  assert.equal(
    (await manager.request("GET", `/api/collection/submissions?centerId=${centerB._id}`, null, orgA)).status,
    403
  );
  const accepted = await manager.request(
    "PATCH",
    `/api/collection/submissions/${submissionId}/status`,
    { status: "accepted" },
    orgA
  );
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(
    (await manager.request("POST", `/api/articles/${articleA._id}/publish`, {
      expectedVersion: articleA.workflowVersion,
    }, orgA)).status,
    403
  );

  const officer = clientFor(officerEmail);
  const supervisor = clientFor(supervisorEmail);
  const report = await VerificationReport.create({
    organization: orgA,
    article: articleA._id,
    triggeredBy: userByEmail.get(emails[0])._id,
    articleSnapshotHash: "role-workspace-hash",
    assignedOfficer: userByEmail.get(officerEmail)._id,
  });
  const unassignedReport = await VerificationReport.create({
    organization: orgA,
    article: articleA._id,
    triggeredBy: userByEmail.get(emails[0])._id,
    articleSnapshotHash: "role-workspace-unassigned-hash",
  });
  assert.equal(
    (await officer.request("GET", `/api/verification/reports/${report._id}`, null, orgA)).status,
    200
  );
  assert.equal(
    (await officer.request("GET", `/api/verification/reports/${unassignedReport._id}`, null, orgA)).status,
    403
  );
  assert.equal(
    (await officer.request("POST", `/api/verification/reports/${unassignedReport._id}/assignment`, {
      officerId: userByEmail.get(officerEmail)._id,
      expectedVersion: 0,
    }, orgA)).status,
    403
  );
  const assignment = await supervisor.request(
    "POST",
    `/api/verification/reports/${unassignedReport._id}/assignment`,
    { officerId: userByEmail.get(officerEmail)._id, expectedVersion: 0 },
    orgA
  );
  assert.equal(assignment.status, 200, JSON.stringify(assignment.body));
  assert.equal(
    (await supervisor.request("GET", `/api/verification/reports/${report._id}`, null, orgB)).status,
    403
  );
  assert.equal(
    (await officer.request("POST", `/api/articles/${articleA._id}/publish`, {
      expectedVersion: articleA.workflowVersion,
    }, orgA)).status,
    403
  );

  await EditorialActivity.create({
    organization: orgA,
    actor: userByEmail.get(emails[0])._id,
    action: "test.audit.record",
    summary: "Read-only audit fixture.",
  });
  const auditor = clientFor(auditorEmail);
  const audit = await auditor.request("GET", "/api/audit/history", null, orgA);
  assert.equal(audit.status, 200, JSON.stringify(audit.body));
  assert.ok(audit.body.data.records.some((entry) => entry.action === "test.audit.record"));
  assert.equal(
    (await auditor.request("POST", `/api/articles/${articleA._id}/publish`, {
      expectedVersion: articleA.workflowVersion,
    }, orgA)).status,
    403
  );

  const drawAssignment = await ScopedAssignment.create({
    organization: orgA,
    membership: memberships.get(drawEmail)._id,
    user: userByEmail.get(drawEmail)._id,
    role: "DrawOfficer",
    scopeType: SCOPE_TYPES.PUBLICATION,
    scopeRef: paperA._id,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
    assignedBy: userByEmail.get(emails[0])._id,
  });
  const draw = clientFor(drawEmail);
  const ownAssignments = await draw.request("GET", "/api/draw/assignments", null, orgA);
  assert.equal(ownAssignments.status, 200);
  assert.deepEqual(ownAssignments.body.data.assignments.map((item) => item._id), [
    String(drawAssignment._id),
  ]);
  assert.equal(
    (await draw.request("GET", "/api/draw/assignments", null, orgB)).status,
    403
  );
  assert.equal(
    (await clientFor(emails[9]).request("GET", "/api/verification/reports", null, orgA)).status,
    200
  );
  assert.equal(
    (await manager.request("GET", "/api/collection/centers", null, orgB)).status,
    403
  );
});
