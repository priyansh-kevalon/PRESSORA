import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import env from "../src/config/env.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import ArticleClaim, {
  CLAIM_AI_STATUSES,
  CLAIM_HUMAN_STATUSES,
} from "../src/models/ArticleClaim.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import User, { USER_ROLES } from "../src/models/User.js";
import VerificationActivity from "../src/models/VerificationActivity.js";
import VerificationEvidence, {
  EVIDENCE_STANCES,
  EVIDENCE_TYPES,
  HUMAN_EVIDENCE_REVIEW_STATUSES,
} from "../src/models/VerificationEvidence.js";
import VerificationReport, {
  REPORT_REVIEW_STATUSES,
  VERIFICATION_AI_STATUSES,
  VERIFICATION_JOB_STATUSES,
} from "../src/models/VerificationReport.js";
import { setAiProviderTransportForTesting } from "../src/services/ai/aiProvider.js";
import { computeArticleSnapshotHash } from "../src/services/verification/deterministicSupportService.js";
import { assessClaimsAgainstEvidence } from "../src/services/verification/factCheckEngineService.js";
import { applyArticleSummaryUpdateFromReport } from "../src/services/verification/humanReviewService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase10_stage4_test";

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
    return { status: response.status, body: json, headers: response.headers };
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
let adminA;
let editorA;
let journalist1;
let journalist2;
let editorB;
let articleJ1;
let articleOrgB;
let adminAClient;
let editorAClient;
let journalist1Client;
let journalist2Client;
let editorBClient;

