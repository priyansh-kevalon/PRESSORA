import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import Edition from "../src/models/Edition.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import EditorialReviewComment from "../src/models/EditorialReviewComment.js";
import Newspaper from "../src/models/Newspaper.js";
import NewspaperCategory from "../src/models/NewspaperCategory.js";
import Notification, { NOTIFICATION_TYPES } from "../src/models/Notification.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import User, { USER_ROLES } from "../src/models/User.js";
import VerificationActivity from "../src/models/VerificationActivity.js";
import VerificationReport, {
  REPORT_REVIEW_STATUSES,
  VERIFICATION_AI_STATUSES,
  VERIFICATION_JOB_STATUSES,
} from "../src/models/VerificationReport.js";
import { computeArticleSnapshotHash } from "../src/services/verification/deterministicSupportService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase11_workflow_test";

const createHttpClient = (baseUrl) => {
  const cookies = new Map();

  const updateCookies = (response) => {
    const setCookies = response.headers.getSetCookie
      ? response.headers.getSetCookie()
      : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eqIdx = pair.indexOf("=");
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (val) cookies.set(name, val);
        else cookies.delete(name);
      }
    }
  };

  const request = async (method, reqPath, body = null, extraHeaders = {}, options = {}) => {
    const headers = { ...extraHeaders };
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    }
    if (
      !options.omitCsrf &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())
    ) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf && !headers["X-CSRF-Token"]) {
        headers["X-CSRF-Token"] = csrf;
      }
    }
    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(`${baseUrl}${reqPath}`, {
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
let orgA;
let orgB;
let newspaperA;
let categoryA;
let editionA;
let adminA;
let editorA1;
let editorA2;
let journalist1;
let journalist2;
let adminB;
let adminAClient;
let editorA1Client;
let editorA2Client;
let j1Client;
let j2Client;
let adminBClient;

const clearCollections = async () => {
  await Promise.all([
    Notification.deleteMany({}),
    EditorialReviewComment.deleteMany({}),
    EditorialActivity.deleteMany({}),
    VerificationActivity.deleteMany({}),
    VerificationReport.deleteMany({}),
    Edition.deleteMany({}),
    Article.deleteMany({}),
    NewspaperCategory.deleteMany({}),
    Newspaper.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
  ]);
};

const loginAs = async (email) => {
  const client = createHttpClient(baseUrl);
  await client.initCsrf();
  const res = await client.request("POST", "/api/auth/login", {
    email,
    password: "StrongPass#2026!",
  });
  assert.equal(res.status, 200);
  return client;
};

const hOrgA = () => ({ "x-organization-id": orgA._id.toString() });
const hOrgB = () => ({ "x-organization-id": orgB._id.toString() });

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await clearCollections();

  [adminA, editorA1, editorA2, journalist1, journalist2, adminB] =
    await User.create([
      {
        fullName: "Phase11 Admin Alpha",
        email: "p11-admin-a@pressora.test",
        passwordHash: "StrongPass#2026!",
        role: USER_ROLES.ADMIN,
        isEmailVerified: true,
      },
      {
        fullName: "Phase11 Editor One",
        email: "p11-editor-1@pressora.test",
        passwordHash: "StrongPass#2026!",
        role: USER_ROLES.EDITOR,
        isEmailVerified: true,
      },
      {
        fullName: "Phase11 Editor Two",
        email: "p11-editor-2@pressora.test",
        passwordHash: "StrongPass#2026!",
        role: USER_ROLES.EDITOR,
        isEmailVerified: true,
      },
      {
        fullName: "Phase11 Journalist One",
        email: "p11-j1@pressora.test",
        passwordHash: "StrongPass#2026!",
        role: USER_ROLES.JOURNALIST,
        isEmailVerified: true,
      },
      {
        fullName: "Phase11 Journalist Two",
        email: "p11-j2@pressora.test",
        passwordHash: "StrongPass#2026!",
        role: USER_ROLES.JOURNALIST,
        isEmailVerified: true,
      },
      {
        fullName: "Phase11 Admin Beta",
        email: "p11-admin-b@pressora.test",
        passwordHash: "StrongPass#2026!",
        role: USER_ROLES.ADMIN,
        isEmailVerified: true,
      },
    ]);

  [orgA, orgB] = await Organization.create([
    {
      name: "Meridian Desk Alpha",
      slug: "meridian-desk-alpha-p11",
      owner: adminA._id,
    },
    {
      name: "Pacific Desk Beta",
      slug: "pacific-desk-beta-p11",
      owner: adminB._id,
    },
  ]);

  await OrganizationMembership.create([
    {
      user: adminA._id,
      organization: orgA._id,
      role: USER_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: editorA1._id,
      organization: orgA._id,
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: editorA2._id,
      organization: orgA._id,
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: journalist1._id,
      organization: orgA._id,
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: journalist2._id,
      organization: orgA._id,
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: adminB._id,
      organization: orgB._id,
      role: USER_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
  ]);

  newspaperA = await Newspaper.create({
    organization: orgA._id,
    name: "Meridian Daily",
    slug: "meridian-daily-p11",
    language: "English",
    createdBy: adminA._id,
  });

  categoryA = await NewspaperCategory.create({
    organization: orgA._id,
    newspaper: newspaperA._id,
    name: "Civic Policy",
    slug: "civic-policy-p11",
    createdBy: adminA._id,
  });

  editionA = await Edition.create({
    organization: orgA._id,
    newspaper: newspaperA._id,
    name: "Morning Print Edition",
    editionCode: "MER-2026-1203",
    publicationDate: new Date("2026-12-04T06:00:00.000Z"),
    language: "English",
    categories: [categoryA._id],
    createdBy: adminA._id,
  });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  adminAClient = await loginAs("p11-admin-a@pressora.test");
  editorA1Client = await loginAs("p11-editor-1@pressora.test");
  editorA2Client = await loginAs("p11-editor-2@pressora.test");
  j1Client = await loginAs("p11-j1@pressora.test");
  j2Client = await loginAs("p11-j2@pressora.test");
  adminBClient = await loginAs("p11-admin-b@pressora.test");
});

test.after(async () => {
  await clearCollections();
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("1. Full happy-path editorial workflow: Draft -> Submitted -> Under Review -> Changes Requested -> Revised Submit -> Approved -> Published + Edition eligibility", async () => {
  // Journalist 1 creates a Draft
  const createRes = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Municipal Solar Microgrid Phase 1",
      newspaperId: newspaperA._id.toString(),
      categoryId: categoryA._id.toString(),
      summary: "City utilities commissioned 14 MW municipal solar arrays.",
      content:
        "City energy engineers connected three battery-backed solar microgrids serving civic transit hubs.",
      status: ARTICLE_STATUSES.DRAFT,
    },
    hOrgA()
  );
  assert.equal(createRes.status, 201);
  const articleId = createRes.body.data.article.id;
  assert.equal(createRes.body.data.article.status, ARTICLE_STATUSES.DRAFT);
  assert.equal(createRes.body.data.article.workflowVersion, 0);
  assert.equal(createRes.body.data.article.revisionNumber, 1);

  // Draft -> Submitted
  const submitRes = await j1Client.request(
    "POST",
    `/api/articles/${articleId}/submit`,
    { expectedVersion: 0, note: "Ready for desk triage" },
    hOrgA()
  );
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.body.data.article.status, ARTICLE_STATUSES.SUBMITTED);
  assert.equal(submitRes.body.data.article.workflowVersion, 1);
  assert.equal(submitRes.body.data.article.submissionCount, 1);

  // Author can withdraw before review starts (Submitted -> Draft), then resubmit
  const withdrawRes = await j1Client.request(
    "POST",
    `/api/articles/${articleId}/withdraw`,
    { expectedVersion: 1 },
    hOrgA()
  );
  assert.equal(withdrawRes.status, 200);
  assert.equal(withdrawRes.body.data.article.status, ARTICLE_STATUSES.DRAFT);

  const resubmitInit = await j1Client.request(
    "POST",
    `/api/articles/${articleId}/submit`,
    { expectedVersion: 2 },
    hOrgA()
  );
  assert.equal(resubmitInit.status, 200);
  assert.equal(resubmitInit.body.data.article.workflowVersion, 3);

  // Editor/Admin with ARTICLES_REVIEW also sees canWithdraw and can withdraw Submitted articles
  const withdrawTestCreate = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Submitted Story For Reviewer Withdraw Check",
      summary: "Summary ready for submission and reviewer withdrawal verification.",
      content: "Substantive draft copy submitted to editorial desk before review.",
      section: "Governance",
      language: "English",
      newspaperId: newspaperA._id.toString(),
      status: ARTICLE_STATUSES.SUBMITTED,
    },
    hOrgA()
  );
  assert.equal(withdrawTestCreate.status, 201);
  const withdrawTestId = withdrawTestCreate.body.data.article.id;

  const editorDetail = await editorA1Client.request(
    "GET",
    `/api/articles/${withdrawTestId}`,
    null,
    hOrgA()
  );
  assert.equal(editorDetail.status, 200);
  assert.equal(editorDetail.body.data.availableActions.canWithdraw, true);

  const adminDetail = await adminAClient.request(
    "GET",
    `/api/articles/${withdrawTestId}`,
    null,
    hOrgA()
  );
  assert.equal(adminDetail.status, 200);
  assert.equal(adminDetail.body.data.availableActions.canWithdraw, true);

  const editorWithdraw = await editorA1Client.request(
    "POST",
    `/api/articles/${withdrawTestId}/withdraw`,
    { expectedVersion: 0 },
    hOrgA()
  );
  assert.equal(editorWithdraw.status, 200);
  assert.equal(editorWithdraw.body.data.article.status, ARTICLE_STATUSES.DRAFT);

  // Non-author Journalist cannot withdraw another author's Submitted story
  const j2Create = await j1Client.request(
    "POST",
    `/api/articles/${withdrawTestId}/submit`,
    { expectedVersion: 1 },
    hOrgA()
  );
  assert.equal(j2Create.status, 200);
  const j2WithdrawBlocked = await j2Client.request(
    "POST",
    `/api/articles/${withdrawTestId}/withdraw`,
    { expectedVersion: 2 },
    hOrgA()
  );
  assert.equal(j2WithdrawBlocked.status, 403);

  // Submitted -> Under Review by Editor 1
  const reviewRes = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/start-review`,
    { expectedVersion: 3 },
    hOrgA()
  );
  assert.equal(reviewRes.status, 200);
  assert.equal(reviewRes.body.data.article.status, ARTICLE_STATUSES.UNDER_REVIEW);
  assert.equal(reviewRes.body.data.article.assignedReviewer.id, editorA1._id.toString());

  // Under Review -> Changes Requested (mandatory comment enforced)
  const missingCommentReq = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/request-changes`,
    { expectedVersion: 4, comment: "no" },
    hOrgA()
  );
  assert.equal(missingCommentReq.status, 400);

  const reqChangesRes = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/request-changes`,
    {
      expectedVersion: 4,
      comment: "Please clarify substation interconnection capacity and cite tender ID.",
    },
    hOrgA()
  );
  assert.equal(reqChangesRes.status, 200);
  assert.equal(
    reqChangesRes.body.data.article.status,
    ARTICLE_STATUSES.CHANGES_REQUESTED
  );
  assert.match(
    reqChangesRes.body.data.article.latestEditorialFeedback.comment,
    /substation interconnection capacity/
  );

  // Journalist 1 receives activity visibility + edits in Changes Requested state
  const j1Activity = await j1Client.request(
    "GET",
    "/api/dashboard/activity?limit=10",
    null,
    hOrgA()
  );
  assert.equal(j1Activity.status, 200);
  assert.ok(
    j1Activity.body.data.activities.some(
      (a) => a.action === "article_changes_requested" && a.article?.id === articleId
    )
  );

  const editRes = await j1Client.request(
    "PATCH",
    `/api/articles/${articleId}`,
    {
      expectedVersion: 5,
      content:
        "City energy engineers connected three battery-backed 14 MW solar microgrids under Tender #UT-2026-09.",
    },
    hOrgA()
  );
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.data.article.workflowVersion, 6);

  // Reporter resubmits revision -> advances revisionNumber to 2
  const resubmitRev2 = await j1Client.request(
    "POST",
    `/api/articles/${articleId}/submit`,
    { expectedVersion: 6, note: "Added Tender #UT-2026-09 details." },
    hOrgA()
  );
  assert.equal(resubmitRev2.status, 200);
  assert.equal(resubmitRev2.body.data.article.status, ARTICLE_STATUSES.SUBMITTED);
  assert.equal(resubmitRev2.body.data.article.revisionNumber, 2);

  // Article is NOT eligible for Edition while Submitted
  const ineligibleEditionAdd = await editorA1Client.request(
    "POST",
    `/api/editions/${editionA._id}/articles`,
    { articleId },
    hOrgA()
  );
  assert.equal(ineligibleEditionAdd.status, 400);

  // Editor 1 reviews and approves (Submitted -> Under Review -> Approved)
  const review2 = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/start-review`,
    { expectedVersion: 7 },
    hOrgA()
  );
  assert.equal(review2.status, 200);

  const approveRes = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/approve`,
    { expectedVersion: 8, comment: "Verified tender reference. Cleared for print." },
    hOrgA()
  );
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.data.article.status, ARTICLE_STATUSES.APPROVED);
  assert.equal(approveRes.body.data.article.approvedBy.id, editorA1._id.toString());

  // Now Approved article IS eligible for Newspaper Edition planning!
  const eligibleEditionAdd = await editorA1Client.request(
    "POST",
    `/api/editions/${editionA._id}/articles`,
    { articleId },
    hOrgA()
  );
  assert.equal(eligibleEditionAdd.status, 201);

  // Approved -> Published
  const publishRes = await adminAClient.request(
    "POST",
    `/api/articles/${articleId}/publish`,
    { expectedVersion: 9, note: "Live in digital & morning print edition." },
    hOrgA()
  );
  assert.equal(publishRes.status, 200);
  assert.equal(publishRes.body.data.article.status, ARTICLE_STATUSES.PUBLISHED);
  assert.ok(publishRes.body.data.article.publishedAt);
});

test("2. Rejection & reopening + forbidden transition matrix enforcement (including legacy dashboard endpoint)", async () => {
  const created = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Bridge Structural Retrofit Memo",
      summary: "Draft bridge budget notes awaiting confirmation.",
      content: "Engineers reviewed preliminary steel truss load figures.",
      status: ARTICLE_STATUSES.DRAFT,
    },
    hOrgA()
  );
  const articleId = created.body.data.article.id;

  // Forbidden transitions from Draft (Editor/Admin cannot skip Submitted!)
  for (const forbidden of [
    ["POST", `/api/articles/${articleId}/start-review`, {}],
    ["POST", `/api/articles/${articleId}/request-changes`, { comment: "Fix it now" }],
    ["POST", `/api/articles/${articleId}/approve`, {}],
    ["POST", `/api/articles/${articleId}/reject`, { reason: "Bad draft" }],
    ["POST", `/api/articles/${articleId}/publish`, {}],
    ["POST", `/api/articles/${articleId}/reopen-draft`, {}],
  ]) {
    const res = await adminAClient.request(forbidden[0], forbidden[1], forbidden[2], hOrgA());
    assert.equal(res.status, 400, `Expected 400 for Draft -> ${forbidden[1]}`);
  }

  // Legacy dashboard endpoint also blocks arbitrary jumps!
  const legacySkip = await adminAClient.request(
    "PATCH",
    `/api/dashboard/articles/${articleId}/status`,
    { status: ARTICLE_STATUSES.APPROVED },
    hOrgA()
  );
  assert.equal(legacySkip.status, 400);

  // Submit -> Reject (requires explicit reason) -> Reopen Draft
  await j1Client.request("POST", `/api/articles/${articleId}/submit`, {}, hOrgA());

  const badReject = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/reject`,
    { reason: "x" },
    hOrgA()
  );
  assert.equal(badReject.status, 400);

  const rejectRes = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/reject`,
    { reason: "Unconfirmed engineering dossier without signed inspection." },
    hOrgA()
  );
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.body.data.article.status, ARTICLE_STATUSES.REJECTED);

  // Rejected cannot jump directly to Approved/Published/Submitted
  const rejectedToApproved = await adminAClient.request(
    "POST",
    `/api/articles/${articleId}/approve`,
    {},
    hOrgA()
  );
  assert.equal(rejectedToApproved.status, 400);

  const reopenRes = await j1Client.request(
    "POST",
    `/api/articles/${articleId}/reopen-draft`,
    { note: "Will gather stamped inspection report." },
    hOrgA()
  );
  assert.equal(reopenRes.status, 200);
  assert.equal(reopenRes.body.data.article.status, ARTICLE_STATUSES.DRAFT);
});

test("3. Self-approval and self-review strictly prohibited for Admin and Editor authors", async () => {
  for (const [authorLabel, authorClient] of [
    ["Admin", adminAClient],
    ["Editor", editorA1Client],
  ]) {
    const createRes = await authorClient.request(
      "POST",
      "/api/articles",
      {
        title: `${authorLabel} Self-Authored Policy Brief`,
        summary: "Policy memo authored directly by senior staff.",
        content: "Comprehensive policy analysis prepared by staff member.",
        status: ARTICLE_STATUSES.SUBMITTED,
      },
      hOrgA()
    );
    assert.equal(createRes.status, 201);
    const id = createRes.body.data.article.id;

    // Author cannot assign self
    const selfAssign = await authorClient.request(
      "PATCH",
      `/api/articles/${id}/assign`,
      { reviewerId: authorLabel === "Admin" ? adminA._id.toString() : editorA1._id.toString() },
      hOrgA()
    );
    assert.equal(selfAssign.status, 400);

    // Author cannot start review, request changes, approve, or reject own article
    assert.equal(
      (await authorClient.request("POST", `/api/articles/${id}/start-review`, {}, hOrgA())).status,
      403
    );
    assert.equal(
      (
        await authorClient.request(
          "POST",
          `/api/articles/${id}/request-changes`,
          { comment: "Self critique attempt" },
          hOrgA()
        )
      ).status,
      403
    );
    assert.equal(
      (await authorClient.request("POST", `/api/articles/${id}/approve`, {}, hOrgA())).status,
      403
    );
    assert.equal(
      (
        await authorClient.request(
          "POST",
          `/api/articles/${id}/reject`,
          { reason: "Self rejection attempt" },
          hOrgA()
        )
      ).status,
      403
    );

    // Legacy PATCH /dashboard/articles/:id/status also blocks self-approval
    assert.equal(
      (
        await authorClient.request(
          "PATCH",
          `/api/dashboard/articles/${id}/status`,
          { status: ARTICLE_STATUSES.APPROVED },
          hOrgA()
        )
      ).status,
      403
    );

    // Independent editor (editorA2) CAN approve it, while author STILL cannot self-publish!
    const independentApprove = await editorA2Client.request(
      "POST",
      `/api/articles/${id}/approve`,
      {},
      hOrgA()
    );
    assert.equal(independentApprove.status, 200);

    const selfPublish = await authorClient.request(
      "POST",
      `/api/articles/${id}/publish`,
      {},
      hOrgA()
    );
    assert.equal(selfPublish.status, 403);
  }
});

test("4. Journalist ownership, edit-state locks, RBAC permissions, CSRF & cross-organization isolation", async () => {
  const j1ArtRes = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Waterfront Zoning Draft",
      summary: "Draft zoning coverage.",
      content: "Initial zoning draft for waterfront district.",
      status: ARTICLE_STATUSES.DRAFT,
    },
    hOrgA()
  );
  const j1Id = j1ArtRes.body.data.article.id;

  // Journalist 2 cannot read, edit, submit, comment, or view history of Journalist 1's article
  assert.equal((await j2Client.request("GET", `/api/articles/${j1Id}`, null, hOrgA())).status, 403);
  assert.equal(
    (await j2Client.request("PATCH", `/api/articles/${j1Id}`, { title: "Hijack" }, hOrgA())).status,
    403
  );
  assert.equal((await j2Client.request("POST", `/api/articles/${j1Id}/submit`, {}, hOrgA())).status, 403);
  assert.equal(
    (
      await j2Client.request(
        "POST",
        `/api/articles/${j1Id}/comments`,
        { comment: "Cross-peer peek" },
        hOrgA()
      )
    ).status,
    403
  );
  assert.equal((await j2Client.request("GET", `/api/articles/${j1Id}/history`, null, hOrgA())).status, 403);

  // CSRF omission rejected (403)
  assert.equal(
    (
      await j1Client.request(
        "POST",
        `/api/articles/${j1Id}/submit`,
        {},
        hOrgA(),
        { omitCsrf: true }
      )
    ).status,
    403
  );

  // Journalist 1 submits article -> Journalist 1 CANNOT edit own Submitted, Under Review, Approved, or Published copy
  assert.equal((await j1Client.request("POST", `/api/articles/${j1Id}/submit`, {}, hOrgA())).status, 200);
  assert.equal(
    (await j1Client.request("PATCH", `/api/articles/${j1Id}`, { title: "Sneaky Edit After Submit" }, hOrgA())).status,
    403
  );

  // Journalist CANNOT call review/assign/approve/reject/publish
  assert.equal((await j1Client.request("POST", `/api/articles/${j1Id}/start-review`, {}, hOrgA())).status, 403);
  assert.equal(
    (
      await j1Client.request(
        "PATCH",
        `/api/articles/${j1Id}/assign`,
        { reviewerId: editorA1._id.toString() },
        hOrgA()
      )
    ).status,
    403
  );
  assert.equal((await j1Client.request("POST", `/api/articles/${j1Id}/approve`, {}, hOrgA())).status, 403);

  // Journalist CANNOT reverse Submitted/Approved/Published via legacy AI update route either!
  assert.equal(
    (
      await j1Client.request(
        "PATCH",
        `/api/ai/articles/${j1Id}`,
        { title: "Bypass via AI editor" },
        hOrgA()
      )
    ).status,
    403
  );

  // Cross-organization Admin B spoofed Org A header rejected (403) & Org B header accessing Org A article returns 404
  assert.equal((await adminBClient.request("GET", `/api/articles/${j1Id}`, null, hOrgA())).status, 403);
  assert.equal((await adminBClient.request("GET", `/api/articles/${j1Id}`, null, hOrgB())).status, 404);
  assert.equal(
    (await adminBClient.request("POST", `/api/articles/${j1Id}/approve`, {}, hOrgB())).status,
    404
  );
});

test("5. Reviewer assignment validation & exclusive non-Admin reviewer lock", async () => {
  const artRes = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Ferry Terminal Procurement Inquiry",
      summary: "Draft summary for ferry procurement.",
      content: "Procurement bid documents indicate multi-vendor shortlist.",
      status: ARTICLE_STATUSES.SUBMITTED,
    },
    hOrgA()
  );
  const articleId = artRes.body.data.article.id;

  // Reject Journalist target, cross-org target, and invalid ID
  assert.equal(
    (
      await adminAClient.request(
        "PATCH",
        `/api/articles/${articleId}/assign`,
        { reviewerId: journalist2._id.toString() },
        hOrgA()
      )
    ).status,
    400
  );
  assert.equal(
    (
      await adminAClient.request(
        "PATCH",
        `/api/articles/${articleId}/assign`,
        { reviewerId: adminB._id.toString() },
        hOrgA()
      )
    ).status,
    400
  );

  // Assign specifically to Editor A2
  const assignRes = await adminAClient.request(
    "PATCH",
    `/api/articles/${articleId}/assign`,
    { reviewerId: editorA2._id.toString(), expectedVersion: 0, note: "Assigning to transport editor" },
    hOrgA()
  );
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.body.data.article.assignedReviewer.id, editorA2._id.toString());

  // Unassigned Editor A1 CANNOT commandeer Editor A2's assigned review (403), while Editor A2 CAN review
  assert.equal(
    (
      await editorA1Client.request(
        "POST",
        `/api/articles/${articleId}/start-review`,
        { expectedVersion: 1 },
        hOrgA()
      )
    ).status,
    403
  );
  assert.equal(
    (
      await editorA2Client.request(
        "POST",
        `/api/articles/${articleId}/start-review`,
        { expectedVersion: 1 },
        hOrgA()
      )
    ).status,
    200
  );
});

test("6. Concurrency safety: Promise.all approve vs reject, duplicate submit & stale workflowVersion 409", async () => {
  const draftRes = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "High-Speed Corridor Cost Overrun",
      summary: "Budget audit summary.",
      content: "Auditors identified $18M signal modernization variance.",
      status: ARTICLE_STATUSES.DRAFT,
    },
    hOrgA()
  );
  const articleId = draftRes.body.data.article.id;

  // Concurrent duplicate submission: exactly 1 succeeds (200), 1 rejected (409)
  const [sub1, sub2] = await Promise.all([
    j1Client.request("POST", `/api/articles/${articleId}/submit`, { expectedVersion: 0 }, hOrgA()),
    j1Client.request("POST", `/api/articles/${articleId}/submit`, { expectedVersion: 0 }, hOrgA()),
  ]);
  const subStatuses = [sub1.status, sub2.status].sort();
  assert.deepEqual(subStatuses, [200, 409]);

  // Sequential repeat submission returns 409 Conflict
  const dupSeq = await j1Client.request("POST", `/api/articles/${articleId}/submit`, {}, hOrgA());
  assert.equal(dupSeq.status, 409);

  // Move to Under Review (version 1 -> 2)
  const sr = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/start-review`,
    { expectedVersion: 1 },
    hOrgA()
  );
  assert.equal(sr.status, 200);
  assert.equal(sr.body.data.article.workflowVersion, 2);

  // Stale expectedVersion = 0 or 1 rejected cleanly with 409
  const staleApprove = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/approve`,
    { expectedVersion: 1 },
    hOrgA()
  );
  assert.equal(staleApprove.status, 409);

  // Concurrent conflicting decisions (Assigned Editor 1 Approve vs Admin A Reject at expectedVersion 2):
  const [cApprove, cReject] = await Promise.all([
    editorA1Client.request("POST", `/api/articles/${articleId}/approve`, { expectedVersion: 2 }, hOrgA()),
    adminAClient.request(
      "POST",
      `/api/articles/${articleId}/reject`,
      { expectedVersion: 2, reason: "Simultaneous rejection test" },
      hOrgA()
    ),
  ]);
  assert.deepEqual([cApprove.status, cReject.status].sort(), [200, 409]);

  const finalArt = await Article.findById(articleId);
  assert.equal(finalArt.workflowVersion, 3);
  assert.equal(finalArt.submissionCount, 1);
  assert.ok([ARTICLE_STATUSES.APPROVED, ARTICLE_STATUSES.REJECTED].includes(finalArt.status));

  // Stale workflowVersion also rejected via legacy PATCH /api/ai/articles/:id
  const staleAiPatch = await editorA1Client.request(
    "PATCH",
    `/api/ai/articles/${articleId}`,
    { expectedVersion: 0, title: "Stale edit" },
    hOrgA()
  );
  assert.equal(staleAiPatch.status, 409);
});

test("7. Comments, immutable audit logs (EditorialActivity & EditorialReviewComment), and private recipient Notifications", async () => {
  const resArt = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Urban Transit Fare Policy Revision",
      summary: "Transit authority proposed simplified zone fares.",
      content: "Board will hold public hearings across four districts.",
      status: ARTICLE_STATUSES.SUBMITTED,
    },
    hOrgA()
  );
  const articleId = resArt.body.data.article.id;

  // Editor requests changes & adds extra feedback comment
  await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/request-changes`,
    { expectedVersion: 0, comment: "Include district hearing calendar dates." },
    hOrgA()
  );
  const commentPost = await editorA1Client.request(
    "POST",
    `/api/articles/${articleId}/comments`,
    { comment: "Also verify student pass exemption rate." },
    hOrgA()
  );
  assert.equal(commentPost.status, 201);

  const commentsRes = await j1Client.request(
    "GET",
    `/api/articles/${articleId}/comments`,
    null,
    hOrgA()
  );
  assert.equal(commentsRes.status, 200);
  assert.equal(commentsRes.body.data.comments.length, 2);

  // History endpoint accessible to author Journalist 1
  const histRes = await j1Client.request(
    "GET",
    `/api/articles/${articleId}/history`,
    null,
    hOrgA()
  );
  assert.equal(histRes.status, 200);
  assert.ok(histRes.body.data.history.some((h) => h.action === "article_changes_requested"));

  // Append-only immutability on EditorialActivity & EditorialReviewComment
  const actDoc = await EditorialActivity.findOne({ organization: orgA._id, article: articleId });
  const cmtDoc = await EditorialReviewComment.findOne({ organization: orgA._id, article: articleId });
  assert.ok(actDoc && cmtDoc);

  await assert.rejects(
    EditorialActivity.updateOne({ _id: actDoc._id }, { $set: { summary: "Tampered" } }),
    /append-only/i
  );
  await assert.rejects(
    EditorialActivity.deleteOne({ _id: actDoc._id }),
    /append-only/i
  );
  await assert.rejects(
    EditorialReviewComment.updateOne({ _id: cmtDoc._id }, { $set: { comment: "Tampered" } }),
    /append-only/i
  );
  await assert.rejects(
    EditorialReviewComment.deleteOne({ _id: cmtDoc._id }),
    /append-only/i
  );

  // Notifications isolation & mark-read
  const j1Notifs = await j1Client.request("GET", "/api/notifications?unreadOnly=true", null, hOrgA());
  assert.equal(j1Notifs.status, 200);
  const targetNotif = j1Notifs.body.data.notifications.find(
    (n) => n.type === NOTIFICATION_TYPES.ARTICLE_CHANGES_REQUESTED && n.article?.id === articleId
  );
  assert.ok(targetNotif);

  // Journalist 2 CANNOT view or mark Journalist 1's notification read (403)
  const j2StealRead = await j2Client.request(
    "PATCH",
    `/api/notifications/${targetNotif.id}/read`,
    {},
    hOrgA()
  );
  assert.equal(j2StealRead.status, 403);

  const readRes = await j1Client.request(
    "PATCH",
    `/api/notifications/${targetNotif.id}/read`,
    {},
    hOrgA()
  );
  assert.equal(readRes.status, 200);
  assert.equal(readRes.body.data.notification.isRead, true);

  const readAllRes = await j1Client.request("POST", "/api/notifications/read-all", {}, hOrgA());
  assert.equal(readAllRes.status, 200);
});

