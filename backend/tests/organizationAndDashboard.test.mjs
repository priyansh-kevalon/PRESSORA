import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership from "../src/models/OrganizationMembership.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import EditorialActivity from "../src/models/EditorialActivity.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase5_test";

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
      if (!value) {
        cookies.delete(name);
      } else {
        cookies.set(name, decodeURIComponent(value));
      }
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
      if (csrf && !headers["X-CSRF-Token"]) {
        headers["X-CSRF-Token"] = csrf;
      }
    }

    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json };
  };

  return {
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

let server;
let baseUrl;

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Article.deleteMany({}),
    EditorialActivity.deleteMany({}),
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
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Multi-tenant Organizations & Newsroom Dashboard APIs", async (t) => {
  const password = "Pressora!2026User";
  const clientA = createClient(baseUrl);
  const clientB = createClient(baseUrl);

  let orgAId = "";
  let orgBId = "";
  let orgAArticleId = "";

  await t.test("Unauthenticated requests to organization & dashboard endpoints return 401", async () => {
    const anon = createClient(baseUrl);
    for (const endpoint of [
      "/api/organizations",
      "/api/dashboard/overview",
      "/api/dashboard/recent-articles",
      "/api/dashboard/activity",
      "/api/dashboard/workflow",
    ]) {
      const res = await anon.request("GET", endpoint);
      assert.equal(res.status, 401, `${endpoint} should require authentication`);
    }
  });

  await t.test("New user with no organization receives clean empty dashboard state", async () => {
    await clientA.initCsrf();
    const regA = await clientA.request("POST", "/api/auth/register", {
      fullName: "Alice Owner",
      email: "alice.org@pressora.org",
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(regA.status, 201);

    const ov = await clientA.request("GET", "/api/dashboard/overview");
    assert.equal(ov.status, 200);
    assert.equal(ov.body.data.hasOrganization, false);
    assert.equal(ov.body.data.stats.totalArticles, 0);

    await clientB.initCsrf();
    const regB = await clientB.request("POST", "/api/auth/register", {
      fullName: "Bob Reporter",
      email: "bob.org@pressora.org",
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(regB.status, 201);
  });

  await t.test("Create organizations with unique slugs and enforce duplicate slug rejection", async () => {
    const createA = await clientA.request("POST", "/api/organizations", {
      name: "Meridian Press",
      slug: "meridian-press",
      logo: "https://example.org/meridian.png",
    });
    assert.equal(createA.status, 201);
    orgAId = createA.body.data.organization.id;
    assert.equal(createA.body.data.organization.slug, "meridian-press");
    assert.equal(createA.body.data.membership.role, USER_ROLES.ADMIN);

    const dupSlug = await clientB.request("POST", "/api/organizations", {
      name: "Meridian Clone",
      slug: "meridian-press",
    });
    assert.equal(dupSlug.status, 409);

    const createB = await clientB.request("POST", "/api/organizations", {
      name: "Nordic Wire",
      slug: "nordic-wire",
    });
    assert.equal(createB.status, 201);
    orgBId = createB.body.data.organization.id;
  });

  await t.test("Strict organization isolation blocks cross-tenant access", async () => {
    const artA = await clientA.request(
      "POST",
      "/api/dashboard/articles",
      {
        title: "Meridian Exclusive Budget Report",
        section: "Policy",
        summary: "Draft brief",
        status: ARTICLE_STATUSES.DRAFT,
      },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(artA.status, 201);
    orgAArticleId = artA.body.data.article.id;

    // Bob tries to read or mutate Alice's Org A by spoofing X-Organization-Id
    const spoofGetOrg = await clientB.request("GET", `/api/organizations/${orgAId}`);
    assert.equal(spoofGetOrg.status, 403);

    const spoofOverview = await clientB.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(spoofOverview.status, 403);

    const spoofCreate = await clientB.request(
      "POST",
      "/api/dashboard/articles",
      { title: "Injected Article" },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(spoofCreate.status, 403);

    const spoofPatch = await clientB.request(
      "PATCH",
      `/api/dashboard/articles/${orgAArticleId}/status`,
      { status: ARTICLE_STATUSES.PUBLISHED },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(spoofPatch.status, 403);
  });

  await t.test("Organization switching, membership roles, and editorial workflow RBAC", async () => {
    // Alice adds Bob to Meridian Press as Journalist
    const addMember = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/members`,
      { email: "bob.org@pressora.org", role: USER_ROLES.JOURNALIST }
    );
    assert.equal(addMember.status, 201);
    const bobMembershipId = addMember.body.data.member.id;

    // Bob now belongs to 2 organizations (Nordic Wire as Admin, Meridian Press as Journalist)
    const bobOrgs = await clientB.request("GET", "/api/organizations");
    assert.equal(bobOrgs.status, 200);
    assert.equal(bobOrgs.body.data.count, 2);

    // Bob creates a Draft in Meridian Press
    const bobDraft = await clientB.request(
      "POST",
      "/api/dashboard/articles",
      {
        title: "Port Logistics Investigation",
        section: "Markets",
        content: "Detailed port logistics supply chain reporting for Meridian Press.",
        status: ARTICLE_STATUSES.DRAFT,
      },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(bobDraft.status, 201);
    const bobArticleId = bobDraft.body.data.article.id;

    // As Journalist in Org A, Bob CANNOT approve or publish his article
    const forbiddenApprove = await clientB.request(
      "PATCH",
      `/api/dashboard/articles/${bobArticleId}/status`,
      { status: ARTICLE_STATUSES.APPROVED },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(forbiddenApprove.status, 403);

    // As Journalist in Org A, Bob CAN submit his own Draft
    const submitRes = await clientB.request(
      "PATCH",
      `/api/dashboard/articles/${bobArticleId}/status`,
      { status: ARTICLE_STATUSES.SUBMITTED },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.body.data.article.status, ARTICLE_STATUSES.SUBMITTED);

    // Bob CANNOT add members to Org A while Journalist
    const forbiddenAddMember = await clientB.request(
      "POST",
      `/api/organizations/${orgAId}/members`,
      { email: "nobody@pressora.org", role: USER_ROLES.JOURNALIST }
    );
    assert.equal(forbiddenAddMember.status, 403);

    // Alice promotes Bob to Editor inside Org A
    const promoteRes = await clientA.request(
      "PATCH",
      `/api/organizations/${orgAId}/members/${bobMembershipId}`,
      { role: USER_ROLES.EDITOR }
    );
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.body.data.member.role, USER_ROLES.EDITOR);

    // Phase 11 security hardening: even after promotion to Editor, Bob CANNOT self-approve his own article (403).
    const selfApproveBlocked = await clientB.request(
      "PATCH",
      `/api/dashboard/articles/${bobArticleId}/status`,
      { status: ARTICLE_STATUSES.APPROVED },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(selfApproveBlocked.status, 403);

    // Independent reviewer Alice (Org A Admin) approves & publishes Bob's submitted article cleanly
    const approveRes = await clientA.request(
      "PATCH",
      `/api/dashboard/articles/${bobArticleId}/status`,
      { status: ARTICLE_STATUSES.APPROVED },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(approveRes.status, 200);

    const publishRes = await clientA.request(
      "PATCH",
      `/api/dashboard/articles/${bobArticleId}/status`,
      { status: ARTICLE_STATUSES.PUBLISHED },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(publishRes.status, 200);
    assert.equal(publishRes.body.data.article.status, ARTICLE_STATUSES.PUBLISHED);

    // Verify real MongoDB dashboard telemetry for Org A vs Org B
    const ovA = await clientA.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(ovA.status, 200);
    assert.equal(ovA.body.data.stats.totalArticles, 2);
    assert.equal(ovA.body.data.stats.draftArticles, 1);
    assert.equal(ovA.body.data.stats.publishedArticles, 1);
    assert.equal(ovA.body.data.memberCount, 2);

    const ovB = await clientB.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "X-Organization-Id": orgBId } }
    );
    assert.equal(ovB.status, 200);
    assert.equal(ovB.body.data.stats.totalArticles, 0);

    const wfA = await clientA.request(
      "GET",
      "/api/dashboard/workflow",
      null,
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(wfA.status, 200);
    // Phase 11 adds "Changes Requested" to the canonical editorial workflow stages (7 total).
    assert.equal(wfA.body.data.stages.length, 7);
    assert.equal(wfA.body.data.chartSeries.length, 7);

    const actA = await clientA.request(
      "GET",
      "/api/dashboard/activity",
      null,
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(actA.status, 200);
    assert.ok(actA.body.data.activities.length >= 4);
  });

  await t.test("Journalist dashboard overview returns personalStats only without org-wide totals while Admin and Editor responses stay intact", async () => {
    const clientC = createClient(baseUrl);
    await clientC.initCsrf();
    const regC = await clientC.request("POST", "/api/auth/register", {
      fullName: "Cara Journalist",
      email: "cara.org@pressora.org",
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(regC.status, 201);

    const addCara = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/members`,
      { email: "cara.org@pressora.org", role: USER_ROLES.JOURNALIST }
    );
    assert.equal(addCara.status, 201);

    // Journalist creates 1 personal Draft in Org A (Org A now has 3 total: 1 Admin Draft, 1 Editor Published, 1 Journalist Draft)
    const caraDraft = await clientC.request(
      "POST",
      "/api/dashboard/articles",
      {
        title: "Regional Rail Accessibility Update",
        section: "Policy",
        content: "Reporting on local railway station accessibility upgrades.",
        status: ARTICLE_STATUSES.DRAFT,
      },
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(caraDraft.status, 201);

    const ovJournalist = await clientC.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(ovJournalist.status, 200);
    assert.equal(ovJournalist.body.data.hasOrganization, true);
    assert.equal(ovJournalist.body.data.role, USER_ROLES.JOURNALIST);
    assert.deepEqual(ovJournalist.body.data.personalStats, {
      myArticles: 1,
      myDrafts: 1,
      mySubmitted: 0,
      myChangesRequested: 0,
      myPublished: 0,
    });
    assert.equal("stats" in ovJournalist.body.data, false);
    assert.equal("memberCount" in ovJournalist.body.data, false);
    assert.equal("newspaperStats" in ovJournalist.body.data, false);
    assert.equal("editionStats" in ovJournalist.body.data, false);
    assert.equal("recentEditions" in ovJournalist.body.data, false);

    // Editor and Admin still receive complete organization-wide stats and dashboard telemetry
    const ovEditor = await clientB.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(ovEditor.status, 200);
    assert.equal(ovEditor.body.data.role, USER_ROLES.EDITOR);
    assert.equal(ovEditor.body.data.stats.totalArticles, 3);
    assert.equal(ovEditor.body.data.stats.draftArticles, 2);
    assert.equal(ovEditor.body.data.stats.publishedArticles, 1);
    assert.equal(ovEditor.body.data.memberCount, 3);
    assert.ok(ovEditor.body.data.newspaperStats);
    assert.ok(ovEditor.body.data.editionStats);
    assert.ok(Array.isArray(ovEditor.body.data.recentEditions));

    const ovAdmin = await clientA.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "X-Organization-Id": orgAId } }
    );
    assert.equal(ovAdmin.status, 200);
    assert.equal(ovAdmin.body.data.role, USER_ROLES.ADMIN);
    assert.equal(ovAdmin.body.data.stats.totalArticles, 3);
    assert.equal(ovAdmin.body.data.stats.draftArticles, 2);
    assert.equal(ovAdmin.body.data.stats.publishedArticles, 1);
    assert.equal(ovAdmin.body.data.memberCount, 3);
    assert.ok(ovAdmin.body.data.newspaperStats);
    assert.ok(ovAdmin.body.data.editionStats);
    assert.ok(Array.isArray(ovAdmin.body.data.recentEditions));

    const clientD = createClient(baseUrl);
    await clientD.initCsrf();
    const regD = await clientD.request("POST", "/api/auth/register", {
      fullName: "Dana Admin",
      email: "dana.owner@pressora.org",
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(regD.status, 201);

    const addDana = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/members`,
      { email: "dana.owner@pressora.org", role: USER_ROLES.ADMIN }
    );
    assert.equal(addDana.status, 201);
    const danaMembershipId = addDana.body.data.member.id;

    const bobOrganizations = await clientB.request("GET", "/api/organizations");
    const orgBMembershipId = bobOrganizations.body.data.organizations.find(
      (org) => org.id === orgBId
    ).membershipId;

    const crossOrganizationTransfer = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/ownership`,
      {
        targetMembershipId: orgBMembershipId,
        currentPassword: password,
        confirmation: "TRANSFER OWNERSHIP",
      }
    );
    assert.equal(crossOrganizationTransfer.status, 400);

    const wrongPasswordTransfer = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/ownership`,
      {
        targetMembershipId: danaMembershipId,
        currentPassword: "WrongPassword!2026",
        confirmation: "TRANSFER OWNERSHIP",
      }
    );
    assert.equal(wrongPasswordTransfer.status, 401);

    const wrongConfirmationTransfer = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/ownership`,
      {
        targetMembershipId: danaMembershipId,
        currentPassword: password,
        confirmation: "transfer ownership",
      }
    );
    assert.equal(wrongConfirmationTransfer.status, 400);

    const transfer = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/ownership`,
      {
        targetMembershipId: danaMembershipId,
        currentPassword: password,
        confirmation: "TRANSFER OWNERSHIP",
      }
    );
    assert.equal(transfer.status, 200);
    assert.equal(transfer.body.data.newOwner.email, "dana.owner@pressora.org");

    const ordinaryAdminTransfer = await clientA.request(
      "POST",
      `/api/organizations/${orgAId}/ownership`,
      {
        targetMembershipId: danaMembershipId,
        currentPassword: password,
        confirmation: "TRANSFER OWNERSHIP",
      }
    );
    assert.equal(ordinaryAdminTransfer.status, 403);

    const ownershipAudit = await EditorialActivity.findOne({
      organization: orgAId,
      action: "organization_ownership_transferred",
    });
    assert.ok(ownershipAudit);
    assert.match(ownershipAudit.summary, /dana\.owner@pressora\.org/);

    const aliceOrganizations = await clientA.request("GET", "/api/organizations");
    const aliceOrgA = aliceOrganizations.body.data.organizations.find(
      (org) => org.id === orgAId
    );
    assert.equal(aliceOrgA.isOwner, false);
    assert.equal(aliceOrgA.membershipRole, USER_ROLES.ADMIN);

    const danaOrganizations = await clientD.request("GET", "/api/organizations");
    const danaOrgA = danaOrganizations.body.data.organizations.find(
      (org) => org.id === orgAId
    );
    assert.equal(danaOrgA.isOwner, true);

    const formerOwnerStatusChange = await clientA.request(
      "PATCH",
      `/api/organizations/${orgAId}/status`,
      { status: "suspended" }
    );
    assert.equal(formerOwnerStatusChange.status, 403);

    const ownerMembershipDemotion = await clientA.request(
      "PATCH",
      `/api/organizations/${orgAId}/members/${danaMembershipId}`,
      { role: USER_ROLES.EDITOR }
    );
    assert.equal(ownerMembershipDemotion.status, 409);

    const ownerMembershipRemoval = await clientA.request(
      "DELETE",
      `/api/organizations/${orgAId}/members/${danaMembershipId}`
    );
    assert.equal(ownerMembershipRemoval.status, 409);

    const suspendOrganization = await clientD.request(
      "PATCH",
      `/api/organizations/${orgAId}/status`,
      { status: "suspended" }
    );
    assert.equal(suspendOrganization.status, 200);

    const suspendedOrganizationAccess = await clientD.request(
      "GET",
      `/api/organizations/${orgAId}/members`
    );
    assert.equal(suspendedOrganizationAccess.status, 403);

    const reactivateOrganization = await clientD.request(
      "PATCH",
      `/api/organizations/${orgAId}/status`,
      { status: "active" }
    );
    assert.equal(reactivateOrganization.status, 200);
  });
});