const clearCollections = async () => {
  await Promise.all([
    VerificationActivity.deleteMany({}),
    EditorialActivity.deleteMany({}),
    VerificationEvidence.deleteMany({}),
    ArticleClaim.deleteMany({}),
    VerificationReport.deleteMany({}),
    Article.deleteMany({}),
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
  assert.equal(res.status, 200);
  return c;
};

const seedReportFixture = async ({
  withHighConflict = true,
  article = articleJ1,
} = {}) => {
  const report = await VerificationReport.create({
    organization: orgA._id,
    article: article._id,
    triggeredBy: editorA._id,
    triggerMode: "sync",
    jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED,
    aiStatus: VERIFICATION_AI_STATUSES.COMPLETED,
    provider: "openai",
    model: "mock-gpt",
    articleSnapshotHash: computeArticleSnapshotHash(article),
  });

  const [claim1, claim2] = await ArticleClaim.create([
    {
      organization: orgA._id,
      report: report._id,
      article: article._id,
      claimIndex: 0,
      claimText: "Municipal council approved a $24 million transit bond.",
      claimCategory: "statistic",
      sourceSentence: "Municipal council approved a $24 million transit bond.",
      aiStatus: CLAIM_AI_STATUSES.SUPPORTED,
      aiConfidence: 84,
      aiRationale: "Supported by Gazette minutes.",
      missingInformation: ["Final signed bond schedule"],
    },
    {
      organization: orgA._id,
      report: report._id,
      article: article._id,
      claimIndex: 1,
      claimText: "Depot construction begins November 2026.",
      claimCategory: "event",
      sourceSentence: "Depot construction begins November 2026.",
      aiStatus: CLAIM_AI_STATUSES.CONTRADICTED,
      aiConfidence: 72,
      aiRationale: "Contractor notice lists March 2027.",
    },
  ]);

  const [evSupport, evConflict] = await VerificationEvidence.create([
    {
      organization: orgA._id,
      report: report._id,
      article: article._id,
      claim: claim1._id,
      evidenceType: EVIDENCE_TYPES.SOURCE_URL,
      stance: EVIDENCE_STANCES.SUPPORTING,
      title: "City Council Gazette Minutes",
      url: "https://council.pressora-test.org/minutes/2026-09",
      domain: "council.pressora-test.org",
      excerpt: "Approved $24 million transit bond on September 12.",
      credibilitySnapshot: { tier: "trusted", score: 85 },
      addedBy: editorA._id,
    },
    {
      organization: orgA._id,
      report: report._id,
      article: article._id,
      claim: claim2._id,
      evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
      stance: EVIDENCE_STANCES.CONTRADICTING,
      title: "Contractor Engineering Addendum",
      excerpt: "Civil works start March 2027 due to utility relocation.",
      credibilitySnapshot: { tier: "trusted", score: 85 },
      addedBy: editorA._id,
    },
  ]);

  await ArticleClaim.updateOne(
    { _id: claim1._id },
    { $set: { evidenceRefs: [evSupport._id], supportingEvidenceRefs: [evSupport._id] } }
  );
  await ArticleClaim.updateOne(
    { _id: claim2._id },
    { $set: { evidenceRefs: [evConflict._id], contradictingEvidenceRefs: [evConflict._id] } }
  );

  if (withHighConflict) {
    await VerificationReport.updateOne(
      { _id: report._id },
      {
        $set: {
          conflictAlerts: [
            {
              severity: "high",
              description: "Conflicting start dates across official records.",
              claimIds: [claim2._id],
              evidenceIds: [evConflict._id],
            },
          ],
          rumourSignals: ["Timing discrepancy requires editorial verification."],
        },
      }
    );
  }

  const freshReport = await VerificationReport.findById(report._id);
  return { report: freshReport, claim1, claim2, evSupport, evConflict };
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await VerificationReport.syncIndexes();
  await clearCollections();

  [adminA, editorA, journalist1, journalist2, editorB] = await User.create([
    {
      fullName: "Stage4 Admin Alpha",
      email: "stage4-admin-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    },
    {
      fullName: "Stage4 Editor Alpha",
      email: "stage4-editor-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
    {
      fullName: "Stage4 Journalist One",
      email: "stage4-j1@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
    {
      fullName: "Stage4 Journalist Two",
      email: "stage4-j2@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
    {
      fullName: "Stage4 Editor Beta",
      email: "stage4-editor-b@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
  ]);

  orgA = await Organization.create({
    name: "Stage4 Daily Alpha",
    slug: "stage4-daily-alpha",
    owner: adminA._id,
  });
  orgB = await Organization.create({
    name: "Stage4 Post Beta",
    slug: "stage4-post-beta",
    owner: editorB._id,
  });

  await OrganizationMembership.create([
    {
      organization: orgA._id,
      user: adminA._id,
      role: USER_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      organization: orgA._id,
      user: editorA._id,
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      organization: orgA._id,
      user: journalist1._id,
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      organization: orgA._id,
      user: journalist2._id,
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      organization: orgB._id,
      user: editorB._id,
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
  ]);

  [articleJ1, articleOrgB] = await Article.create([
    {
      organization: orgA._id,
      author: journalist1._id,
      title: "Municipal Council Approves $24 Million Transit Bond",
      summary: "Bond package covers northern corridor depot.",
      content:
        "Municipal council approved a $24 million transit bond. Depot construction begins November 2026.",
      status: ARTICLE_STATUSES.DRAFT,
    },
    {
      organization: orgB._id,
      author: editorB._id,
      title: "Beta Offshore Wind Grid Expansion",
      summary: "Beta story summary.",
      content: "Beta org offshore turbines reached 200 MW capacity.",
      status: ARTICLE_STATUSES.DRAFT,
    },
  ]);

  const app = createApp();
  server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  [adminAClient, editorAClient, journalist1Client, journalist2Client, editorBClient] =
    await Promise.all([
      loginAs("stage4-admin-a@pressora.test"),
      loginAs("stage4-editor-a@pressora.test"),
      loginAs("stage4-j1@pressora.test"),
      loginAs("stage4-j2@pressora.test"),
      loginAs("stage4-editor-b@pressora.test"),
    ]);
});

test.afterEach(() => {
  setAiProviderTransportForTesting(null);
});

test.after(async () => {
  try {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await clearCollections();
  } finally {
    await mongoose.disconnect();
  }
});

test("1. Human claim review workflow: all 5 decisions, validation, decision history, explicit update reason & silent-overwrite prevention", async () => {
  const { report, claim1, claim2 } = await seedReportFixture({ withHighConflict: false });

  // List & single claim read
  const listRes = await editorAClient.request(
    "GET",
    `/api/verification/reports/${report._id}/claims`
  );
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.data.claims.length, 2);
  assert.equal(listRes.body.data.report.lockOwner, undefined);
  assert.equal(listRes.body.data.report.leaseEpoch, undefined);

  const singleRes = await editorAClient.request(
    "GET",
    `/api/verification/reports/${report._id}/claims/${claim1._id}`
  );
  assert.equal(singleRes.status, 200);
  assert.equal(singleRes.body.data.associatedEvidence.length, 1);

  // Reject invalid decision enum
  const invalidDecision = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    { decision: "auto_approved" }
  );
  assert.equal(invalidDecision.status, 400);

  // Valid initial human verification on claim1
  const review1 = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    {
      decision: CLAIM_HUMAN_STATUSES.VERIFIED,
      notes: "Confirmed directly against Gazette Minutes item #4.",
      expectedVersion: 0,
    }
  );
  assert.equal(review1.status, 200);
  assert.equal(review1.body.data.claim.humanStatus, CLAIM_HUMAN_STATUSES.VERIFIED);
  assert.equal(review1.body.data.claim.verifiedBy._id, editorA._id.toString());
  assert.ok(review1.body.data.claim.verifiedAt);
  assert.equal(review1.body.data.claim.reviewVersion, 1);
  // AI fields preserved separately
  assert.equal(review1.body.data.claim.aiStatus, CLAIM_AI_STATUSES.SUPPORTED);

  // Prevent silent overwrite via second POST -> 409
  const silentOverwriteAttempt = await adminAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.DISPUTED }
  );
  assert.equal(silentOverwriteAttempt.status, 409);

  // PATCH update without reason or without expectedVersion -> 400
  const missingReason = await adminAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    {
      decision: CLAIM_HUMAN_STATUSES.PARTIALLY_VERIFIED,
      expectedVersion: 1,
    }
  );
  assert.equal(missingReason.status, 400);

  // Valid PATCH update with explicit reason & matching expectedVersion
  const updatedReview = await adminAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    {
      decision: CLAIM_HUMAN_STATUSES.PARTIALLY_VERIFIED,
      notes: "Bond approved, disbursement schedule still pending.",
      reason: "Deputy Treasurer clarification received.",
      expectedVersion: 1,
    }
  );
  assert.equal(updatedReview.status, 200);
  assert.equal(
    updatedReview.body.data.claim.humanStatus,
    CLAIM_HUMAN_STATUSES.PARTIALLY_VERIFIED
  );
  assert.equal(updatedReview.body.data.claim.reviewVersion, 2);

  // Test remaining decision enums (false, disputed, unable_to_verify)
  const submitFalse = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim2._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.FALSE, notes: "Date contradicts schedule." }
  );
  assert.equal(submitFalse.status, 200);

  const updDisputed = await editorAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/claims/${claim2._id}/review`,
    {
      decision: CLAIM_HUMAN_STATUSES.DISPUTED,
      reason: "Contractor issued conflicting statement.",
      expectedVersion: 1,
    }
  );
  assert.equal(updDisputed.status, 200);

  const updUnable = await editorAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/claims/${claim2._id}/review`,
    {
      decision: CLAIM_HUMAN_STATUSES.UNABLE_TO_VERIFY,
      reason: "Primary engineering annex unavailable before deadline.",
      expectedVersion: 2,
    }
  );
  assert.equal(updUnable.status, 200);

  // Full immutable decision history persisted cleanly
  const histRes = await editorAClient.request(
    "GET",
    `/api/verification/reports/${report._id}/claims/${claim2._id}/history`
  );
  assert.equal(histRes.status, 200);
  assert.equal(histRes.body.data.decisionHistory.length, 3);
  assert.deepEqual(
    histRes.body.data.decisionHistory.map((h) => h.decision),
    [
      CLAIM_HUMAN_STATUSES.FALSE,
      CLAIM_HUMAN_STATUSES.DISPUTED,
      CLAIM_HUMAN_STATUSES.UNABLE_TO_VERIFY,
    ]
  );
  assert.equal(histRes.body.data.activity.length, 3);
});