test("8. Phase 10 integration: no synthetic verification, optional org sign-off gate & edit sign-off invalidation", async () => {
  // Enable requireVerificationSignOffForApproval on Org A temporarily
  await Organization.updateOne(
    { _id: orgA._id },
    { $set: { "editorialPolicy.requireVerificationSignOffForApproval": true } }
  );

  try {
    const createRes = await j1Client.request(
      "POST",
      "/api/articles",
      {
        title: "Clean Fuel Transit Bond Report",
        summary: "Requires verification sign-off under policy.",
        content: "Council approved a $30M green transit modernization bond.",
        status: ARTICLE_STATUSES.SUBMITTED,
      },
      hOrgA()
    );
    const articleId = createRes.body.data.article.id;
    const articleDoc = await Article.findById(articleId);

    // Without signed-off Phase 10 VerificationReport, approval is blocked (409)
    const blockedApprove = await editorA1Client.request(
      "POST",
      `/api/articles/${articleId}/approve`,
      {},
      hOrgA()
    );
    assert.equal(blockedApprove.status, 409);

    // Seed signed-off Phase 10 VerificationReport for current article content
    const signedAt = new Date();
    const initialHash = computeArticleSnapshotHash(articleDoc);
    const signedReport = await VerificationReport.create({
      organization: orgA._id,
      article: articleDoc._id,
      triggeredBy: editorA1._id,
      triggerMode: "sync",
      jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED,
      aiStatus: VERIFICATION_AI_STATUSES.COMPLETED,
      overallStatus: "pending_review",
      claimCounts: { total: 0, verified: 0, contradicted: 0, unverified: 0 },
      reviewStatus: REPORT_REVIEW_STATUSES.SIGNED_OFF,
      articleSnapshotHash: initialHash,
      signOffSnapshotHash: initialHash,
      humanReviewedBy: editorA1._id,
      humanReviewedAt: signedAt,
      reviewVersion: 1,
    });
    await Article.updateOne(
      { _id: articleDoc._id },
      {
        $set: {
          "verificationSummary.latestReport": signedReport._id,
          "verificationSummary.latestReportCreatedAt": signedReport.createdAt,
          "verificationSummary.reportReviewVersion": 1,
          "verificationSummary.overallStatus": signedReport.overallStatus,
          "verificationSummary.claimCounts": signedReport.claimCounts,
          "verificationSummary.humanSignOffBy": editorA1._id,
          "verificationSummary.humanSignOffAt": signedAt,
        },
      }
    );

    // Editing content while Submitted (as Editor) invalidates active signed-off VerificationReport immediately!
    const editRes = await editorA1Client.request(
      "PATCH",
      `/api/articles/${articleId}`,
      {
        expectedVersion: 0,
        content: "Council approved a $32M green transit modernization bond.",
      },
      hOrgA()
    );
    assert.equal(editRes.status, 200);

    const reportAfterEdit = await VerificationReport.findById(signedReport._id);
    const articleAfterEdit = await Article.findById(articleId);
    assert.equal(reportAfterEdit.reviewStatus, REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED);
    assert.equal(articleAfterEdit.verificationSummary.humanSignOffBy, null);

    // With invalidated sign-off, approval remains blocked until re-signed!
    const blockedAfterEdit = await editorA1Client.request(
      "POST",
      `/api/articles/${articleId}/approve`,
      { expectedVersion: 1 },
      hOrgA()
    );
    assert.equal(blockedAfterEdit.status, 409);

    // Fresh sign-off with updated snapshot hash unblocks editorial approval
    const refreshedSignOffAt = new Date();
    const refreshedHash = computeArticleSnapshotHash(articleAfterEdit);
    await VerificationReport.updateOne(
      { _id: signedReport._id },
      {
        $set: {
          reviewStatus: REPORT_REVIEW_STATUSES.SIGNED_OFF,
          articleSnapshotHash: refreshedHash,
          signOffSnapshotHash: refreshedHash,
          humanReviewedBy: editorA1._id,
          humanReviewedAt: refreshedSignOffAt,
        },
        $inc: { reviewVersion: 1 },
      }
    );
    const refreshedReport = await VerificationReport.findById(signedReport._id).lean();
    await Article.updateOne(
      { _id: articleId },
      {
        $set: {
          "verificationSummary.latestReport": refreshedReport._id,
          "verificationSummary.latestReportCreatedAt": refreshedReport.createdAt,
          "verificationSummary.reportReviewVersion": refreshedReport.reviewVersion,
          "verificationSummary.overallStatus": refreshedReport.overallStatus,
          "verificationSummary.claimCounts": refreshedReport.claimCounts,
          "verificationSummary.humanSignOffBy": editorA1._id,
          "verificationSummary.humanSignOffAt": refreshedSignOffAt,
        },
      }
    );

    const approveSuccess = await editorA1Client.request(
      "POST",
      `/api/articles/${articleId}/approve`,
      { expectedVersion: 1 },
      hOrgA()
    );
    assert.equal(approveSuccess.status, 200);

    // Editorial approval NEVER fabricates aiMetadata.humanVerifiedAt/By
    const finalArticle = await Article.findById(articleId);
    assert.equal(finalArticle.status, ARTICLE_STATUSES.APPROVED);
    assert.equal(finalArticle.aiMetadata.humanVerifiedAt, null);
    assert.equal(finalArticle.aiMetadata.humanVerifiedBy, null);
  } finally {
    await Organization.updateOne(
      { _id: orgA._id },
      { $set: { "editorialPolicy.requireVerificationSignOffForApproval": false } }
    );
  }
});

