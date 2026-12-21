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
import Edition, { EDITION_STATUSES } from "../src/models/Edition.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import ScopedAssignment from "../src/models/ScopedAssignment.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_dashboard_scope_test";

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
    Article.deleteMany({}),
    EditorialActivity.deleteMany({}),
    ScopedAssignment.deleteMany({}),
  ]);
};

const getDashboard = (client, path, orgId) =>
  client.request("GET", path, null, { headers: { "X-Organization-Id": orgId } });

const stageTotal = (response) =>
  response.body.data.stages.reduce((sum, stage) => sum + stage.count, 0);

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

test("dashboard APIs enforce scoped, cross-org, and legacy role boundaries", async (t) => {
  const password = "Pressora!2026Dashboard";

  const adminClient = createClient(baseUrl);
  const otherAdminClient = createClient(baseUrl);
  const stateClient = createClient(baseUrl);
  const editionClient = createClient(baseUrl);
  const editorClient = createClient(baseUrl);
  const journalistClient = createClient(baseUrl);
  const reporterClient = createClient(baseUrl);
  const noOrgClient = createClient(baseUrl);

  const register = async (client, email, fullName) => {
    await client.initCsrf();
    const response = await client.request("POST", "/api/auth/register", {
      fullName,
      email,
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
  };

  await register(adminClient, "dash-admin@pressora.test", "Dashboard Admin");
  await register(
    otherAdminClient,
    "dash-other-admin@pressora.test",
    "Other Org Admin"
  );
  await register(stateClient, "dash-state@pressora.test", "Dashboard State Manager");
  await register(
    editionClient,
    "dash-edition@pressora.test",
    "Dashboard Edition Manager"
  );
  await register(editorClient, "dash-editor@pressora.test", "Dashboard Editor");
  await register(
    journalistClient,
    "dash-journalist@pressora.test",
    "Dashboard Journalist"
  );
  await register(reporterClient, "dash-reporter@pressora.test", "Dashboard Reporter");
  await register(noOrgClient, "dash-no-org@pressora.test", "No Org User");

  const createOrg = async (client, name, slug) => {
    const response = await client.request("POST", "/api/organizations", {
      name,
      slug,
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.data;
  };

  const orgA = await createOrg(adminClient, "Dashboard Org A", "dashboard-org-a");
  const orgB = await createOrg(
    otherAdminClient,
    "Dashboard Org B",
    "dashboard-org-b"
  );
  const orgAId = orgA.organization.id;
  const orgBId = orgB.organization.id;
  const orgHeaders = { "X-Organization-Id": orgAId };

  const userByEmail = (email) => User.findOne({ email });
  const adminUser = await userByEmail("dash-admin@pressora.test");
  const otherAdminUser = await userByEmail("dash-other-admin@pressora.test");
  const stateUser = await userByEmail("dash-state@pressora.test");
  const editionUser = await userByEmail("dash-edition@pressora.test");
  const editorUser = await userByEmail("dash-editor@pressora.test");
  const journalistUser = await userByEmail("dash-journalist@pressora.test");
  const reporterUser = await userByEmail("dash-reporter@pressora.test");

  const addMembership = async (user, role) =>
    OrganizationMembership.create({
      organization: new mongoose.Types.ObjectId(orgAId),
      user: user._id,
      role,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });

  const stateMembership = await addMembership(stateUser, "StateManager");
  const editionMembership = await addMembership(editionUser, "EditionManager");
  await addMembership(editorUser, "Editor");
  await addMembership(journalistUser, "Journalist");
  await addMembership(reporterUser, "Reporter");

  const mhPaper = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    name: "Scope Maharashtra Herald",
    slug: "scope-maharashtra-herald",
    language: "English",
    createdBy: adminUser._id,
    distribution: { state: "Maharashtra", stateCode: "MH" },
  });
  const dlPaper = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    name: "Scope Delhi Chronicle",
    slug: "scope-delhi-chronicle",
    language: "English",
    createdBy: adminUser._id,
    distribution: { state: "Delhi", stateCode: "DL" },
  });
  const otherPaper = await Newspaper.create({
    organization: new mongoose.Types.ObjectId(orgBId),
    name: "Scope Other Org Paper",
    slug: "scope-other-org-paper",
    language: "English",
    createdBy: otherAdminUser._id,
    distribution: { state: "Delhi", stateCode: "DL" },
  });

  const mhArticle = await Article.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    author: adminUser._id,
    title: "MH Scoped Headline",
    summary: "MH_SCOPE_MARKER",
    newspaper: mhPaper._id,
    status: ARTICLE_STATUSES.DRAFT,
  });
  const dlArticle = await Article.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    author: adminUser._id,
    title: "DL Outside Headline",
    summary: "DL_OUTSIDE_MARKER",
    newspaper: dlPaper._id,
    status: ARTICLE_STATUSES.PUBLISHED,
    publishedAt: new Date(),
  });
  const journalistArticle = await Article.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    author: journalistUser._id,
    title: "Journalist Personal Headline",
    summary: "JOURNALIST_MARKER",
    newspaper: dlPaper._id,
    status: ARTICLE_STATUSES.DRAFT,
  });
  const otherArticle = await Article.create({
    organization: new mongoose.Types.ObjectId(orgBId),
    author: otherAdminUser._id,
    title: "Other Org Headline",
    summary: "OTHER_ORG_MARKER",
    newspaper: otherPaper._id,
    status: ARTICLE_STATUSES.DRAFT,
  });

  const mhEdition = await Edition.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    newspaper: mhPaper._id,
    name: "MH Scope Edition",
    editionCode: "MH-SCOPE-1",
    publicationDate: new Date("2026-02-01T00:00:00.000Z"),
    language: "English",
    timezone: "Asia/Kolkata",
    status: EDITION_STATUSES.IN_PROGRESS,
    createdBy: adminUser._id,
    selectedArticles: [{ article: mhArticle._id, order: 0 }],
  });
  const dlEdition = await Edition.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    newspaper: dlPaper._id,
    name: "DL Scope Edition",
    editionCode: "DL-SCOPE-1",
    publicationDate: new Date("2026-02-01T00:00:00.000Z"),
    language: "English",
    timezone: "Asia/Kolkata",
    status: EDITION_STATUSES.PUBLISHED,
    createdBy: adminUser._id,
    selectedArticles: [{ article: dlArticle._id, order: 0 }],
  });
  await Edition.create({
    organization: new mongoose.Types.ObjectId(orgBId),
    newspaper: otherPaper._id,
    name: "Other Org Scope Edition",
    editionCode: "OTHER-SCOPE-1",
    publicationDate: new Date("2026-02-01T00:00:00.000Z"),
    language: "English",
    createdBy: otherAdminUser._id,
    selectedArticles: [{ article: otherArticle._id, order: 0 }],
  });

  await EditorialActivity.create([
    {
      organization: new mongoose.Types.ObjectId(orgAId),
      actor: adminUser._id,
      article: mhArticle._id,
      action: "article_created",
      summary: "MH_ACTIVITY_MARKER",
    },
    {
      organization: new mongoose.Types.ObjectId(orgAId),
      actor: adminUser._id,
      article: dlArticle._id,
      action: "article_created",
      summary: "DL_ACTIVITY_MARKER",
    },
    {
      organization: new mongoose.Types.ObjectId(orgAId),
      actor: journalistUser._id,
      article: journalistArticle._id,
      action: "article_created",
      summary: "JOURNALIST_ACTIVITY_MARKER",
    },
    {
      organization: new mongoose.Types.ObjectId(orgBId),
      actor: otherAdminUser._id,
      article: otherArticle._id,
      action: "article_created",
      summary: "OTHER_ACTIVITY_MARKER",
    },
  ]);

  const stateAssignment = await ScopedAssignment.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    membership: stateMembership._id,
    user: stateUser._id,
    role: "StateManager",
    scopeType: "state",
    scopeKey: "MH",
    status: "active",
    assignedBy: adminUser._id,
  });
  const editionAssignment = await ScopedAssignment.create({
    organization: new mongoose.Types.ObjectId(orgAId),
    membership: editionMembership._id,
    user: editionUser._id,
    role: "EditionManager",
    scopeType: "edition",
    scopeRef: mhEdition._id,
    status: "active",
    assignedBy: adminUser._id,
  });

  await t.test("StateManager receives only assigned state/publication data", async () => {
    const overview = await getDashboard(stateClient, "/api/dashboard/overview", orgAId);
    assert.equal(overview.status, 200, JSON.stringify(overview.body));
    assert.equal(overview.body.data.newspaperStats.totalNewspapers, 1);
    assert.equal(overview.body.data.editionStats.totalEditions, 1);
    assert.equal(overview.body.data.stats.totalArticles, 1);
    assert.equal(overview.body.data.memberCount, 0);
    assert.deepEqual(
      overview.body.data.recentEditions.map((edition) => edition.id),
      [mhEdition.id]
    );

    const articles = await getDashboard(stateClient, "/api/dashboard/recent-articles", orgAId);
    assert.equal(articles.status, 200, JSON.stringify(articles.body));
    assert.deepEqual(
      articles.body.data.articles.map((article) => article.id),
      [mhArticle.id]
    );

    const activity = await getDashboard(stateClient, "/api/dashboard/activity", orgAId);
    assert.equal(activity.status, 200, JSON.stringify(activity.body));
    assert.deepEqual(
      activity.body.data.activities.map((item) => item.summary),
      ["MH_ACTIVITY_MARKER"]
    );

    const workflow = await getDashboard(stateClient, "/api/dashboard/workflow", orgAId);
    assert.equal(workflow.status, 200, JSON.stringify(workflow.body));
    assert.equal(stageTotal(workflow), 1);

    const crossOrg = await getDashboard(stateClient, "/api/dashboard/overview", orgBId);
    assert.equal(crossOrg.status, 403);
  });

  await t.test("EditionManager receives only assigned edition data", async () => {
    const overview = await getDashboard(editionClient, "/api/dashboard/overview", orgAId);
    assert.equal(overview.status, 200, JSON.stringify(overview.body));
    assert.equal(overview.body.data.newspaperStats.totalNewspapers, 0);
    assert.equal(overview.body.data.editionStats.totalEditions, 1);
    assert.equal(overview.body.data.stats.totalArticles, 1);
    assert.deepEqual(
      overview.body.data.recentEditions.map((edition) => edition.id),
      [mhEdition.id]
    );

    const articles = await getDashboard(editionClient, "/api/dashboard/recent-articles", orgAId);
    assert.equal(articles.status, 200, JSON.stringify(articles.body));
    assert.deepEqual(
      articles.body.data.articles.map((article) => article.id),
      [mhArticle.id]
    );

    const activity = await getDashboard(editionClient, "/api/dashboard/activity", orgAId);
    assert.equal(activity.status, 200, JSON.stringify(activity.body));
    assert.deepEqual(
      activity.body.data.activities.map((item) => item.summary),
      ["MH_ACTIVITY_MARKER"]
    );

    const workflow = await getDashboard(editionClient, "/api/dashboard/workflow", orgAId);
    assert.equal(workflow.status, 200, JSON.stringify(workflow.body));
    assert.equal(stageTotal(workflow), 1);

    const crossOrg = await getDashboard(editionClient, "/api/dashboard/recent-articles", orgBId);
    assert.equal(crossOrg.status, 403);
  });

  await t.test("revoked assignments fail closed on every dashboard endpoint", async () => {
    stateAssignment.status = "inactive";
    await stateAssignment.save();
    editionAssignment.status = "inactive";
    await editionAssignment.save();

    for (const client of [stateClient, editionClient]) {
      const overview = await getDashboard(client, "/api/dashboard/overview", orgAId);
      assert.equal(overview.status, 200, JSON.stringify(overview.body));
      assert.equal(overview.body.data.newspaperStats.totalNewspapers, 0);
      assert.equal(overview.body.data.editionStats.totalEditions, 0);
      assert.equal(overview.body.data.stats.totalArticles, 0);
      assert.equal(overview.body.data.memberCount, 0);
      assert.deepEqual(overview.body.data.recentEditions, []);

      const articles = await getDashboard(client, "/api/dashboard/recent-articles", orgAId);
      assert.equal(articles.status, 200);
      assert.deepEqual(articles.body.data.articles, []);

      const activity = await getDashboard(client, "/api/dashboard/activity", orgAId);
      assert.equal(activity.status, 200);
      assert.deepEqual(activity.body.data.activities, []);

      const workflow = await getDashboard(client, "/api/dashboard/workflow", orgAId);
      assert.equal(workflow.status, 200);
      assert.equal(stageTotal(workflow), 0);
    }
  });

  await t.test("legacy Admin and Editor dashboard behavior is unchanged", async () => {
    const adminOverview = await getDashboard(adminClient, "/api/dashboard/overview", orgAId);
    assert.equal(adminOverview.status, 200, JSON.stringify(adminOverview.body));
    assert.equal(adminOverview.body.data.newspaperStats.totalNewspapers, 2);
    assert.equal(adminOverview.body.data.editionStats.totalEditions, 2);
    assert.equal(adminOverview.body.data.stats.totalArticles, 3);
    assert.ok(adminOverview.body.data.memberCount >= 6);

    const editorOverview = await getDashboard(editorClient, "/api/dashboard/overview", orgAId);
    assert.equal(editorOverview.status, 200, JSON.stringify(editorOverview.body));
    assert.equal(editorOverview.body.data.newspaperStats.totalNewspapers, 2);
    assert.equal(editorOverview.body.data.editionStats.totalEditions, 2);
    assert.equal(editorOverview.body.data.stats.totalArticles, 3);

    const editorArticles = await getDashboard(
      editorClient,
      "/api/dashboard/recent-articles",
      orgAId
    );
    const summaries = editorArticles.body.data.articles.map((article) => article.summary);
    assert.ok(summaries.includes("MH_SCOPE_MARKER"));
    assert.ok(summaries.includes("DL_OUTSIDE_MARKER"));
    assert.ok(!summaries.includes("OTHER_ORG_MARKER"));

    const editorActivity = await getDashboard(editorClient, "/api/dashboard/activity", orgAId);
    const activitySummaries = editorActivity.body.data.activities.map((item) => item.summary);
    assert.ok(activitySummaries.includes("MH_ACTIVITY_MARKER"));
    assert.ok(activitySummaries.includes("DL_ACTIVITY_MARKER"));
    assert.ok(!activitySummaries.includes("OTHER_ACTIVITY_MARKER"));
  });

  await t.test("Journalist behavior remains personal-only and no-org users get empty data", async () => {
    const journalistArticles = await getDashboard(
      journalistClient,
      "/api/dashboard/recent-articles",
      orgAId
    );
    assert.equal(journalistArticles.status, 200, JSON.stringify(journalistArticles.body));
    assert.deepEqual(
      journalistArticles.body.data.articles.map((article) => article.id),
      [journalistArticle.id]
    );

    const journalistOverview = await getDashboard(
      journalistClient,
      "/api/dashboard/overview",
      orgAId
    );
    assert.equal(journalistOverview.status, 200);
    assert.equal(journalistOverview.body.data.newspaperStats, undefined);

    const noOrgOverview = await noOrgClient.request("GET", "/api/dashboard/overview");
    assert.equal(noOrgOverview.status, 200, JSON.stringify(noOrgOverview.body));
    assert.equal(noOrgOverview.body.data.hasOrganization, false);
  });

  await t.test("Reporter is own-scope only and unauthorized roles deny dashboard reads", async () => {
    const paths = [
      "/api/dashboard/overview",
      "/api/dashboard/recent-articles",
      "/api/dashboard/activity",
      "/api/dashboard/workflow",
    ];
    // Reporter is now an explicit panel role with own-article dashboard access (personal scope).
    for (const endpoint of paths) {
      const response = await getDashboard(reporterClient, endpoint, orgAId);
      assert.equal(response.status, 200, `${endpoint}: ${JSON.stringify(response.body)}`);
    }
    const reporterOverview = await getDashboard(reporterClient, "/api/dashboard/overview", orgAId);
    assert.equal(reporterOverview.body?.data?.role, "Reporter");
    assert.ok(reporterOverview.body?.data?.personalStats);

    // Designer receives an empty scoped workspace without assignments.
    const designer = createClient(baseUrl);
    await designer.initCsrf();
    await designer.request("POST", "/api/auth/register", {
      fullName: "Designer User",
      email: "designer@pressora.test",
      password: "Password123!",
      confirmPassword: "Password123!",
      acceptTerms: true,
    });
    const designerUser = await User.findOne({ email: "designer@pressora.test" }).select("_id");
    await OrganizationMembership.create({
      organization: orgAId,
      user: designerUser._id,
      role: "Designer",
      status: MEMBERSHIP_STATUSES.ACTIVE,
      joinedAt: new Date(),
    });
    for (const endpoint of paths) {
      const response = await getDashboard(designer, endpoint, orgAId);
      assert.equal(response.status, 200, `${endpoint}: ${JSON.stringify(response.body)}`);
    }
    const designerArticles = await getDashboard(
      designer,
      "/api/dashboard/recent-articles",
      orgAId
    );
    assert.deepEqual(designerArticles.body.data.articles, []);
    const designerCrossOrg = await getDashboard(
      designer,
      "/api/dashboard/overview",
      orgBId
    );
    assert.equal(designerCrossOrg.status, 403);
  });
});