test("2. Concurrent reviewer updates: Promise.all optimistic concurrency returns exactly 1 winner and 1 409 Conflict", async () => {
  const { report, claim1 } = await seedReportFixture({ withHighConflict: false });

  // Concurrent initial POST submissions on pending claim1
  const [raceA, raceB] = await Promise.all([
    editorAClient.request(
      "POST",
      `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
      { decision: CLAIM_HUMAN_STATUSES.VERIFIED, expectedVersion: 0 }
    ),
    adminAClient.request(
      "POST",
      `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
      { decision: CLAIM_HUMAN_STATUSES.DISPUTED, expectedVersion: 0 }
    ),
  ]);

  const statusesInit = [raceA.status, raceB.status].sort();
  assert.deepEqual(statusesInit, [200, 409]);

  // Concurrent PATCH updates on version 1 -> exactly ONE succeeds, ONE fails 409
  const [patchA, patchB] = await Promise.all([
    editorAClient.request(
      "PATCH",
      `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
      {
        decision: CLAIM_HUMAN_STATUSES.PARTIALLY_VERIFIED,
        reason: "Reviewer A concurrent edit",
        expectedVersion: 1,
      }
    ),
    adminAClient.request(
      "PATCH",
      `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
      {
        decision: CLAIM_HUMAN_STATUSES.FALSE,
        reason: "Reviewer B concurrent edit",
        expectedVersion: 1,
      }
    ),
  ]);

  const statusesPatch = [patchA.status, patchB.status].sort();
  assert.deepEqual(statusesPatch, [200, 409]);

  const finalClaim = await ArticleClaim.findById(claim1._id);
  assert.equal(finalClaim.reviewVersion, 2);
  assert.equal(finalClaim.humanDecisionHistory.length, 2);
});

test("3. Evidence review: accepted, rejected, needs_more_review preserve original provenance & never auto-verify claims", async () => {
  const { report, claim1, claim2, evSupport, evConflict } =
    await seedReportFixture();

  // Accept supporting evidence
  const accRes = await editorAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/evidence/${evSupport._id}/review`,
    {
      status: HUMAN_EVIDENCE_REVIEW_STATUSES.ACCEPTED,
      reason: "Verified primary council gazette archive.",
    }
  );
  assert.equal(accRes.status, 200);
  assert.equal(
    accRes.body.data.evidence.humanReviewStatus,
    HUMAN_EVIDENCE_REVIEW_STATUSES.ACCEPTED
  );

  // Accepting evidence MUST NOT auto-verify linked claim
  const claim1AfterAccept = await ArticleClaim.findById(claim1._id);
  assert.equal(claim1AfterAccept.humanStatus, CLAIM_HUMAN_STATUSES.PENDING);

  // Rejecting evidence requires reason -> 400 when missing
  const rejectNoReason = await editorAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/evidence/${evConflict._id}/review`,
    { status: HUMAN_EVIDENCE_REVIEW_STATUSES.REJECTED }
  );
  assert.equal(rejectNoReason.status, 400);

  // Reject contradicting evidence -> preserved in DB with provenance intact!
  const rejRes = await editorAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/evidence/${evConflict._id}/review`,
    {
      status: HUMAN_EVIDENCE_REVIEW_STATUSES.REJECTED,
      reason: "Superseded preliminary contractor memo.",
      expectedVersion: 0,
    }
  );
  assert.equal(rejRes.status, 200);
  const reloadedEv = await VerificationEvidence.findById(evConflict._id);
  assert.ok(reloadedEv);
  assert.equal(reloadedEv.isGrounded, true);
  assert.equal(reloadedEv.stance, EVIDENCE_STANCES.CONTRADICTING);
  assert.equal(
    reloadedEv.humanReviewStatus,
    HUMAN_EVIDENCE_REVIEW_STATUSES.REJECTED
  );
  assert.equal(reloadedEv.humanReviewHistory.length, 1);

  // Flag for more review checks optimistic version conflict
  const staleVersionErr = await adminAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/evidence/${evConflict._id}/review`,
    {
      status: HUMAN_EVIDENCE_REVIEW_STATUSES.NEEDS_MORE_REVIEW,
      expectedVersion: 0,
    }
  );
  assert.equal(staleVersionErr.status, 409);

  const claim2Check = await ArticleClaim.findById(claim2._id);
  assert.equal(claim2Check.humanStatus, CLAIM_HUMAN_STATUSES.PENDING);
});

test("4. Security, RBAC, CSRF, cross-org isolation & Journalist restrictions", async () => {
  const { report, claim1, evSupport } = await seedReportFixture();

  // CSRF enforced on state-changing review & sign-off
  const csrfBlocked = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.VERIFIED },
    { headers: { "X-CSRF-Token": "invalid-csrf" } }
  );
  assert.equal(csrfBlocked.status, 403);

  // Own Journalist CAN view claims & review-summary of own article
  const j1Summary = await journalist1Client.request(
    "GET",
    `/api/verification/reports/${report._id}/review-summary`
  );
  assert.equal(j1Summary.status, 200);

  // Peer Journalist CANNOT view another journalist's claims/summary -> 403
  const j2Forbidden = await journalist2Client.request(
    "GET",
    `/api/verification/reports/${report._id}/claims`
  );
  assert.equal(j2Forbidden.status, 403);

  // Own Journalist CANNOT review claims, review evidence, mark ready, or sign off -> 403
  const j1ClaimReview = await journalist1Client.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
  );
  assert.equal(j1ClaimReview.status, 403);

  const j1EvReview = await journalist1Client.request(
    "PATCH",
    `/api/verification/reports/${report._id}/evidence/${evSupport._id}/review`,
    { status: HUMAN_EVIDENCE_REVIEW_STATUSES.ACCEPTED }
  );
  assert.equal(j1EvReview.status, 403);

  const j1Ready = await journalist1Client.request(
    "POST",
    `/api/verification/reports/${report._id}/ready-for-signoff`,
    {}
  );
  assert.equal(j1Ready.status, 403);

  const j1SignOff = await journalist1Client.request(
    "POST",
    `/api/verification/reports/${report._id}/sign-off`,
    { acknowledgeLimitations: true, acknowledgeUnresolvedRisks: true }
  );
  assert.equal(j1SignOff.status, 403);

  // Cross-organization Editor B CANNOT read or review Org A reports -> 404
  const crossGet = await editorBClient.request(
    "GET",
    `/api/verification/reports/${report._id}/claims`
  );
  assert.equal(crossGet.status, 404);

  const crossReview = await editorBClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
  );
  assert.equal(crossReview.status, 404);

  const crossOrgB = await VerificationReport.create({
    organization: orgB._id,
    article: articleOrgB._id,
    triggeredBy: editorB._id,
    jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED,
    articleSnapshotHash: computeArticleSnapshotHash(articleOrgB),
  });
  const orgACrossReadB = await adminAClient.request(
    "GET",
    `/api/verification/reports/${crossOrgB._id}/review-summary`
  );
  assert.equal(orgACrossReadB.status, 404);
});