test("9. Article language and languageCode persistence, normalization, update & legacy compatibility", async () => {
  // 1. Explicit English -> en, Gujarati -> gu, Hindi -> hi
  for (const [language, expectedCode] of [
    ["English", "en"],
    ["Gujarati", "gu"],
    ["Hindi", "hi"],
  ]) {
    const res = await j1Client.request(
      "POST",
      "/api/articles",
      {
        title: `Language Test ${language}`,
        summary: `Summary for ${language}`,
        content: `Body copy for ${language}.`,
        language,
        languageCode: expectedCode,
        status: ARTICLE_STATUSES.DRAFT,
      },
      hOrgA()
    );
    assert.equal(res.status, 201);
    assert.equal(res.body.data.article.language, language);
    assert.equal(res.body.data.article.languageCode, expectedCode);

    const dbDoc = await Article.findById(res.body.data.article.id).lean();
    assert.equal(dbDoc.language, language);
    assert.equal(dbDoc.languageCode, expectedCode);
  }

  // 2. Legacy request omitting languageCode derives code for known languages and allows custom legacy names
  const legacyKnownRes = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Legacy Payload Without Code",
      summary: "Legacy client payload.",
      content: "Legacy body copy.",
      language: "English",
      status: ARTICLE_STATUSES.DRAFT,
    },
    hOrgA()
  );
  assert.equal(legacyKnownRes.status, 201);
  assert.equal(legacyKnownRes.body.data.article.language, "English");
  assert.equal(legacyKnownRes.body.data.article.languageCode, "en");
  const legacyKnownDb = await Article.findById(legacyKnownRes.body.data.article.id).lean();
  assert.equal(legacyKnownDb.languageCode, "en");

  const legacyCustomRes = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Legacy Custom Language Article",
      summary: "Custom regional name without catalog code.",
      content: "Regional body copy.",
      language: "Bhojpuri",
      status: ARTICLE_STATUSES.DRAFT,
    },
    hOrgA()
  );
  assert.equal(legacyCustomRes.status, 201);
  assert.equal(legacyCustomRes.body.data.article.language, "Bhojpuri");
  assert.equal(legacyCustomRes.body.data.article.languageCode, "");

  // 3. Article update language change updates languageCode; omitting language/languageCode preserves existing code
  const artId = legacyKnownRes.body.data.article.id;

  const updateToGujarati = await j1Client.request(
    "PATCH",
    `/api/articles/${artId}`,
    {
      language: "Gujarati",
      expectedVersion: 0,
    },
    hOrgA()
  );
  assert.equal(updateToGujarati.status, 200);
  assert.equal(updateToGujarati.body.data.article.language, "Gujarati");
  assert.equal(updateToGujarati.body.data.article.languageCode, "gu");

  const updateToHindiNormalized = await j1Client.request(
    "PATCH",
    `/api/articles/${artId}`,
    {
      language: "Hindi",
      languageCode: "HI-IN",
      expectedVersion: 1,
    },
    hOrgA()
  );
  assert.equal(updateToHindiNormalized.status, 200);
  assert.equal(updateToHindiNormalized.body.data.article.language, "Hindi");
  assert.equal(updateToHindiNormalized.body.data.article.languageCode, "hi");

  const updateSummaryOnly = await j1Client.request(
    "PATCH",
    `/api/articles/${artId}`,
    {
      summary: "Updated summary only.",
      expectedVersion: 2,
    },
    hOrgA()
  );
  assert.equal(updateSummaryOnly.status, 200);
  assert.equal(updateSummaryOnly.body.data.article.language, "Hindi");
  assert.equal(updateSummaryOnly.body.data.article.languageCode, "hi");

  // Unchanged language with omitted languageCode does not overwrite pre-existing custom languageCode
  const seededLegacy = await Article.create({
    organization: orgA._id,
    author: journalist1._id,
    title: "Seeded Custom Code Article",
    summary: "Legacy custom languageCode.",
    content: "Legacy body.",
    language: "Bhojpuri",
    languageCode: "bho",
    status: ARTICLE_STATUSES.DRAFT,
  });
  const preserveCodeUpdate = await j1Client.request(
    "PATCH",
    `/api/articles/${seededLegacy._id.toString()}`,
    {
      title: "Seeded Custom Code Article Edited",
      language: "Bhojpuri",
      expectedVersion: 0,
    },
    hOrgA()
  );
  assert.equal(preserveCodeUpdate.status, 200);
  assert.equal(preserveCodeUpdate.body.data.article.languageCode, "bho");

  // 4. Invalid languageCode handling on create & update returns 400 and leaves record intact
  const invalidCreate = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Invalid Code Article",
      summary: "Should fail.",
      content: "Should fail.",
      language: "English",
      languageCode: "invalid_xx",
      status: ARTICLE_STATUSES.DRAFT,
    },
    hOrgA()
  );
  assert.equal(invalidCreate.status, 400);

  const invalidUpdate = await j1Client.request(
    "PATCH",
    `/api/articles/${artId}`,
    {
      language: "English",
      languageCode: "invalid_xx",
      expectedVersion: 3,
    },
    hOrgA()
  );
  assert.equal(invalidUpdate.status, 400);

  const persistedAfterInvalid = await Article.findById(artId).lean();
  assert.equal(persistedAfterInvalid.language, "Hindi");
  assert.equal(persistedAfterInvalid.languageCode, "hi");
});

