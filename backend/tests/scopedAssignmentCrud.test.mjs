import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import Newspaper from "../src/models/Newspaper.js";
import Edition from "../src/models/Edition.js";
import { EDITION_STATUSES } from "../src/models/Edition.js";
import ScopedAssignment from "../src/models/ScopedAssignment.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_scoped_panel_api_test";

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

  const request = async (method, path, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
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

    const response = await fetch(`${baseUrl}${path}`, {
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

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Newspaper.deleteMany({}),
    Edition.deleteMany({}),
    ScopedAssignment.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await clearCollections();
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("State/Edition Manager panel APIs and resource scope boundaries", async (t) => {
  const password = "Pressora!2026Panel";
  const adminClient = createClient(baseUrl);
  const adminOtherClient = createClient(baseUrl);
  const stateClient = createClient(baseUrl);
  const editionClient = createClient(baseUrl);
  const legacyClient = createClient(baseUrl);

  let orgId = "";
  let otherOrgId = "";
  let stateMembershipId = "";
  let editionMembershipId = "";
  let mhPaperId = "";
  let dlPaperId = "";
  let mhEditionId = "";
  let dlEditionId = "";

  const register = async (client, email, fullName) => {
    await client.initCsrf();
    const res = await client.request("POST", "/api/auth/register", {
      fullName,
      email,
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  };

  await register(adminClient, "panel-admin@pressora.test", "Panel Admin");
  await register(adminOtherClient, "panel-admin-other@pressora.test", "Other Admin");
  await register(stateClient, "panel-state@pressora.test", "State Manager");
  await register(editionClient, "panel-edition@pressora.test", "Edition Manager");
  await register(legacyClient, "panel-editor@pressora.test", "Legacy Editor");

  const createOrg = async (client, name, slug) => {
    const res = await client.request("POST", "/api/organizations", { name, slug });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.data;
  };

  const orgA = await createOrg(adminClient, "Panel Org A", "panel-org-a");
  const orgB = await createOrg(adminOtherClient, "Panel Org B", "panel-org-b");
  orgId = orgA.organization.id;
  otherOrgId = orgB.organization.id;

  const otherAdminUser = await User.findOne({
    email: "panel-admin-other@pressora.test",
  });
  const otherPaper = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(otherOrgId),
    name: "Other Org Paper",
    slug: "other-org-paper",
    language: "English",
    createdBy: otherAdminUser._id,
  });
  const otherEdition = await Edition.create({
    organization: new mongoose.Types.ObjectId(otherOrgId),
    newspaper: otherPaper._id,
    name: "Other Org Edition",
    editionCode: "OTHER-1",
    publicationDate: new Date("2026-02-01T00:00:00.000Z"),
    language: "English",
    createdBy: otherAdminUser._id,
  });

  const makeMember = async (email, role) => {
    const user = await User.findOne({ email });
    const membership = await OrganizationMembership.create({
      organization: new mongoose.Types.ObjectId(orgId),
      user: user._id,
      role,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });
    return membership;
  };

  const stateMembership = await makeMember("panel-state@pressora.test", "StateManager");
  const editionMembership = await makeMember("panel-edition@pressora.test", "EditionManager");
  stateMembershipId = stateMembership.id;
  editionMembershipId = editionMembership.id;
  await makeMember("panel-editor@pressora.test", "Editor");

  const adminUser = await User.findOne({ email: "panel-admin@pressora.test" });
  const mhPaper = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(orgId),
    name: "Maharashtra Herald",
    slug: "maharashtra-herald",
    language: "English",
    createdBy: adminUser._id,
    distribution: { state: "Maharashtra", stateCode: "MH", district: "Pune" },
  });
  const dlPaper = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(orgId),
    name: "Delhi Chronicle",
    slug: "delhi-chronicle",
    language: "English",
    createdBy: adminUser._id,
    distribution: { state: "Delhi", stateCode: "DL", district: "New Delhi" },
  });
  mhPaperId = mhPaper.id;
  dlPaperId = dlPaper.id;

  const mhEdition = await Edition.create({
    organization: new mongoose.Types.ObjectId(orgId),
    newspaper: mhPaper._id,
    name: "MH Morning",
    editionCode: "MH-MORN-1",
    publicationDate: new Date("2026-02-01T00:00:00.000Z"),
    language: "English",
    status: EDITION_STATUSES.IN_PROGRESS,
    createdBy: adminUser._id,
  });
  const dlEdition = await Edition.create({
    organization: new mongoose.Types.ObjectId(orgId),
    newspaper: dlPaper._id,
    name: "DL Morning",
    editionCode: "DL-MORN-1",
    publicationDate: new Date("2026-02-01T00:00:00.000Z"),
    language: "English",
    status: EDITION_STATUSES.IN_PROGRESS,
    createdBy: adminUser._id,
  });
  mhEditionId = mhEdition.id;
  dlEditionId = dlEdition.id;

  const orgHeaders = { "X-Organization-Id": orgId };

  await t.test("Scoped assignment CRUD enforces auth, CSRF, permissions, and org isolation", async () => {
    const path = `/api/organizations/${orgId}/scoped-assignments`;

    const anon = await createClient(baseUrl).request("GET", `${path}/me`);
    assert.equal(anon.status, 401);

    const stateCreate = await stateClient.request("POST", path, {
      membershipId: stateMembershipId,
      role: "StateManager",
      scopeType: "state",
      scopeKey: "MH",
    }, { headers: orgHeaders });
    assert.equal(stateCreate.status, 403, JSON.stringify(stateCreate.body));

    const edCreate = await editionClient.request("POST", path, {
      membershipId: editionMembershipId,
      role: "EditionManager",
      scopeType: "edition",
      scopeRef: mhEditionId,
    }, { headers: orgHeaders });
    assert.equal(edCreate.status, 403);

    const createdState = await adminClient.request("POST", path, {
      membershipId: stateMembershipId,
      role: "StateManager",
      scopeType: "state",
      scopeKey: "mh",
    }, { headers: orgHeaders });
    assert.equal(createdState.status, 201, JSON.stringify(createdState.body));
    assert.equal(createdState.body.data.assignment.scopeKey, "MH");
    const stateAssignmentId = createdState.body.data.assignment._id;

    const createdEdition = await adminClient.request("POST", path, {
      membershipId: editionMembershipId,
      role: "EditionManager",
      scopeType: "edition",
      scopeRef: mhEditionId,
    }, { headers: orgHeaders });
    assert.equal(createdEdition.status, 201, JSON.stringify(createdEdition.body));
    const editionAssignmentId = createdEdition.body.data.assignment._id;

    const invalidCombo = await adminClient.request("POST", path, {
      membershipId: editionMembershipId,
      role: "EditionManager",
      scopeType: "state",
      scopeKey: "MH",
    }, { headers: orgHeaders });
    assert.equal(invalidCombo.status, 400);

    const crossOrgScopeRef = await adminClient.request("POST", path, {
      membershipId: editionMembershipId,
      role: "EditionManager",
      scopeType: "edition",
      scopeRef: otherEdition.id,
    }, { headers: orgHeaders });
    assert.equal(crossOrgScopeRef.status, 403);

    const crossOrgActor = await adminOtherClient.request(
      "POST",
      `/api/organizations/${otherOrgId}/scoped-assignments`,
      {
        membershipId: editionMembershipId,
        role: "EditionManager",
        scopeType: "edition",
        scopeRef: mhEditionId,
      },
      { headers: { "X-Organization-Id": otherOrgId } }
    );
    assert.equal(crossOrgActor.status, 403);

    const mineState = await stateClient.request("GET", `${path}/me`, null, { headers: orgHeaders });
    assert.equal(mineState.status, 200);
    assert.equal(mineState.body.data.assignments.length, 1);
    assert.equal(mineState.body.data.assignments[0]._id, stateAssignmentId);

    const mineEdition = await editionClient.request("GET", `${path}/me`, null, { headers: orgHeaders });
    assert.equal(mineEdition.status, 200);
    assert.equal(mineEdition.body.data.assignments.length, 1);
    assert.equal(mineEdition.body.data.assignments[0]._id, editionAssignmentId);

    const listAsScoped = await stateClient.request("GET", path, null, { headers: orgHeaders });
    assert.equal(listAsScoped.status, 403);

    const listAsAdmin = await adminClient.request("GET", path, null, { headers: orgHeaders });
    assert.equal(listAsAdmin.status, 200);
    assert.ok(listAsAdmin.body.data.assignments.length >= 2);
    assert.ok(listAsAdmin.body.data.assignments.every(
      (a) => a.organization === orgId
    ));

    const crossOrgList = await adminOtherClient.request("GET", path, null, { headers: orgHeaders });
    assert.equal(crossOrgList.status, 403);

    const detail = await adminClient.request("GET", `${path}/${stateAssignmentId}`, null, { headers: orgHeaders });
    assert.equal(detail.status, 200);

    const patch = await adminClient.request("PATCH", `${path}/${stateAssignmentId}`, {
      scopeKey: "DL",
      notes: "Moved scope",
    }, { headers: orgHeaders });
    assert.equal(patch.status, 200, JSON.stringify(patch.body));
    assert.equal(patch.body.data.assignment.scopeKey, "DL");

    const patchBack = await adminClient.request("PATCH", `${path}/${stateAssignmentId}`, {
      scopeKey: "MH",
    }, { headers: orgHeaders });
    assert.equal(patchBack.status, 200);

    const revoke = await adminClient.request("DELETE", `${path}/${stateAssignmentId}`, null, { headers: orgHeaders });
    assert.equal(revoke.status, 200);
    assert.equal(revoke.body.data.assignment.status, "inactive");

    const revokedMine = await stateClient.request("GET", `${path}/me`, null, { headers: orgHeaders });
    assert.equal(revokedMine.body.data.assignments.length, 0);
  });

  await t.test("StateManager sees only assigned state publications and cannot cross boundaries", async () => {
    const path = `/api/organizations/${orgId}/scoped-assignments`;
    await adminClient.request("POST", path, {
      membershipId: stateMembershipId,
      role: "StateManager",
      scopeType: "state",
      scopeKey: "MH",
    }, { headers: orgHeaders });

    const list = await stateClient.request("GET", "/api/newspapers", null, { headers: orgHeaders });
    assert.equal(list.status, 200, JSON.stringify(list.body));
    const ids = list.body.data.newspapers.map((n) => n.id);
    assert.ok(ids.includes(mhPaperId));
    assert.ok(!ids.includes(dlPaperId));

    const deniedDetail = await stateClient.request("GET", `/api/newspapers/${dlPaperId}`, null, { headers: orgHeaders });
    assert.equal(deniedDetail.status, 403);

    const deniedUpdate = await stateClient.request("PATCH", `/api/newspapers/${dlPaperId}`, {
      name: "Unauthorized Rename",
    }, { headers: orgHeaders });
    assert.equal(deniedUpdate.status, 403);

    const deniedDelete = await stateClient.request("DELETE", `/api/newspapers/${dlPaperId}`, null, { headers: orgHeaders });
    assert.equal(deniedDelete.status, 403);

    const deniedCreate = await stateClient.request("POST", "/api/newspapers", {
      name: "Outside State Paper",
      language: "English",
      timezone: "Asia/Kolkata",
      distribution: { state: "Delhi", stateCode: "DL" },
    }, { headers: orgHeaders });
    assert.equal(deniedCreate.status, 403);

    const allowedCreate = await stateClient.request("POST", "/api/newspapers", {
      name: "Inside State Paper",
      language: "English",
      timezone: "Asia/Kolkata",
      distribution: { state: "Maharashtra", stateCode: "MH" },
    }, { headers: orgHeaders });
    assert.equal(allowedCreate.status, 201, JSON.stringify(allowedCreate.body));

    const editions = await stateClient.request("GET", "/api/editions", null, { headers: orgHeaders });
    assert.equal(editions.status, 200);
    const editionIds = editions.body.data.editions.map((e) => e.id);
    assert.ok(editionIds.includes(mhEditionId));
    assert.ok(!editionIds.includes(dlEditionId));

    const deniedEdition = await stateClient.request("GET", `/api/editions/${dlEditionId}`, null, { headers: orgHeaders });
    assert.equal(deniedEdition.status, 403);
  });

  await t.test("EditionManager is limited to assigned editions, pages, and workflow permissions", async () => {
    const list = await editionClient.request("GET", "/api/editions", null, { headers: orgHeaders });
    assert.equal(list.status, 200);
    const ids = list.body.data.editions.map((e) => e.id);
    assert.deepEqual(ids, [mhEditionId]);

    const detail = await editionClient.request("GET", `/api/editions/${mhEditionId}`, null, { headers: orgHeaders });
    assert.equal(detail.status, 200);

    const deniedDetail = await editionClient.request("GET", `/api/editions/${dlEditionId}`, null, { headers: orgHeaders });
    assert.equal(deniedDetail.status, 403);

    const pages = await editionClient.request("GET", `/api/editions/${mhEditionId}/pages`, null, { headers: orgHeaders });
    assert.equal(pages.status, 200);

    const deniedPages = await editionClient.request("GET", `/api/editions/${dlEditionId}/pages`, null, { headers: orgHeaders });
    assert.equal(deniedPages.status, 403);

    const deniedExport = await editionClient.request("GET", `/api/editions/${dlEditionId}/pages/export`, null, { headers: orgHeaders });
    assert.equal(deniedExport.status, 403);

    const deniedCreateEdition = await editionClient.request("POST", "/api/editions", {
      newspaperId: mhPaperId,
      name: "Unauthorized Edition",
      editionCode: "UNAUTH-1",
      publicationDate: "2026-03-01T00:00:00.000Z",
      language: "English",
      timezone: "Asia/Kolkata",
    }, { headers: orgHeaders });
    assert.equal(deniedCreateEdition.status, 403);

    const deniedPublish = await editionClient.request("PATCH", `/api/editions/${mhEditionId}`, {
      status: "Published",
    }, { headers: orgHeaders });
    assert.equal(deniedPublish.status, 403);

    const allowedUpdate = await editionClient.request("PATCH", `/api/editions/${mhEditionId}`, {
      name: "MH Morning Updated",
    }, { headers: orgHeaders });
    assert.equal(allowedUpdate.status, 200, JSON.stringify(allowedUpdate.body));
  });

  await t.test("Legacy roles keep unrestricted existing behavior", async () => {
    const list = await legacyClient.request("GET", "/api/newspapers", null, { headers: orgHeaders });
    assert.equal(list.status, 200);
    const ids = list.body.data.newspapers.map((n) => n.id);
    assert.ok(ids.includes(mhPaperId));
    assert.ok(ids.includes(dlPaperId));

    const detail = await legacyClient.request("GET", `/api/newspapers/${dlPaperId}`, null, { headers: orgHeaders });
    assert.equal(detail.status, 200);

    const edition = await legacyClient.request("GET", `/api/editions/${dlEditionId}`, null, { headers: orgHeaders });
    assert.equal(edition.status, 200);
  });

  await t.test("Revoking state scope immediately removes list and detail access", async () => {
    const path = `/api/organizations/${orgId}/scoped-assignments`;
    const list = await adminClient.request("GET", path, null, { headers: orgHeaders });
    const assignment = list.body.data.assignments.find(
      (a) => a.membership === stateMembershipId && a.status === "active"
    );
    assert.ok(assignment, "expected an active StateManager assignment");

    const revoke = await adminClient.request("DELETE", `${path}/${assignment._id}`, null, { headers: orgHeaders });
    assert.equal(revoke.status, 200);

    const newspapers = await stateClient.request("GET", "/api/newspapers", null, { headers: orgHeaders });
    assert.equal(newspapers.status, 200);
    assert.equal(newspapers.body.data.newspapers.length, 0);

    const detail = await stateClient.request("GET", `/api/newspapers/${mhPaperId}`, null, { headers: orgHeaders });
    assert.equal(detail.status, 403);
  });
});