test("5. Report readiness, eligibility enforcement, final sign-off & Article editorial status separation", async () => {
  const { report, claim1, claim2, evConflict } = await seedReportFixture({
    withHighConflict: true,
  });

  // Incomplete sign-off blocked while claims pending & high-conflict evidence unreviewed
  const blockedReady = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/ready-for-signoff`,
    {}
  );
  assert.equal(blockedReady.status, 400);

  const blockedSignOff = await adminAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/sign-off`,
    { acknowledgeLimitations: true, acknowledgeUnresolvedRisks: true }
  );
  assert.equal(blockedSignOff.status, 400);

  // Add editorial review note & request additional evidence -> blocks sign-off until resolved
  const noteRes = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/review-notes`,
    { note: "Reviewing bond schedule and contractor addendum." }
  );
  assert.equal(noteRes.status, 200);

  const addEvReqRes = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/additional-evidence`,
    {
      summary: "Need revised municipal engineer timeline email.",
      claimIds: [claim2._id.toString()],
    }
  );
  assert.equal(addEvReqRes.status, 200);
  const reqId = addEvReqRes.body.data.report.additionalEvidenceRequests[0]._id;

  // Complete claim & high-conflict evidence reviews
  await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
  );
  await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim2._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.DISPUTED, notes: "Contractor disputes Nov date." }
  );
  await editorAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/evidence/${evConflict._id}/review`,
    { status: HUMAN_EVIDENCE_REVIEW_STATUSES.ACCEPTED }
  );

  // Still blocked by open additional evidence request -> 400
  const stillBlockedSummary = await editorAClient.request(
    "GET",
    `/api/verification/reports/${report._id}/review-summary`
  );
  assert.equal(stillBlockedSummary.status, 200);
  assert.equal(stillBlockedSummary.body.data.signOffEligibility.eligible, false);

  // Resolve additional evidence request
  const resolveRes = await editorAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/additional-evidence/${reqId}/resolve`,
    {}
  );
  assert.equal(resolveRes.status, 200);

  // Mark ready for sign-off (not the same as signed_off!)
  const readyRes = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/ready-for-signoff`,
    {}
  );
  assert.equal(readyRes.status, 200);
  assert.equal(
    readyRes.body.data.report.reviewStatus,
    REPORT_REVIEW_STATUSES.READY_FOR_SIGNOFF
  );

  // Missing unresolved-risks acknowledgement rejected -> 400
  const missingAck = await adminAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/sign-off`,
    {
      acknowledgeLimitations: true,
      acknowledgeUnresolvedRisks: false,
      notes: "Attempt without conflict acknowledgement.",
    }
  );
  assert.equal(missingAck.status, 400);

  // Authorized Admin completes final human sign-off (also race a duplicate sign-off simultaneously!)
  const [sign1, sign2] = await Promise.all([
    adminAClient.request(
      "POST",
      `/api/verification/reports/${report._id}/sign-off`,
      {
        acknowledgeLimitations: true,
        acknowledgeUnresolvedRisks: true,
        notes: "Human editorial review completed; dispute documented in copy.",
      }
    ),
    editorAClient.request(
      "POST",
      `/api/verification/reports/${report._id}/sign-off`,
      {
        acknowledgeLimitations: true,
        acknowledgeUnresolvedRisks: true,
        notes: "Concurrent duplicate sign-off attempt.",
      }
    ),
  ]);

  const winnerSignOff = sign1.status === 200 ? sign1 : sign2;
  const loserSignOff = sign1.status === 200 ? sign2 : sign1;
  assert.equal(winnerSignOff.status, 200);
  assert.ok([400, 409].includes(loserSignOff.status));
  assert.equal(
    winnerSignOff.body.data.report.reviewStatus,
    REPORT_REVIEW_STATUSES.SIGNED_OFF
  );
  assert.ok(winnerSignOff.body.data.signOffSnapshotHash.startsWith("sha256:"));
  assert.equal(
    winnerSignOff.body.data.report.signOffHistory.length,
    1
  );

  // Original Article editorial status MUST remain DRAFT (never auto-approved or published)
  const reloadedArticle = await Article.findById(articleJ1._id);
  assert.equal(reloadedArticle.status, ARTICLE_STATUSES.DRAFT);
  assert.ok(reloadedArticle.verificationSummary.humanSignOffBy);
  assert.ok(reloadedArticle.verificationSummary.humanSignOffAt);
});