test("10. Newspaper distribution persists districtCode ('ahmedabad') and article/dashboard lists return populated newspaper region & distribution", async () => {
  const createPaperRes = await adminAClient.request(
    "POST",
    "/api/newspapers",
    {
      name: "Gujarat Daily Samachar Polish",
      language: "Gujarati",
      languageCode: "gu",
      supportedLanguages: [{ code: "gu", name: "Gujarati", script: "Gujarati" }],
      timezone: "Asia/Kolkata",
      distribution: {
        country: "India",
        state: "Gujarat",
        stateCode: "GJ",
        district: "Ahmedabad",
        districtCode: "",
        city: "Ahmedabad",
        coverageType: "district",
      },
    },
    hOrgA()
  );
  assert.equal(createPaperRes.status, 201);
  const createdPaper = createPaperRes.body.data.newspaper;
  assert.equal(createdPaper.distribution.district, "Ahmedabad");
  assert.equal(createdPaper.distribution.districtCode, "ahmedabad");

  const dbPaper = await Newspaper.findById(createdPaper.id).lean();
  assert.equal(dbPaper.distribution.districtCode, "ahmedabad");

  const createArtRes = await j1Client.request(
    "POST",
    "/api/articles",
    {
      title: "Ahmedabad Region Populated Story",
      summary: "Verifies newspaper distribution in Review Queue and Dashboard.",
      content: "Full story copy for Ahmedabad regional display verification.",
      newspaperId: createdPaper.id,
      language: "English",
      languageCode: "en",
      status: ARTICLE_STATUSES.SUBMITTED,
    },
    hOrgA()
  );
  assert.equal(createArtRes.status, 201);
  const artId = createArtRes.body.data.article.id;

  // Editor Review Queue / GET /api/articles includes populated newspaper distribution
  const editorListRes = await editorA1Client.request(
    "GET",
    "/api/articles?status=Submitted",
    null,
    hOrgA()
  );
  assert.equal(editorListRes.status, 200);
  const listed = editorListRes.body.data.articles.find((a) => a.id === artId);
  assert.ok(listed, "Submitted article should appear in editor article list");
  assert.equal(listed.newspaper.name, "Gujarat Daily Samachar Polish");
  assert.equal(listed.newspaper.distribution.state, "Gujarat");
  assert.equal(listed.newspaper.distribution.district, "Ahmedabad");
  assert.equal(listed.newspaper.distribution.districtCode, "ahmedabad");

  // Dashboard recent articles also includes populated newspaper distribution while maintaining Journalist author scoping
  const j1RecentRes = await j1Client.request(
    "GET",
    "/api/dashboard/recent-articles?limit=20",
    null,
    hOrgA()
  );
  assert.equal(j1RecentRes.status, 200);
  const j1RecentItem = j1RecentRes.body.data.articles.find((a) => a.id === artId);
  assert.ok(j1RecentItem);
  assert.equal(j1RecentItem.newspaper.distribution.state, "Gujarat");
  assert.equal(j1RecentItem.newspaper.distribution.district, "Ahmedabad");

  const j2RecentRes = await j2Client.request(
    "GET",
    "/api/dashboard/recent-articles?limit=20",
    null,
    hOrgA()
  );
  assert.equal(j2RecentRes.status, 200);
  assert.equal(
    j2RecentRes.body.data.articles.some((a) => a.id === artId),
    false,
    "Journalist 2 must not see Journalist 1 recent article"
  );
});
