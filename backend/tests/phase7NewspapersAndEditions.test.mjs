import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import Newspaper, { NEWSPAPER_STATUSES } from "../src/models/Newspaper.js";
import NewspaperCategory from "../src/models/NewspaperCategory.js";
import Edition, { EDITION_STATUSES } from "../src/models/Edition.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import { MEDIA_UPLOAD_DIR } from "../src/middlewares/uploadMiddleware.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase7_test";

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

  const request = async (method, reqPath, body = null, options = {}) => {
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

    let requestBody;
    if (options.formData) {
      requestBody = options.formData;
    } else if (body !== null) {
      headers["Content-Type"] = "application/json";
      requestBody = JSON.stringify(body);
    }

    const response = await fetch(`${baseUrl}${reqPath}`, {
      method,
      headers,
      body: requestBody,
    });

    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json };
  };

  return {
    cookies,
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

let server;
let baseUrl;
const createdUploadFiles = [];

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Newspaper.deleteMany({}),
    NewspaperCategory.deleteMany({}),
    Edition.deleteMany({}),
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
  for (const filename of createdUploadFiles) {
    await fs
      .unlink(path.join(MEDIA_UPLOAD_DIR, filename))
      .catch(() => undefined);
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

const registerUser = async (fullName, email, password) => {
  const client = createClient(baseUrl);
  await client.initCsrf();
  const res = await client.request("POST", "/api/auth/register", {
    fullName,
    email,
    password,
    confirmPassword: password,
    acceptTerms: true,
  });
  assert.equal(res.status, 201);
  return { client, user: res.body.data.user };
};

test("Phase 7 Newspaper, Category, Edition, Article Selection & RBAC Suite", async (t) => {
  const password = "Pressora!2026User";

  const org1Admin = await registerUser(
    "Org1 Admin",
    "p7-admin1@pressora.org",
    password
  );
  const org1Editor = await registerUser(
    "Org1 Editor",
    "p7-editor1@pressora.org",
    password
  );
  const org1Journalist = await registerUser(
    "Org1 Journalist",
    "p7-journ1@pressora.org",
    password
  );
  const org2Admin = await registerUser(
    "Org2 Admin",
    "p7-admin2@pressora.org",
    password
  );

  const org1Res = await org1Admin.client.request("POST", "/api/organizations", {
    name: "Atlantic Press Group",
  });
  assert.equal(org1Res.status, 201);
  const org1 = org1Res.body.data.organization;

  const org2Res = await org2Admin.client.request("POST", "/api/organizations", {
    name: "Pacific Media Wire",
  });
  assert.equal(org2Res.status, 201);
  const org2 = org2Res.body.data.organization;

  await org1Admin.client.request(
    "POST",
    `/api/organizations/${org1.id}/members`,
    {
      email: "p7-editor1@pressora.org",
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }
  );
  await org1Admin.client.request(
    "POST",
    `/api/organizations/${org1.id}/members`,
    {
      email: "p7-journ1@pressora.org",
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }
  );

  let paper1;
  let paper2;
  let org2Paper;
  let politicsCat;
  let marketsCat;
  let disposableCat;
  let paper2TechCat;
  let edition1;
  let approvedArt1;
  let approvedArt2;
  let draftArt;
  let otherPaperArt;
  let org2ApprovedArt;

  await t.test("Unauthenticated requests to newspaper & edition APIs return 401", async () => {
    const anon = createClient(baseUrl);
    assert.equal((await anon.request("GET", "/api/newspapers")).status, 401);
    assert.equal((await anon.request("GET", "/api/editions")).status, 401);
  });

  await t.test("Admin can create multiple newspapers and duplicate slugs inside same org are rejected", async () => {
    const create1 = await org1Admin.client.request(
      "POST",
      "/api/newspapers",
      {
        name: "Morning Chronicle",
        slug: "morning-chronicle",
        description: "Flagship national daily.",
        language: "English",
        timezone: "America/New_York",
        publicationFrequency: "Daily",
        publicationDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        publisherName: "Atlantic Press",
        editorName: "Org1 Editor",
        contactEmail: "desk@chronicle.pressora.org",
        website: "https://chronicle.pressora.org",
        primaryColor: "#0B132B",
        secondaryColor: "#1D4ED8",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(create1.status, 201);
    paper1 = create1.body.data.newspaper;
    assert.equal(paper1.slug, "morning-chronicle");

    const create2 = await org1Admin.client.request(
      "POST",
      "/api/newspapers",
      {
        name: "Evening Tribune",
        slug: "evening-tribune",
        language: "Spanish",
        timezone: "Europe/Madrid",
        publicationFrequency: "Weekly",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(create2.status, 201);
    paper2 = create2.body.data.newspaper;

    // Duplicate slug within Org1 returns 409
    const dupSlug = await org1Admin.client.request(
      "POST",
      "/api/newspapers",
      {
        name: "Morning Chronicle Duplicate",
        slug: "morning-chronicle",
        language: "English",
        timezone: "UTC",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(dupSlug.status, 409);

    // Same slug allowed in Org2 (strict org isolation)
    const org2Create = await org2Admin.client.request(
      "POST",
      "/api/newspapers",
      {
        name: "Pacific Morning Chronicle",
        slug: "morning-chronicle",
        language: "English",
        timezone: "America/Los_Angeles",
      },
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(org2Create.status, 201);
    org2Paper = org2Create.body.data.newspaper;
  });

  await t.test("Secure media upload validates magic bytes and rejects invalid files", async () => {
    // Spoofed PNG header (plain text masquerading as image/png) must fail 400
    const badForm = new FormData();
    badForm.append(
      "image",
      new Blob(["not-a-real-png"], { type: "image/png" }),
      "fake.png"
    );
    const badRes = await org1Admin.client.request(
      "POST",
      "/api/media/upload",
      null,
      {
        headers: { "x-organization-id": org1.id },
        formData: badForm,
      }
    );
    assert.equal(badRes.status, 400);

    // Valid PNG magic header succeeds 201
    const pngHeader = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const goodForm = new FormData();
    goodForm.append("image", new Blob([pngHeader], { type: "image/png" }), "logo.png");
    const goodRes = await org1Admin.client.request(
      "POST",
      "/api/media/upload",
      null,
      {
        headers: { "x-organization-id": org1.id },
        formData: goodForm,
      }
    );
    assert.equal(goodRes.status, 201);
    assert.ok(goodRes.body.data.file.url.startsWith("/api/media/files/"));
    createdUploadFiles.push(goodRes.body.data.file.filename);
  });

  await t.test("RBAC enforces Newspaper & Edition permissions across Admin, Editor, and Journalist", async () => {
    // Journalist cannot create, update, or archive newspapers
    const jCreatePaper = await org1Journalist.client.request(
      "POST",
      "/api/newspapers",
      {
        name: "Unauthorized Paper",
        language: "English",
        timezone: "UTC",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jCreatePaper.status, 403);

    // Journalist CAN view newspapers
    const jViewPapers = await org1Journalist.client.request(
      "GET",
      "/api/newspapers",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jViewPapers.status, 200);
    assert.equal(jViewPapers.body.data.newspapers.length, 2);

    // Editor cannot create newspapers (Admin only)
    const eCreatePaper = await org1Editor.client.request(
      "POST",
      "/api/newspapers",
      {
        name: "Editor Paper Blocked",
        language: "English",
        timezone: "UTC",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(eCreatePaper.status, 403);

    // Editor CAN view newspaper details
    const eViewPaper = await org1Editor.client.request(
      "GET",
      `/api/newspapers/${paper1.id}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(eViewPaper.status, 200);

    // Cross-organization newspaper access returns 403
    const crossGet = await org1Admin.client.request(
      "GET",
      `/api/newspapers/${org2Paper.id}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(crossGet.status, 403);
  });

  await t.test("Category CRUD, duplicate check, reorder & dependency checks work cleanly", async () => {
    // Journalist blocked from creating categories
    const jCat = await org1Journalist.client.request(
      "POST",
      `/api/newspapers/${paper1.id}/categories`,
      { name: "Politics" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jCat.status, 403);

    // Editor creates categories on paper1
    const c1 = await org1Editor.client.request(
      "POST",
      `/api/newspapers/${paper1.id}/categories`,
      { name: "Politics", description: "National & legislative" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(c1.status, 201);
    politicsCat = c1.body.data.category;

    const c2 = await org1Editor.client.request(
      "POST",
      `/api/newspapers/${paper1.id}/categories`,
      { name: "Business" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(c2.status, 201);
    marketsCat = c2.body.data.category;

    const c3 = await org1Admin.client.request(
      "POST",
      `/api/newspapers/${paper1.id}/categories`,
      { name: "Unused Section" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(c3.status, 201);
    disposableCat = c3.body.data.category;

    // Duplicate category name (case-insensitive) inside same newspaper rejected 409
    const dupCat = await org1Editor.client.request(
      "POST",
      `/api/newspapers/${paper1.id}/categories`,
      { name: "politics" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(dupCat.status, 409);

    // Create category on paper2
    const p2CatRes = await org1Admin.client.request(
      "POST",
      `/api/newspapers/${paper2.id}/categories`,
      { name: "Technology" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(p2CatRes.status, 201);
    paper2TechCat = p2CatRes.body.data.category;

    // Reorder categories on paper1
    const reorderRes = await org1Editor.client.request(
      "PATCH",
      `/api/newspapers/${paper1.id}/categories/reorder`,
      { orderedCategoryIds: [marketsCat.id, politicsCat.id, disposableCat.id] },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(reorderRes.status, 200);
    assert.equal(reorderRes.body.data.categories[0].id, marketsCat.id);

    // Delete unused category succeeds
    const delUnused = await org1Editor.client.request(
      "DELETE",
      `/api/newspapers/${paper1.id}/categories/${disposableCat.id}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(delUnused.status, 200);
  });

  await t.test("Edition creation, duplicate edition code check, duplication & RBAC workflow work", async () => {
    // Journalist cannot create editions
    const jEd = await org1Journalist.client.request(
      "POST",
      "/api/editions",
      {
        newspaperId: paper1.id,
        name: "Blocked Edition",
        editionCode: "J-001",
        publicationDate: "2026-12-03",
        language: "English",
        timezone: "UTC",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jEd.status, 403);

    // Editor creates edition under paper1
    const edRes = await org1Editor.client.request(
      "POST",
      "/api/editions",
      {
        newspaperId: paper1.id,
        name: "Morning Chronicle - Dec 3",
        editionCode: "MC-2026-1203",
        publicationDate: "2026-12-03",
        language: "English",
        region: "Northeast",
        timezone: "America/New_York",
        categories: [politicsCat.id, marketsCat.id],
        pageCount: 12,
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(edRes.status, 201);
    edition1 = edRes.body.data.edition;
    assert.equal(edition1.status, EDITION_STATUSES.DRAFT);

    // Category from paper2 cannot be assigned to paper1 edition
    const wrongCatEd = await org1Editor.client.request(
      "POST",
      "/api/editions",
      {
        newspaperId: paper1.id,
        name: "Wrong Category Edition",
        editionCode: "MC-WRONG-CAT",
        publicationDate: "2026-12-04",
        language: "English",
        timezone: "UTC",
        categories: [paper2TechCat.id],
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(wrongCatEd.status, 400);

    // Duplicate edition code within paper1 rejected 409
    const dupEd = await org1Editor.client.request(
      "POST",
      "/api/editions",
      {
        newspaperId: paper1.id,
        name: "Duplicate Code",
        editionCode: "mc-2026-1203",
        publicationDate: "2026-12-04",
        language: "English",
        timezone: "UTC",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(dupEd.status, 409);

    // Deleting Politics category referenced by edition1 must be blocked with 409
    const delReferencedCat = await org1Admin.client.request(
      "DELETE",
      `/api/newspapers/${paper1.id}/categories/${politicsCat.id}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(delReferencedCat.status, 409);

    // Journalist can view editions list and details
    const jViewEds = await org1Journalist.client.request(
      "GET",
      "/api/editions",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jViewEds.status, 200);
    assert.equal(jViewEds.body.data.editions.length, 1);

    // Editor moves edition1 to Ready for Review, but CANNOT Approve or Publish
    const readyRes = await org1Editor.client.request(
      "PATCH",
      `/api/editions/${edition1.id}`,
      { status: EDITION_STATUSES.READY_FOR_REVIEW },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(readyRes.status, 200);
    assert.equal(readyRes.body.data.edition.status, EDITION_STATUSES.READY_FOR_REVIEW);

    const editorApprove = await org1Editor.client.request(
      "PATCH",
      `/api/editions/${edition1.id}`,
      { status: EDITION_STATUSES.APPROVED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(editorApprove.status, 403);

    // Duplicate edition works cleanly as Draft
    const dupCopyRes = await org1Editor.client.request(
      "POST",
      `/api/editions/${edition1.id}/duplicate`,
      { editionCode: "MC-2026-1203-REUSE" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(dupCopyRes.status, 201);
    assert.equal(dupCopyRes.body.data.edition.status, EDITION_STATUSES.DRAFT);
  });

  await t.test("Edition article selection prevents duplicates, cross-org/ineligible picks & keeps Approved status intact", async () => {
    approvedArt1 = await Article.create({
      organization: org1.id,
      author: org1Journalist.user.id,
      title: "Parliament Passes Digital News Transparency Bill",
      section: "Politics",
      newspaper: paper1.id,
      category: politicsCat.id,
      language: "English",
      status: ARTICLE_STATUSES.APPROVED,
    });

    approvedArt2 = await Article.create({
      organization: org1.id,
      author: org1Editor.user.id,
      title: "Central Market Indices Hit Quarter High",
      section: "Business",
      newspaper: paper1.id,
      category: marketsCat.id,
      language: "English",
      status: ARTICLE_STATUSES.APPROVED,
    });

    draftArt = await Article.create({
      organization: org1.id,
      author: org1Journalist.user.id,
      title: "Unfinished Draft Story",
      section: "Politics",
      newspaper: paper1.id,
      category: politicsCat.id,
      status: ARTICLE_STATUSES.DRAFT,
    });

    otherPaperArt = await Article.create({
      organization: org1.id,
      author: org1Editor.user.id,
      title: "Evening Tribune Tech Report",
      section: "Technology",
      newspaper: paper2.id,
      category: paper2TechCat.id,
      status: ARTICLE_STATUSES.APPROVED,
    });

    org2ApprovedArt = await Article.create({
      organization: org2.id,
      author: org2Admin.user.id,
      title: "Org 2 Confidential Story",
      section: "Politics",
      newspaper: org2Paper.id,
      status: ARTICLE_STATUSES.APPROVED,
    });

    // Reject non-approved Draft article
    const addDraft = await org1Editor.client.request(
      "POST",
      `/api/editions/${edition1.id}/articles`,
      { articleId: draftArt._id.toString() },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(addDraft.status, 400);

    // Reject article belonging to different newspaper
    const addWrongPaper = await org1Editor.client.request(
      "POST",
      `/api/editions/${edition1.id}/articles`,
      { articleId: otherPaperArt._id.toString() },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(addWrongPaper.status, 400);

    // Reject cross-organization article with 403
    const addCrossOrg = await org1Editor.client.request(
      "POST",
      `/api/editions/${edition1.id}/articles`,
      { articleId: org2ApprovedArt._id.toString() },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(addCrossOrg.status, 403);

    // Journalist blocked from adding article to edition
    const jAddArt = await org1Journalist.client.request(
      "POST",
      `/api/editions/${edition1.id}/articles`,
      { articleId: approvedArt1._id.toString() },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jAddArt.status, 403);

    // Editor adds both eligible Approved articles
    const add1 = await org1Editor.client.request(
      "POST",
      `/api/editions/${edition1.id}/articles`,
      { articleId: approvedArt1._id.toString() },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(add1.status, 201);
    assert.equal(add1.body.data.edition.selectedArticles.length, 1);

    // Duplicate article selection rejected 409
    const addDup = await org1Editor.client.request(
      "POST",
      `/api/editions/${edition1.id}/articles`,
      { articleId: approvedArt1._id.toString() },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(addDup.status, 409);

    const add2 = await org1Editor.client.request(
      "POST",
      `/api/editions/${edition1.id}/articles`,
      { articleId: approvedArt2._id.toString() },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(add2.status, 201);
    assert.equal(add2.body.data.edition.selectedArticles.length, 2);

    // Verify original article status stayed Approved (never auto-changed to Published)
    const art1After = await Article.findById(approvedArt1._id);
    assert.equal(art1After.status, ARTICLE_STATUSES.APPROVED);

    // Reorder articles in edition
    const reorderRes = await org1Editor.client.request(
      "PATCH",
      `/api/editions/${edition1.id}/articles/reorder`,
      {
        orderedArticleIds: [
          approvedArt2._id.toString(),
          approvedArt1._id.toString(),
        ],
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(reorderRes.status, 200);
    assert.equal(
      reorderRes.body.data.edition.selectedArticles[0].article.id,
      approvedArt2._id.toString()
    );

    // Admin approves and publishes edition1
    const approveRes = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${edition1.id}`,
      { status: EDITION_STATUSES.APPROVED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(approveRes.status, 200);

    const publishRes = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${edition1.id}`,
      { status: EDITION_STATUSES.PUBLISHED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(publishRes.status, 200);
    assert.equal(publishRes.body.data.edition.status, EDITION_STATUSES.PUBLISHED);
    assert.ok(publishRes.body.data.edition.publishedAt);

    // Remove one article from a Draft copy works cleanly
    const removeRes = await org1Editor.client.request(
      "DELETE",
      `/api/editions/${edition1.id}/articles/${approvedArt1._id.toString()}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(removeRes.status, 200);
    assert.equal(removeRes.body.data.edition.selectedArticles.length, 1);
  });

  await t.test("Newspaper archive & permanent deletion rules enforce referential safety", async () => {
    // Permanent delete of paper1 blocked 409 because editions & articles exist
    const permBlocked = await org1Admin.client.request(
      "DELETE",
      `/api/newspapers/${paper1.id}?permanent=true`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(permBlocked.status, 409);

    // Archive paper1 succeeds 200
    const archiveRes = await org1Admin.client.request(
      "DELETE",
      `/api/newspapers/${paper1.id}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.body.data.newspaper.status, NEWSPAPER_STATUSES.ARCHIVED);

    // Creating a new edition under archived newspaper is blocked 400
    const edArchived = await org1Admin.client.request(
      "POST",
      "/api/editions",
      {
        newspaperId: paper1.id,
        name: "Post Archive Edition",
        editionCode: "MC-ARCH-01",
        publicationDate: "2026-12-05",
        language: "English",
        timezone: "UTC",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(edArchived.status, 400);

    // Dashboard overview exposes live newspaperStats, editionStats, and recentEditions
    const ovRes = await org1Admin.client.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(ovRes.status, 200);
    assert.equal(ovRes.body.data.newspaperStats.totalNewspapers, 2);
    assert.equal(ovRes.body.data.newspaperStats.archivedNewspapers, 1);
    assert.equal(ovRes.body.data.editionStats.totalEditions, 2);
    assert.equal(ovRes.body.data.editionStats.publishedEditions, 1);
    assert.ok(ovRes.body.data.recentEditions.length >= 2);
  });

  await t.test("P2-BUG-01/02/03: Edition state transitions, duplication preservation & archived article removal guard", async () => {
    // 1. Create edition on active paper2 with Bharat languageCode & distribution
    const bharatCreate = await org1Editor.client.request(
      "POST",
      "/api/editions",
      {
        newspaperId: paper2.id,
        name: "Gujarat Morning Print",
        editionCode: "P2-GUJ-01",
        publicationDate: "2026-12-12",
        language: "Gujarati",
        languageCode: "gu",
        region: "Gujarat",
        distribution: {
          state: "Gujarat",
          district: "Ahmedabad",
          city: "Ahmedabad",
          areaLabel: "Ahmedabad City Edition",
        },
        timezone: "Asia/Kolkata",
        categories: [paper2TechCat.id],
        selectedArticleIds: [otherPaperArt._id.toString()],
        pageCount: 10,
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(bharatCreate.status, 201);
    const gujEditionId = bharatCreate.body.data.edition.id;
    assert.equal(bharatCreate.body.data.edition.languageCode, "gu");
    assert.deepEqual(bharatCreate.body.data.edition.distribution, {
      state: "Gujarat",
      district: "Ahmedabad",
      city: "Ahmedabad",
      areaLabel: "Ahmedabad City Edition",
    });

    // Advance gujEdition through full valid lifecycle to Published before duplicating
    for (const [actor, nextStatus] of [
      [org1Editor, EDITION_STATUSES.IN_PROGRESS],
      [org1Editor, EDITION_STATUSES.READY_FOR_REVIEW],
      [org1Admin, EDITION_STATUSES.APPROVED],
      [org1Admin, EDITION_STATUSES.SCHEDULED],
      [org1Admin, EDITION_STATUSES.PUBLISHED],
    ]) {
      const stepRes = await actor.client.request(
        "PATCH",
        `/api/editions/${gujEditionId}`,
        { status: nextStatus },
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(stepRes.status, 200);
      assert.equal(stepRes.body.data.edition.status, nextStatus);
    }

    // 2. P2-BUG-03: Duplication preserves languageCode & distribution while resetting identity/state
    const dupRes = await org1Editor.client.request(
      "POST",
      `/api/editions/${gujEditionId}/duplicate`,
      { editionCode: "P2-GUJ-01-DUP" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(dupRes.status, 201);
    const dupEdition = dupRes.body.data.edition;
    assert.notEqual(dupEdition.id, gujEditionId);
    assert.equal(dupEdition.editionCode, "P2-GUJ-01-DUP");
    assert.equal(dupEdition.status, EDITION_STATUSES.DRAFT);
    assert.equal(dupEdition.scheduledAt, null);
    assert.equal(dupEdition.publishedAt, null);
    assert.equal(dupEdition.language, "Gujarati");
    assert.equal(dupEdition.languageCode, "gu");
    assert.deepEqual(dupEdition.distribution, {
      state: "Gujarat",
      district: "Ahmedabad",
      city: "Ahmedabad",
      areaLabel: "Ahmedabad City Edition",
    });
    assert.equal(dupEdition.selectedArticles.length, 1);

    // Backward compatibility: older edition missing languageCode & distribution duplicates cleanly
    const legacyEdition = await Edition.create({
      organization: org1.id,
      newspaper: paper2.id,
      name: "Legacy Hindi Edition",
      editionCode: "P2-LEG-HI-01",
      publicationDate: new Date("2026-12-13"),
      language: "Hindi",
      timezone: "UTC",
      status: EDITION_STATUSES.DRAFT,
      selectedArticles: [{ article: otherPaperArt._id, order: 0 }],
      createdBy: org1Editor.user.id,
    });
    const legacyDupRes = await org1Editor.client.request(
      "POST",
      `/api/editions/${legacyEdition._id.toString()}/duplicate`,
      { editionCode: "P2-LEG-HI-COPY" },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(legacyDupRes.status, 201);
    assert.equal(legacyDupRes.body.data.edition.language, "Hindi");
    assert.equal(legacyDupRes.body.data.edition.languageCode, "hi");
    assert.deepEqual(legacyDupRes.body.data.edition.distribution, {
      state: "",
      district: "",
      city: "",
      areaLabel: "",
    });

    // 3. P2-BUG-01: Invalid edition state transitions are rejected while valid ones succeed
    const draftToPublished = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.PUBLISHED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(draftToPublished.status, 400);
    assert.match(draftToPublished.body.message, /transition/i);

    const draftToApproved = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.APPROVED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(draftToApproved.status, 400);

    const draftToScheduled = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.SCHEDULED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(draftToScheduled.status, 400);

    const toInProgress = await org1Editor.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.IN_PROGRESS },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(toInProgress.status, 200);

    const inProgressToPublished = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.PUBLISHED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(inProgressToPublished.status, 400);

    const inProgressToDraft = await org1Editor.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.DRAFT },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(inProgressToDraft.status, 400);

    const publishedToDraft = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${gujEditionId}`,
      { status: EDITION_STATUSES.DRAFT },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(publishedToDraft.status, 400);

    const publishedToApproved = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${gujEditionId}`,
      { status: EDITION_STATUSES.APPROVED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(publishedToApproved.status, 400);

    // Move dupEdition directly In Progress -> Approved -> Published -> Archived
    const inProgressToApproved = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.APPROVED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(inProgressToApproved.status, 200);

    const approvedToPublished = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.PUBLISHED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(approvedToPublished.status, 200);

    const archiveDup = await org1Admin.client.request(
      "DELETE",
      `/api/editions/${dupEdition.id}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(archiveDup.status, 200);
    assert.equal(archiveDup.body.data.edition.status, EDITION_STATUSES.ARCHIVED);

    const archivedToDraft = await org1Admin.client.request(
      "PATCH",
      `/api/editions/${dupEdition.id}`,
      { status: EDITION_STATUSES.DRAFT },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(archivedToDraft.status, 400);

    const reArchive = await org1Admin.client.request(
      "DELETE",
      `/api/editions/${dupEdition.id}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(reArchive.status, 400);

    // 4. P2-BUG-02: Archived edition blocks article removal while eligible non-archived editions allow it
    const removeFromArchived = await org1Admin.client.request(
      "DELETE",
      `/api/editions/${dupEdition.id}/articles/${otherPaperArt._id.toString()}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(removeFromArchived.status, 400);
    assert.match(removeFromArchived.body.message, /archived/i);

    const archivedDoc = await Edition.findById(dupEdition.id);
    assert.equal(archivedDoc.selectedArticles.length, 1);

    // Org isolation & RBAC remain enforced on article removal
    const crossOrgRemove = await org2Admin.client.request(
      "DELETE",
      `/api/editions/${legacyDupRes.body.data.edition.id}/articles/${otherPaperArt._id.toString()}`,
      null,
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(crossOrgRemove.status, 403);

    const journalistRemove = await org1Journalist.client.request(
      "DELETE",
      `/api/editions/${legacyDupRes.body.data.edition.id}/articles/${otherPaperArt._id.toString()}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(journalistRemove.status, 403);

    // Eligible Draft edition allows removal cleanly
    const removeFromDraft = await org1Editor.client.request(
      "DELETE",
      `/api/editions/${legacyDupRes.body.data.edition.id}/articles/${otherPaperArt._id.toString()}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(removeFromDraft.status, 200);
    assert.equal(removeFromDraft.body.data.edition.selectedArticles.length, 0);
  });
});