test("6. Sign-off invalidation on decision change or Article edit, AI human-decision preservation & VerificationActivity immutability", async () => {
  const { report, claim1, claim2 } = await seedReportFixture({
    withHighConflict: false,
  });

  // Review & sign off report cleanly
  await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
  );
  await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${claim2._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
  );

  const signOffRes = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/sign-off`,
    {
      acknowledgeLimitations: true,
      acknowledgeUnresolvedRisks: true,
      notes: "Initial Editor sign-off.",
    }
  );
  assert.equal(signOffRes.status, 200);
  assert.equal(
    signOffRes.body.data.report.reviewStatus,
    REPORT_REVIEW_STATUSES.SIGNED_OFF
  );

  // Updating a claim decision invalidates active sign-off while preserving signOffHistory!
  const postSignOffUpdate = await adminAClient.request(
    "PATCH",
    `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
    {
      decision: CLAIM_HUMAN_STATUSES.DISPUTED,
      reason: "New audit objection raised post-sign-off.",
      expectedVersion: 1,
    }
  );
  assert.equal(postSignOffUpdate.status, 200);
  assert.equal(
    postSignOffUpdate.body.data.report.reviewStatus,
    REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED
  );
  assert.ok(postSignOffUpdate.body.data.report.signOffHistory[0].invalidatedAt);

  const artCleared = await Article.findById(articleJ1._id);
  assert.equal(artCleared.verificationSummary.humanSignOffBy, null);
  assert.equal(artCleared.verificationSummary.humanSignOffAt, null);

  // Re-sign off, then mutate underlying Article copy -> invalidates stale sign-off automatically
  const reSign = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/sign-off`,
    {
      acknowledgeLimitations: true,
      acknowledgeUnresolvedRisks: true,
      notes: "Second sign-off after resolving objection.",
    }
  );
  assert.equal(reSign.status, 200);
  assert.equal(reSign.body.data.report.signOffHistory.length, 2);

  const origContent = articleJ1.content;
  await Article.updateOne(
    { _id: articleJ1._id },
    { $set: { content: `${origContent} Amended $99 million figure added later.` } }
  );
  try {
    const staleSummary = await editorAClient.request(
      "GET",
      `/api/verification/reports/${report._id}/review-summary`
    );
    assert.equal(staleSummary.status, 200);
    assert.equal(
      staleSummary.body.data.report.reviewStatus,
      REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED
    );
    assert.equal(
      staleSummary.body.data.signOffEligibility.articleSnapshotStale,
      true
    );
    assert.equal(staleSummary.body.data.signOffEligibility.eligible, false);
  } finally {
    await Article.updateOne({ _id: articleJ1._id }, { $set: { content: origContent } });
  }

  // AI fact-checking preserves human-reviewed claims & sets assessmentConflictWithHuman cleanly
  setAiProviderTransportForTesting(async () => ({
    provider: "openai",
    model: "mock-gpt",
    rawContent: JSON.stringify({
      assessments: [
        {
          claimId: claim1._id.toString(),
          assessmentStatus: "supported",
          conciseExplanation: "AI thinks supported despite human dispute.",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [],
          confidenceScore: 80,
        },
      ],
    }),
  }));

  await assessClaimsAgainstEvidence({
    organizationId: orgA._id,
    reportId: report._id,
    claims: [await ArticleClaim.findById(claim1._id)],
    evidenceList: [],
  });
  const preservedClaim = await ArticleClaim.findById(claim1._id);
  assert.equal(preservedClaim.humanStatus, CLAIM_HUMAN_STATUSES.DISPUTED);
  assert.equal(preservedClaim.verifiedBy.toString(), adminA._id.toString());
  assert.equal(preservedClaim.humanDecisionHistory.length, 2);

  // VerificationActivity audit history is append-only / immutable against edits & deletes
  const activitiesRes = await editorAClient.request(
    "GET",
    `/api/verification/reports/${report._id}/activities`
  );
  assert.equal(activitiesRes.status, 200);
  const actions = activitiesRes.body.data.activities.map((a) => a.action);
  assert.ok(actions.includes("claim.reviewed"));
  assert.ok(actions.includes("claim.review_updated"));
  assert.ok(actions.includes("report.signed_off"));
  assert.ok(actions.includes("report.signoff_invalidated"));

  const firstActivityId = activitiesRes.body.data.activities[0]._id;
  await assert.rejects(
    VerificationActivity.updateOne(
      { _id: firstActivityId },
      { $set: { summary: "Tampered audit log" } }
    ),
    /append-only|cannot be modified/i
  );
  await assert.rejects(
    VerificationActivity.deleteOne({ _id: firstActivityId }),
    /append-only|cannot be deleted/i
  );
});

test("7. Fix 1: Retrying a signed-off partial/unavailable report invalidates active sign-off on both report & Article while preserving history", async () => {
  await VerificationReport.deleteMany({});

  // Create unavailable report with 1 claim, review & sign off
  const report = await VerificationReport.create({
    organization: orgA._id,
    article: articleJ1._id,
    triggeredBy: editorA._id,
    triggerMode: "sync",
    jobStatus: VERIFICATION_JOB_STATUSES.UNAVAILABLE,
    aiStatus: VERIFICATION_AI_STATUSES.UNAVAILABLE,
    articleSnapshotHash: computeArticleSnapshotHash(articleJ1),
  });

  const existingClaim = await ArticleClaim.create({
    organization: orgA._id,
    report: report._id,
    article: articleJ1._id,
    claimIndex: 0,
    claimText: "Municipal council approved a $24 million transit bond.",
    claimCategory: "statistic",
    sourceSentence: "Municipal council approved a $24 million transit bond.",
  });

  const revRes = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/claims/${existingClaim._id}/review`,
    { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
  );
  assert.equal(revRes.status, 200);

  const signOffRes = await adminAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/sign-off`,
    {
      acknowledgeLimitations: true,
      acknowledgeUnresolvedRisks: true,
      notes: "Signed off while AI was unavailable.",
    }
  );
  assert.equal(signOffRes.status, 200);
  assert.equal(
    signOffRes.body.data.report.reviewStatus,
    REPORT_REVIEW_STATUSES.SIGNED_OFF
  );

  // Mock AI now returning an additional newly extracted claim when retried
  setAiProviderTransportForTesting(async ({ operationType }) => {
    if (operationType === "claim_extraction") {
      return {
        provider: "openai",
        model: "mock-gpt",
        rawContent: JSON.stringify({
          claims: [
            {
              claimText: "Municipal council approved a $24 million transit bond.",
              claimCategory: "statistic",
              sourceSentence:
                "Municipal council approved a $24 million transit bond.",
            },
            {
              claimText: "Depot construction begins November 2026.",
              claimCategory: "event",
              sourceSentence: "Depot construction begins November 2026.",
            },
          ],
        }),
      };
    }
    return {
      provider: "openai",
      model: "mock-gpt",
      rawContent: JSON.stringify({ assessments: [] }),
    };
  });

  const retryRes = await editorAClient.request(
    "POST",
    `/api/verification/reports/${report._id}/retry`,
    { triggerMode: "sync" }
  );
  assert.equal(retryRes.status, 200);
  assert.equal(retryRes.body.data.report.jobStatus, VERIFICATION_JOB_STATUSES.COMPLETED);
  assert.equal(
    retryRes.body.data.report.reviewStatus,
    REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED
  );
  assert.equal(retryRes.body.data.report.signOffHistory.length, 1);
  assert.ok(retryRes.body.data.report.signOffHistory[0].invalidatedAt);

  // Article sign-off cleared & new claims require fresh review (not covered by old sign-off)
  const reloadedArticle = await Article.findById(articleJ1._id);
  assert.equal(reloadedArticle.verificationSummary.humanSignOffBy, null);
  assert.equal(reloadedArticle.verificationSummary.humanSignOffAt, null);

  const summaryAfterRetry = await editorAClient.request(
    "GET",
    `/api/verification/reports/${report._id}/review-summary`
  );
  assert.equal(summaryAfterRetry.status, 200);
  assert.equal(summaryAfterRetry.body.data.signOffEligibility.eligible, false);
  assert.equal(
    summaryAfterRetry.body.data.signOffEligibility.stats.pendingClaimsCount,
    1
  );

  // Verify exactly 1 invalidation activity logged for this retry
  const invalidationActivities = await VerificationActivity.find({
    organization: orgA._id,
    report: report._id,
    action: "report.signoff_invalidated",
  });
  assert.equal(invalidationActivities.length, 1);

  // Also test failed retry on a signed-off partial report still leaves sign-off invalidated!
  const partialReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleJ1._id,
    triggeredBy: editorA._id,
    triggerMode: "sync",
    jobStatus: VERIFICATION_JOB_STATUSES.PARTIAL,
    aiStatus: VERIFICATION_AI_STATUSES.COMPLETED,
    articleSnapshotHash: computeArticleSnapshotHash(articleJ1),
    reviewStatus: REPORT_REVIEW_STATUSES.SIGNED_OFF,
    signOffHistory: [
      {
        signedOffBy: adminA._id,
        signedOffAt: new Date(),
        snapshotHash: "sha256:partial-prev",
        articleSnapshotHash: computeArticleSnapshotHash(articleJ1),
        acknowledgedLimitations: true,
        acknowledgedUnverifiedClaims: true,
      },
    ],
  });
  await Article.updateOne(
    { _id: articleJ1._id },
    {
      $set: {
        "verificationSummary.latestReport": partialReport._id,
        "verificationSummary.latestReportCreatedAt": partialReport.createdAt,
        "verificationSummary.reportReviewVersion": partialReport.reviewVersion,
        "verificationSummary.humanSignOffBy": adminA._id,
        "verificationSummary.humanSignOffAt": new Date(),
      },
    }
  );

  setAiProviderTransportForTesting(async () => ({ rawContent: "{ malformed json" }));
  const failedRetry = await editorAClient.request(
    "POST",
    `/api/verification/reports/${partialReport._id}/retry`,
    { triggerMode: "sync" }
  );
  assert.equal(failedRetry.status, 502);

  const failedPartialDoc = await VerificationReport.findById(partialReport._id);
  assert.equal(failedPartialDoc.jobStatus, VERIFICATION_JOB_STATUSES.FAILED);
  assert.equal(
    failedPartialDoc.reviewStatus,
    REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED
  );
  const articleAfterFailedRetry = await Article.findById(articleJ1._id);
  assert.equal(articleAfterFailedRetry.verificationSummary.humanSignOffBy, null);
});

test("8. Fix 2: Concurrent different-claim reviews keep report & Article claimCounts consistent without stale overwrites", async () => {
  await VerificationReport.deleteMany({});
  const prevRateLimitMax = env.verification.rateLimitMax;
  env.verification.rateLimitMax = 200;

  try {
    const report = await VerificationReport.create({
      organization: orgA._id,
      article: articleJ1._id,
      triggeredBy: editorA._id,
      triggerMode: "sync",
      jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED,
      aiStatus: VERIFICATION_AI_STATUSES.COMPLETED,
      articleSnapshotHash: computeArticleSnapshotHash(articleJ1),
    });

    await Article.updateOne(
      { _id: articleJ1._id },
      { $set: { "verificationSummary.latestReport": report._id } }
    );

    const claims = await ArticleClaim.create(
      Array.from({ length: 6 }, (_, i) => ({
        organization: orgA._id,
        report: report._id,
        article: articleJ1._id,
        claimIndex: i,
        claimText: `Concurrent factual claim assertion #${i + 1} from council record.`,
        claimCategory: "statistic",
        sourceSentence: `Source sentence #${i + 1}.`,
      }))
    );

    // Burst 1: 6 parallel POST reviews across 6 distinct claims
    const burst1 = await Promise.all(
      claims.map((claim, idx) =>
        (idx % 2 === 0 ? editorAClient : adminAClient).request(
          "POST",
          `/api/verification/reports/${report._id}/claims/${claim._id}/review`,
          {
            decision: CLAIM_HUMAN_STATUSES.VERIFIED,
            notes: `Concurrent initial review #${idx + 1}`,
            expectedVersion: 0,
          }
        )
      )
    );
    for (const res of burst1) {
      assert.equal(res.status, 200);
    }

    const afterBurst1Report = await VerificationReport.findById(report._id);
    const afterBurst1Article = await Article.findById(articleJ1._id);
    assert.equal(afterBurst1Report.claimCounts.total, 6);
    assert.equal(afterBurst1Report.claimCounts.verified, 6);
    assert.equal(afterBurst1Report.claimCounts.contradicted, 0);
    assert.equal(afterBurst1Article.verificationSummary.claimCounts.verified, 6);

    // Burst 2: 6 parallel PATCH updates setting mixed verified / disputed / false outcomes
    const targetDecisions = [
      CLAIM_HUMAN_STATUSES.VERIFIED,
      CLAIM_HUMAN_STATUSES.DISPUTED,
      CLAIM_HUMAN_STATUSES.FALSE,
      CLAIM_HUMAN_STATUSES.VERIFIED,
      CLAIM_HUMAN_STATUSES.UNABLE_TO_VERIFY,
      CLAIM_HUMAN_STATUSES.DISPUTED,
    ];
    const burst2 = await Promise.all(
      claims.map((claim, idx) =>
        (idx % 2 === 0 ? adminAClient : editorAClient).request(
          "PATCH",
          `/api/verification/reports/${report._id}/claims/${claim._id}/review`,
          {
            decision: targetDecisions[idx],
            reason: `Parallel follow-up verification #${idx + 1}`,
            expectedVersion: 1,
          }
        )
      )
    );
    for (const res of burst2) {
      assert.equal(res.status, 200);
    }

    const afterBurst2Report = await VerificationReport.findById(report._id);
    const afterBurst2Article = await Article.findById(articleJ1._id);
    assert.equal(afterBurst2Report.claimCounts.verified, 2);
    assert.equal(afterBurst2Report.claimCounts.contradicted, 3); // 2 disputed + 1 false
    assert.equal(afterBurst2Article.verificationSummary.claimCounts.verified, 2);
    assert.equal(
      afterBurst2Article.verificationSummary.claimCounts.contradicted,
      3
    );
    assert.equal(
      afterBurst2Report.overallStatus,
      afterBurst2Article.verificationSummary.overallStatus
    );
  } finally {
    env.verification.rateLimitMax = prevRateLimitMax;
  }
});

test("9. Fix 3: VerificationActivity pre-save hook & immutable fields reject doc.save() mutations while allowing inserts", async () => {
  const created = await VerificationActivity.create({
    organization: orgA._id,
    article: articleJ1._id,
    actor: editorA._id,
    action: "claim.reviewed",
    summary: "Original immutable audit summary.",
    details: { initial: true },
  });
  assert.ok(created._id);

  const fetched = await VerificationActivity.findById(created._id);
  fetched.summary = "Attempted tampered summary";
  fetched.action = "report.signed_off";
  fetched.actor = adminA._id;

  await assert.rejects(
    fetched.save(),
    /append-only|cannot be modified/i
  );

  // Confirm DB fields remain completely unchanged & query mutation hooks remain intact
  const persisted = await VerificationActivity.findById(created._id);
  assert.equal(persisted.summary, "Original immutable audit summary.");
  assert.equal(persisted.action, "claim.reviewed");
  assert.equal(persisted.actor.toString(), editorA._id.toString());

  await assert.rejects(
    VerificationActivity.findOneAndUpdate(
      { _id: created._id },
      { $set: { summary: "Bypass via findOneAndUpdate" } }
    ),
    /append-only|cannot be modified/i
  );
});

test("10. Multi-process consistency: monotonic Article reportReviewVersion fence blocks out-of-order and delayed workers", async () => {
  await VerificationReport.deleteMany({});
  const prevRateLimitMax = env.verification.rateLimitMax;
  env.verification.rateLimitMax = 200;

  try {
    const { report, claim1, claim2 } = await seedReportFixture({
      withHighConflict: false,
    });
    await Article.updateOne(
      { _id: articleJ1._id },
      {
        $set: {
          "verificationSummary.latestReport": report._id,
          "verificationSummary.latestReportCreatedAt": report.createdAt,
          "verificationSummary.reportReviewVersion": 0,
          "verificationSummary.humanSignOffBy": null,
          "verificationSummary.humanSignOffAt": null,
        },
      }
    );

    // Review both claims via HTTP so report transitions through versions cleanly
    const r1 = await editorAClient.request(
      "POST",
      `/api/verification/reports/${report._id}/claims/${claim1._id}/review`,
      { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
    );
    assert.equal(r1.status, 200);

    const r2 = await editorAClient.request(
      "POST",
      `/api/verification/reports/${report._id}/claims/${claim2._id}/review`,
      { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
    );
    assert.equal(r2.status, 200);

    const currentReport = await VerificationReport.findById(report._id);
    const currentArticle = await Article.findById(articleJ1._id);
    assert.ok(currentReport.reviewVersion >= 2);
    assert.equal(
      currentArticle.verificationSummary.reportReviewVersion,
      currentReport.reviewVersion
    );

    // Worker B (newer reviewVersion = current + 3) commits to Article first
    const workerBVersion = currentReport.reviewVersion + 3;
    const workerBRes = await applyArticleSummaryUpdateFromReport({
      organizationId: orgA._id,
      articleId: articleJ1._id,
      report: {
        _id: report._id,
        reviewVersion: workerBVersion,
        overallStatus: "partially_verified",
        claimCounts: { total: 2, verified: 2, contradicted: 0, unverified: 0 },
      },
    });
    assert.equal(workerBRes.matchedCount, 1);

    // Delayed Worker A arrives late carrying an older version AND a duplicate replay version
    const delayedStaleRes = await applyArticleSummaryUpdateFromReport({
      organizationId: orgA._id,
      articleId: articleJ1._id,
      report: {
        _id: report._id,
        reviewVersion: workerBVersion - 1,
        overallStatus: "flagged_contradictions",
        claimCounts: { total: 2, verified: 0, contradicted: 2, unverified: 0 },
      },
    });
    assert.equal(delayedStaleRes.matchedCount, 0);
    assert.equal(delayedStaleRes.modifiedCount, 0);

    const replaySameVersionRes = await applyArticleSummaryUpdateFromReport({
      organizationId: orgA._id,
      articleId: articleJ1._id,
      report: {
        _id: report._id,
        reviewVersion: workerBVersion,
        overallStatus: "unverified",
        claimCounts: { total: 2, verified: 0, contradicted: 0, unverified: 2 },
      },
    });
    assert.equal(replaySameVersionRes.matchedCount, 0);

    const afterOutOfOrder = await Article.findById(articleJ1._id);
    assert.equal(
      afterOutOfOrder.verificationSummary.reportReviewVersion,
      workerBVersion
    );
    assert.equal(
      afterOutOfOrder.verificationSummary.overallStatus,
      "partially_verified"
    );
    assert.equal(afterOutOfOrder.verificationSummary.claimCounts.verified, 2);
    assert.equal(afterOutOfOrder.verificationSummary.claimCounts.contradicted, 0);

    // Reset VerificationReport.reviewVersion to match Article so sign-off proceeds cleanly
    await VerificationReport.updateOne(
      { _id: report._id },
      { $set: { reviewVersion: workerBVersion } }
    );

    // Sign off report -> advances reportReviewVersion and persists sign-off metadata
    const signRes = await adminAClient.request(
      "POST",
      `/api/verification/reports/${report._id}/sign-off`,
      {
        acknowledgeLimitations: true,
        acknowledgeUnresolvedRisks: true,
        notes: "Monotonic sign-off test",
      }
    );
    assert.equal(signRes.status, 200);
    const signedVersion = signRes.body.data.report.reviewVersion;
    assert.equal(signedVersion, workerBVersion + 1);

    const signedArticle = await Article.findById(articleJ1._id);
    assert.equal(
      String(signedArticle.verificationSummary.humanSignOffBy),
      String(adminA._id)
    );
    assert.equal(
      signedArticle.verificationSummary.reportReviewVersion,
      signedVersion
    );

    // Delayed pre-signoff worker write cannot downgrade reportReviewVersion or overwrite summary
    const preSignOffDelayed = await applyArticleSummaryUpdateFromReport({
      organizationId: orgA._id,
      articleId: articleJ1._id,
      report: {
        _id: report._id,
        reviewVersion: workerBVersion,
        overallStatus: "unverified",
        claimCounts: { total: 2, verified: 0, contradicted: 0, unverified: 2 },
      },
    });
    assert.equal(preSignOffDelayed.matchedCount, 0);

    const stillSignedArticle = await Article.findById(articleJ1._id);
    assert.equal(
      String(stillSignedArticle.verificationSummary.humanSignOffBy),
      String(adminA._id)
    );
    assert.equal(
      stillSignedArticle.verificationSummary.reportReviewVersion,
      signedVersion
    );

    // Valid post-signoff claim edit invalidates sign-off and advances reportReviewVersion beyond signedVersion
    const editRes = await editorAClient.request(
      "PATCH",
      `/api/verification/reports/${report._id}/claims/${claim2._id}/review`,
      {
        decision: CLAIM_HUMAN_STATUSES.DISPUTED,
        reason: "Post-signoff correction invalidates active sign-off",
        expectedVersion: 1,
      }
    );
    assert.equal(editRes.status, 200);

    const invalidatedArticle = await Article.findById(articleJ1._id);
    assert.equal(invalidatedArticle.verificationSummary.humanSignOffBy, null);
    assert.equal(invalidatedArticle.verificationSummary.humanSignOffAt, null);
    assert.ok(
      invalidatedArticle.verificationSummary.reportReviewVersion > signedVersion
    );
  } finally {
    env.verification.rateLimitMax = prevRateLimitMax;
  }
});

test("11. Multi-process cross-report promotion total order & legacy document compatibility", async () => {
  await VerificationReport.deleteMany({});
  const prevRateLimitMax = env.verification.rateLimitMax;
  env.verification.rateLimitMax = 200;

  try {
    // Create older report1 (t - 60s) with high reviewVersion = 8
    const olderCreatedAt = new Date(Date.now() - 60_000);
    const newerCreatedAt = new Date();

    const report1 = await VerificationReport.create({
      organization: orgA._id,
      article: articleJ1._id,
      triggeredBy: editorA._id,
      triggerMode: "sync",
      jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED,
      aiStatus: VERIFICATION_AI_STATUSES.COMPLETED,
      overallStatus: "partially_verified",
      reviewVersion: 8,
      claimCounts: { total: 1, verified: 1, contradicted: 0, unverified: 0 },
      articleSnapshotHash: computeArticleSnapshotHash(articleJ1),
      createdAt: olderCreatedAt,
      updatedAt: olderCreatedAt,
    });

    // Simulate legacy Article missing reportReviewVersion and latestReportCreatedAt fields
    await Article.updateOne(
      { _id: articleJ1._id },
      {
        $set: {
          "verificationSummary.latestReport": report1._id,
          "verificationSummary.overallStatus": "unverified",
          "verificationSummary.claimCounts": {
            total: 1,
            verified: 0,
            contradicted: 0,
            unverified: 1,
          },
          "verificationSummary.humanSignOffBy": null,
          "verificationSummary.humanSignOffAt": null,
        },
        $unset: {
          "verificationSummary.latestReportCreatedAt": "",
          "verificationSummary.reportReviewVersion": "",
        },
      }
    );

    // Backward-compatible update succeeds when Article lacks version/timestamp metadata
    const legacyRes = await applyArticleSummaryUpdateFromReport({
      organizationId: orgA._id,
      articleId: articleJ1._id,
      report: {
        _id: report1._id,
        reviewVersion: 8,
        overallStatus: "verified_by_human",
        claimCounts: { total: 1, verified: 1, contradicted: 0, unverified: 0 },
      },
    });
    assert.equal(legacyRes.matchedCount, 1);

    const afterLegacy = await Article.findById(articleJ1._id);
    assert.equal(afterLegacy.verificationSummary.reportReviewVersion, 8);

    // Create newer report2 (t = now) starting at lower reviewVersion = 0
    const report2 = await VerificationReport.create({
      organization: orgA._id,
      article: articleJ1._id,
      triggeredBy: editorA._id,
      triggerMode: "sync",
      jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED,
      aiStatus: VERIFICATION_AI_STATUSES.COMPLETED,
      articleSnapshotHash: computeArticleSnapshotHash(articleJ1),
      createdAt: newerCreatedAt,
      updatedAt: newerCreatedAt,
    });

    const claimR2 = await ArticleClaim.create({
      organization: orgA._id,
      report: report2._id,
      article: articleJ1._id,
      claimIndex: 0,
      claimText: "Municipal council approved a $24 million transit bond.",
      claimCategory: "statistic",
      sourceSentence: "Municipal council approved a $24 million transit bond.",
    });

    // Review & sign off report2 (its reviewVersion will be ~2, still < report1's 8!)
    const revR2 = await editorAClient.request(
      "POST",
      `/api/verification/reports/${report2._id}/claims/${claimR2._id}/review`,
      { decision: CLAIM_HUMAN_STATUSES.VERIFIED }
    );
    assert.equal(revR2.status, 200);

    const signR2 = await adminAClient.request(
      "POST",
      `/api/verification/reports/${report2._id}/sign-off`,
      { acknowledgeLimitations: true, notes: "Newer report supersedes older report" }
    );
    assert.equal(signR2.status, 200);

    const promotedArticle = await Article.findById(articleJ1._id);
    assert.equal(
      String(promotedArticle.verificationSummary.latestReport),
      String(report2._id)
    );
    assert.equal(
      promotedArticle.verificationSummary.latestReportCreatedAt.getTime(),
      report2.createdAt.getTime()
    );
    assert.equal(
      promotedArticle.verificationSummary.reportReviewVersion,
      signR2.body.data.report.reviewVersion
    );

    // Delayed worker on OLDER report1 (even claiming reviewVersion = 99) cannot overwrite or hijack latestReport
    const staleOlderReportWrite = await applyArticleSummaryUpdateFromReport({
      organizationId: orgA._id,
      articleId: articleJ1._id,
      report: {
        _id: report1._id,
        reviewVersion: 99,
        overallStatus: "flagged_contradictions",
        claimCounts: { total: 1, verified: 0, contradicted: 1, unverified: 0 },
      },
    });
    assert.equal(staleOlderReportWrite.matchedCount, 0);

    const finalArticle = await Article.findById(articleJ1._id);
    assert.equal(
      String(finalArticle.verificationSummary.latestReport),
      String(report2._id)
    );
    assert.equal(
      String(finalArticle.verificationSummary.humanSignOffBy),
      String(adminA._id)
    );
  } finally {
    env.verification.rateLimitMax = prevRateLimitMax;
  }
});
