import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import env from "../src/config/env.js";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import ArticleClaim, {
  CLAIM_AI_STATUSES,
  CLAIM_HUMAN_STATUSES,
} from "../src/models/ArticleClaim.js";
import VerificationEvidence, {
  EVIDENCE_STANCES,
  EVIDENCE_TYPES,
} from "../src/models/VerificationEvidence.js";
import VerificationReport, {
  VERIFICATION_JOB_STATUSES,
} from "../src/models/VerificationReport.js";
import VerificationActivity from "../src/models/VerificationActivity.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import { setAiProviderTransportForTesting } from "../src/services/ai/aiProvider.js";
import { setUrlFetcherMocksForTesting } from "../src/services/ai/urlFetcher.js";
import {
  extractFactualClaimsForArticle,
  isClaimTraceableToArticle,
} from "../src/services/verification/claimExtractionService.js";
import {
  assessClaimsAgainstEvidence,
  validateGroundedAssessment,
} from "../src/services/verification/factCheckEngineService.js";
import { detectVerificationConflictsAndRumours } from "../src/services/verification/conflictAndRumourService.js";
import { computeArticleSnapshotHash } from "../src/services/verification/deterministicSupportService.js";
import {
  acquireVerificationJobLease,
  executeVerificationJob,
  extendVerificationJobLease,
  releaseVerificationJobLease,
  runDueVerificationJobsOnce,
} from "../src/services/verification/verificationJobRunnerService.js";
import {
  processVerificationReportCore,
  requestArticleVerification,
  retryVerificationReport,
} from "../src/services/verification/verificationWorkflowService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase10_stage3_test";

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
let articleDraftJ1;
let articleDraftJ2;
let articleApprovedJ1;
let articleOrgB;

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

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await VerificationReport.syncIndexes();
  await clearCollections();

  [adminA, editorA, journalist1, journalist2, editorB] = await User.create([
    {
      fullName: "Stage3 Admin Alpha",
      email: "stage3-admin-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    },
    {
      fullName: "Stage3 Editor Alpha",
      email: "stage3-editor-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
    {
      fullName: "Stage3 Journalist One",
      email: "stage3-j1@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
    {
      fullName: "Stage3 Journalist Two",
      email: "stage3-j2@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
    {
      fullName: "Stage3 Editor Beta",
      email: "stage3-editor-b@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
  ]);

  orgA = await Organization.create({
    name: "Stage3 Express Alpha",
    slug: "stage3-express-alpha",
    owner: adminA._id,
  });
  orgB = await Organization.create({
    name: "Stage3 Chronicle Beta",
    slug: "stage3-chronicle-beta",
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

  [articleDraftJ1, articleDraftJ2, articleApprovedJ1, articleOrgB] =
    await Article.create([
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "Metro Rail Authority Approves $42 Million Northern Signal Upgrade",
        summary:
          "Transit officials signed a $42 million contract in March 2026 to modernize signaling across 18 stations.",
        content:
          "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations. The agency expects faster commuter headways once deployment finishes. Critics argued the project is overly ambitious and exciting for taxpayers.",
        status: ARTICLE_STATUSES.DRAFT,
        sourceInfo: {
          url: "https://metro-authority.pressora-test.org/releases/signal-upgrade",
          attribution: "Metro Rail Authority Press Release",
        },
      },
      {
        organization: orgA._id,
        author: journalist2._id,
        title: "Regional Port Dredging Tender Opens For Contractor Bids",
        summary: "Harbor dredging tender documentation released.",
        content: "Regional Port Authority invited bids for channel dredging.",
        status: ARTICLE_STATUSES.DRAFT,
      },
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "Approved Civic Budget Story Locked For Print",
        summary: "Approved budget report.",
        content: "Council ratified fiscal budget by 14-3 vote.",
        status: ARTICLE_STATUSES.APPROVED,
      },
      {
        organization: orgB._id,
        author: editorB._id,
        title: "Beta Energy Wind Grid Expansion Announced",
        summary: "Beta org story.",
        content: "Clean energy expansion across Beta region.",
        status: ARTICLE_STATUSES.DRAFT,
      },
    ]);

  const app = createApp();
  server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.afterEach(() => {
  setAiProviderTransportForTesting(null);
  setUrlFetcherMocksForTesting({ fetchFn: null, dnsLookupFn: null });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await clearCollections();
  await mongoose.disconnect();
});

test("1. Claim Extraction extracts traceable factual assertions, excludes opinions, deduplicates, caps maxClaims & handles unavailable AI", async () => {
  // 1a. Mocked AI returning valid claims + opinion + duplicate + untraceable hallucination
  setAiProviderTransportForTesting(async () => ({
    provider: "openai",
    model: "mock-gpt",
    rawContent: JSON.stringify({
      claims: [
        {
          claimText:
            "Metro Rail Authority approved a $42 million contract on March 14, 2026 across 18 stations.",
          claimCategory: "statistic",
          sourceSentence:
            "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
          importance: "high",
          isOpinion: false,
        },
        {
          claimText: "The project is overly ambitious and exciting for taxpayers.",
          claimCategory: "other",
          sourceSentence:
            "Critics argued the project is overly ambitious and exciting for taxpayers.",
          importance: "low",
          isOpinion: true,
        },
        {
          claimText:
            "Metro Rail Authority approved a $42 million contract on March 14, 2026 across 18 stations.",
          claimCategory: "policy",
          sourceSentence:
            "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
          importance: "medium",
          isOpinion: false,
        },
        {
          claimText: "Secret astronaut summit occurred on Mars in 1998.",
          claimCategory: "event",
          sourceSentence: "Fabricated sentence not in the original article.",
          importance: "high",
          isOpinion: false,
        },
      ],
      excludedNonFactualCount: 1,
    }),
  }));

  const extracted = await extractFactualClaimsForArticle({
    article: articleDraftJ1,
    maxClaims: 2,
  });

  assert.equal(extracted.status, "completed");
  assert.equal(extracted.aiAvailable, true);
  assert.equal(extracted.claims.length, 1);
  assert.equal(extracted.claims[0].claimCategory, "statistic");
  assert.equal(extracted.claims[0].importance, "high");
  assert.equal(extracted.excludedCount, 2); // 1 reported + 1 flagged isOpinion
  assert.equal(extracted.deduplicatedCount, 1);
  assert.equal(extracted.untraceableRejectedCount, 1);

  // 1b. Enforce maxClaims limit
  setAiProviderTransportForTesting(async () => ({
    provider: "openai",
    model: "mock-gpt",
    rawContent: JSON.stringify({
      claims: [
        {
          claimText: "Contract worth $42 million was approved.",
          claimCategory: "statistic",
          sourceSentence:
            "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
          importance: "high",
        },
        {
          claimText: "Signaling covers 18 northern corridor stations.",
          claimCategory: "event",
          sourceSentence:
            "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
          importance: "medium",
        },
        {
          claimText: "Contract was signed in March 2026.",
          claimCategory: "policy",
          sourceSentence:
            "Transit officials signed a $42 million contract in March 2026 to modernize signaling across 18 stations.",
          importance: "low",
        },
      ],
    }),
  }));
  const capped = await extractFactualClaimsForArticle({
    article: articleDraftJ1,
    maxClaims: 2,
  });
  assert.equal(capped.claims.length, 2);

  // 1c. Malformed AI output rejected with 502
  setAiProviderTransportForTesting(async () => ({
    rawContent: "{ invalid json",
  }));
  await assert.rejects(
    extractFactualClaimsForArticle({ article: articleDraftJ1 }),
    (err) => err.statusCode === 502
  );

  // 1d. AI unavailable returns honest status without fabricating claims
  setAiProviderTransportForTesting(null);
  const prevProv = process.env.AI_PROVIDER;
  const prevKey = process.env.AI_API_KEY;
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
  try {
    const unavailable = await extractFactualClaimsForArticle({
      article: articleDraftJ1,
    });
    assert.equal(unavailable.status, "unavailable");
    assert.equal(unavailable.aiAvailable, false);
    assert.equal(unavailable.claims.length, 0);
  } finally {
    if (prevProv !== undefined) process.env.AI_PROVIDER = prevProv;
    if (prevKey !== undefined) process.env.AI_API_KEY = prevKey;
  }
});

test("2. Fact-Checking Engine grounds strictly in retrieved evidence, rejects fabricated refs & preserves human decisions", async () => {
  const report = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });

  const [evSupport, evContradict] = await VerificationEvidence.create([
    {
      organization: orgA._id,
      report: report._id,
      article: articleDraftJ1._id,
      evidenceType: EVIDENCE_TYPES.SOURCE_URL,
      stance: EVIDENCE_STANCES.SUPPORTING,
      title: "Metro Gazette Budget Record",
      url: "https://metro-authority.pressora-test.org/releases/signal-upgrade",
      domain: "metro-authority.pressora-test.org",
      excerpt: "$42 million signaling upgrade approved across 18 stations in March 2026.",
      credibilitySnapshot: { tier: "pending", score: 50 },
      addedBy: editorA._id,
    },
    {
      organization: orgA._id,
      report: report._id,
      article: articleDraftJ1._id,
      evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
      stance: EVIDENCE_STANCES.CONTRADICTING,
      title: "Audit Addendum Note",
      excerpt: "Draft audit lists 12 stations instead of 18.",
      credibilitySnapshot: { tier: "trusted", score: 85 },
      addedBy: editorA._id,
    },
  ]);

  const humanReviewDate = new Date("2026-12-01T10:00:00Z");
  const [claimSupported, claimContradicted, claimHumanLocked, claimUnverified] =
    await ArticleClaim.create([
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 0,
        claimText: "Contract is valued at $42 million.",
        claimCategory: "statistic",
      },
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 1,
        claimText: "Upgrade covers 18 stations.",
        claimCategory: "statistic",
      },
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 2,
        claimText: "Human-locked station count verified by Chief Editor.",
        claimCategory: "policy",
        humanStatus: CLAIM_HUMAN_STATUSES.VERIFIED,
        humanNotes: "Confirmed by physical board minutes.",
        verifiedBy: editorA._id,
        verifiedAt: humanReviewDate,
      },
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 3,
        claimText: "Claim citing hallucinated external reference.",
        claimCategory: "other",
      },
    ]);

  // Unit check: fabricated URL + invalid evidenceId downgraded safely to unverified
  const groundedCheck = validateGroundedAssessment(
    {
      claimId: claimUnverified._id.toString(),
      assessmentStatus: "supported",
      conciseExplanation: "Verified at https://hallucinated-site.fake/proof.",
      supportingEvidenceReferences: ["000000000000000000000999"],
      contradictingEvidenceReferences: [],
      confidenceScore: 95,
    },
    {
      validClaimIds: new Set([claimUnverified._id.toString()]),
      validEvidenceIds: new Set([evSupport._id.toString()]),
      validEvidenceUrls: new Set([evSupport.url]),
    }
  );
  assert.equal(groundedCheck.assessmentStatus, CLAIM_AI_STATUSES.UNVERIFIED);
  assert.equal(groundedCheck.confidenceScore, null);
  assert.equal(groundedCheck.supportingEvidenceReferences.length, 0);
  assert.equal(groundedCheck.rejectedInvalidRefs.length, 1);
  assert.equal(groundedCheck.fabricatedUrlsDetected.length, 1);
  assert.doesNotMatch(groundedCheck.conciseExplanation, /hallucinated-site\.fake/);

  // Full factCheckEngineService run with mocked AI
  setAiProviderTransportForTesting(async () => ({
    provider: "anthropic",
    model: "mock-claude",
    rawContent: JSON.stringify({
      assessments: [
        {
          claimId: claimSupported._id.toString(),
          assessmentStatus: "supported",
          conciseExplanation: "Backed by Metro Gazette Budget Record.",
          supportingEvidenceReferences: [evSupport._id.toString()],
          contradictingEvidenceReferences: [],
          missingInformation: [],
          limitations: "Single primary press release.",
          confidenceScore: 82,
        },
        {
          claimId: claimContradicted._id.toString(),
          assessmentStatus: "contradicted",
          conciseExplanation: "Audit Addendum Note specifies 12 stations rather than 18.",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [evContradict._id.toString()],
          missingInformation: ["Final procurement annex"],
          limitations: "Conflicting station figures.",
          confidenceScore: 76,
        },
        {
          claimId: claimHumanLocked._id.toString(),
          assessmentStatus: "contradicted",
          conciseExplanation: "Draft audit conflicts with station count.",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [evContradict._id.toString()],
          missingInformation: [],
          limitations: "",
          confidenceScore: 70,
        },
        {
          claimId: claimUnverified._id.toString(),
          assessmentStatus: "supported",
          conciseExplanation: "Invented source https://fake-url.invalid/123",
          supportingEvidenceReferences: ["invalid-nonexistent-id"],
          contradictingEvidenceReferences: [],
          missingInformation: ["Primary corroboration needed"],
          limitations: "",
          confidenceScore: 99,
        },
      ],
    }),
  }));

  const engineResult = await assessClaimsAgainstEvidence({
    organizationId: orgA._id,
    reportId: report._id,
    claims: [
      claimSupported,
      claimContradicted,
      claimHumanLocked,
      claimUnverified,
    ],
    evidenceList: [evSupport, evContradict],
  });

  assert.equal(engineResult.status, "completed");
  assert.equal(engineResult.rejectedReferenceCount, 1);
  assert.equal(engineResult.fabricatedUrlCount, 1);
  assert.equal(engineResult.preservedHumanDecisions.length, 1);
  assert.equal(engineResult.preservedHumanDecisions[0].disagreement, true);

  const [reSup, reCon, reHum, reUnv] = await Promise.all([
    ArticleClaim.findById(claimSupported._id),
    ArticleClaim.findById(claimContradicted._id),
    ArticleClaim.findById(claimHumanLocked._id),
    ArticleClaim.findById(claimUnverified._id),
  ]);

  assert.equal(reSup.aiStatus, CLAIM_AI_STATUSES.SUPPORTED);
  assert.equal(reCon.aiStatus, CLAIM_AI_STATUSES.CONTRADICTED);
  // Human verification fields MUST remain completely preserved
  assert.equal(reHum.humanStatus, CLAIM_HUMAN_STATUSES.VERIFIED);
  assert.equal(reHum.humanNotes, "Confirmed by physical board minutes.");
  assert.equal(reHum.verifiedBy.toString(), editorA._id.toString());
  assert.equal(reHum.verifiedAt.toISOString(), humanReviewDate.toISOString());
  assert.equal(reHum.assessmentConflictWithHuman, true);
  // Fabricated ref claim safely downgraded
  assert.equal(reUnv.aiStatus, CLAIM_AI_STATUSES.UNVERIFIED);
  assert.equal(reUnv.aiConfidence, null);
});

test("3. Conflict & Rumour Detection detects conflicting amounts/years cleanly without accusatory claims", async () => {
  const dummyIdA = new mongoose.Types.ObjectId();
  const dummyIdB = new mongoose.Types.ObjectId();
  const claimId = new mongoose.Types.ObjectId();

  const analysis = detectVerificationConflictsAndRumours({
    article: {
      title: "Unconfirmed reports claim metro rail contract expanded",
      summary: "Contract details disputed",
      content: "Unconfirmed reports and rumours claim costs shifted rapidly.",
      sourceInfo: { url: "", attribution: "" },
    },
    claims: [
      {
        _id: claimId,
        aiStatus: CLAIM_AI_STATUSES.CONTRADICTED,
        evidenceRefs: [dummyIdA, dummyIdB],
        supportingEvidenceRefs: [dummyIdA],
        contradictingEvidenceRefs: [dummyIdB],
      },
    ],
    evidenceList: [
      {
        _id: dummyIdA,
        claim: claimId,
        evidenceType: EVIDENCE_TYPES.INTERNAL_COLLECTED_NEWS,
        stance: EVIDENCE_STANCES.SUPPORTING,
        title: "Metro Rail Authority Signal Contract Figures",
        excerpt:
          "Metro Rail Authority approved $42 million contract in 2026 for corridor signaling.",
        credibilitySnapshot: { tier: "pending", score: 50 },
      },
      {
        _id: dummyIdB,
        claim: claimId,
        evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
        stance: EVIDENCE_STANCES.CONTRADICTING,
        title: "Metro Rail Authority Signal Contract Revision",
        excerpt:
          "Metro Rail Authority ledger listed $68 million contract in 2024 for corridor signaling.",
        credibilitySnapshot: { tier: "trusted", score: 85 },
      },
    ],
  });

  assert.ok(analysis.conflictAlerts.length >= 2);
  assert.ok(
    analysis.conflictAlerts.some((a) => /differing years/i.test(a.description))
  );
  assert.ok(
    analysis.conflictAlerts.some((a) => /differing figures/i.test(a.description))
  );
  assert.ok(analysis.rumourSignals.some((s) => /attribution/i.test(s)));
  assert.ok(analysis.rumourRiskScore > 0);
  assert.equal(["high", "critical"].includes(analysis.riskLevel), true);
  // Confirm non-accusatory advisory wording
  assert.doesNotMatch(
    JSON.stringify(analysis),
    /\b(liar|fraud|deliberately spreading|criminal)\b/i
  );
  assert.match(analysis.advisoryNotice, /advisory/i);
});

test("4. Job Runner atomic lease, concurrent worker safety, stale recovery, timeout, retry caps & no stuck jobs", async () => {
  const jobReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    triggerMode: "async",
    jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
    maxRetries: 2,
  });

  // 4a. Concurrent workers trying to acquire the same queued job -> exactly 1 succeeds
  const [acq1, acq2] = await Promise.all([
    acquireVerificationJobLease({
      reportId: jobReport._id,
      organizationId: orgA._id,
      workerId: "worker-alpha",
      leaseMs: 30000,
    }),
    acquireVerificationJobLease({
      reportId: jobReport._id,
      organizationId: orgA._id,
      workerId: "worker-beta",
      leaseMs: 30000,
    }),
  ]);
  const winners = [acq1, acq2].filter(Boolean);
  assert.equal(winners.length, 1);
  const firstOwner = winners[0].lockOwner;

  // 4b. Simulate stale crashed worker (expired lockUntil) -> new worker recovers & stale owner cannot overwrite
  await VerificationReport.updateOne(
    { _id: jobReport._id },
    { $set: { lockUntil: new Date(Date.now() - 5000) } }
  );

  const recovered = await acquireVerificationJobLease({
    reportId: jobReport._id,
    organizationId: orgA._id,
    workerId: "worker-recovery",
    leaseMs: 30000,
  });
  assert.ok(recovered);
  assert.equal(recovered.lockOwner, "worker-recovery");

  // Old stale owner attempting release must NOT release recovery worker's lease
  const staleReleaseAttempt = await releaseVerificationJobLease({
    reportId: jobReport._id,
    workerId: firstOwner === "worker-recovery" ? "worker-other" : firstOwner,
    updateFields: { jobStatus: VERIFICATION_JOB_STATUSES.FAILED },
  });
  assert.equal(staleReleaseAttempt, null);
  const stillHeld = await VerificationReport.findById(jobReport._id);
  assert.equal(stillHeld.lockOwner, "worker-recovery");

  // 4c. Release cleanly before timeout & bounded retry test
  await releaseVerificationJobLease({
    reportId: jobReport._id,
    workerId: "worker-recovery",
    updateFields: { jobStatus: VERIFICATION_JOB_STATUSES.QUEUED },
  });

  // 4d. Timeout handling releases lease & re-queues cleanly once within maxRetries
  const timedOutRun = await executeVerificationJob({
    reportId: jobReport._id,
    organizationId: orgA._id,
    workerId: "worker-slow",
    jobTimeoutMs: 60,
    autoRequeueOnFailure: true,
    handlerFn: () => new Promise(() => {}), // intentionally never resolves
  });
  assert.equal(timedOutRun.failed, true);
  assert.equal(timedOutRun.report.jobStatus, VERIFICATION_JOB_STATUSES.QUEUED);
  assert.equal(timedOutRun.report.retryCount, 1);
  assert.equal(timedOutRun.report.lockOwner, "");
  assert.equal(timedOutRun.report.lockUntil, null);

  // Exceed retry limit -> transitions permanently to FAILED without infinite retries
  await VerificationReport.updateOne(
    { _id: jobReport._id },
    { $set: { retryCount: 2 } }
  );
  const exhaustedRun = await executeVerificationJob({
    reportId: jobReport._id,
    organizationId: orgA._id,
    workerId: "worker-final",
    autoRequeueOnFailure: true,
    handlerFn: async () => {
      throw new Error("Simulated provider failure");
    },
  });
  assert.equal(exhaustedRun.failed, true);
  assert.equal(exhaustedRun.report.jobStatus, VERIFICATION_JOB_STATUSES.FAILED);
  assert.equal(exhaustedRun.report.lockOwner, "");
  assert.equal(exhaustedRun.report.lockUntil, null);

  // 4e. runDueVerificationJobsOnce processes queued job idempotently
  await VerificationReport.deleteMany({
    _id: { $ne: jobReport._id },
    jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
  });
  const freshQueued = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    triggerMode: "async",
    jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(
        "<html><head><title>Signal Upgrade</title></head><body><p>$42 million across 18 stations.</p></body></html>",
        { status: 200, headers: { "content-type": "text/html" } }
      ),
  });
  setAiProviderTransportForTesting(async ({ operationType }) => {
    if (operationType === "claim_extraction") {
      return {
        provider: "openai",
        model: "mock-gpt",
        rawContent: JSON.stringify({
          claims: [
            {
              claimText: "Contract is $42 million across 18 northern corridor stations.",
              claimCategory: "statistic",
              sourceSentence:
                "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
              importance: "high",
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

  const sweepStats = await runDueVerificationJobsOnce({
    organizationId: orgA._id,
    handlerFn: (claimed) => processVerificationReportCore(claimed),
  });
  assert.equal(sweepStats.processed, 1);
  assert.equal(sweepStats.succeeded, 1);

  const completedDoc = await VerificationReport.findById(freshQueued._id);
  assert.equal(completedDoc.jobStatus, VERIFICATION_JOB_STATUSES.COMPLETED);
  assert.equal(completedDoc.lockOwner, "");
});

test("5. Workflow reuse of active report, historical report separation, snapshot immutability & untouched original Article", async () => {
  await VerificationReport.deleteMany({ article: articleDraftJ1._id });

  // Active async job prevents duplicate concurrent report creation
  const firstAsync = await requestArticleVerification({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
    triggerMode: "async",
  });
  assert.equal(firstAsync.queued, true);
  assert.equal(firstAsync.reusedActiveReport, false);

  const secondSyncWhileActive = await requestArticleVerification({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
    triggerMode: "sync",
  });
  assert.equal(secondSyncWhileActive.reusedActiveReport, true);
  assert.equal(secondSyncWhileActive.report.id, firstAsync.report.id);

  // Clean active job then execute fresh sync run
  await VerificationReport.deleteMany({ article: articleDraftJ1._id });

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(
        "<html><head><title>Metro Notice</title></head><body><p>$42 million across 18 stations.</p></body></html>",
        { status: 200, headers: { "content-type": "text/html" } }
      ),
  });
  setAiProviderTransportForTesting(async ({ operationType }) => {
    if (operationType === "claim_extraction") {
      return {
        provider: "gemini",
        model: "mock-gemini",
        rawContent: JSON.stringify({
          claims: [
            {
              claimText:
                "Metro Rail Authority approved a $42 million contract on March 14, 2026.",
              claimCategory: "statistic",
              sourceSentence:
                "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
              importance: "high",
            },
          ],
        }),
      };
    }
    return {
      provider: "gemini",
      model: "mock-gemini",
      rawContent: JSON.stringify({ assessments: [] }),
    };
  });

  const beforeArticle = await Article.findById(articleDraftJ1._id);
  const completedRun1 = await requestArticleVerification({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
    triggerMode: "sync",
  });
  assert.equal(completedRun1.reusedActiveReport, false);
  assert.equal(completedRun1.report.jobStatus, VERIFICATION_JOB_STATUSES.COMPLETED);

  // After completed run, requesting a fresh run creates a NEW separate historical report
  const completedRun2 = await requestArticleVerification({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
    triggerMode: "sync",
  });
  assert.notEqual(completedRun2.report.id, completedRun1.report.id);

  // Original Article content & editorial status remain untouched (never auto-approved/published)
  const afterArticle = await Article.findById(articleDraftJ1._id);
  assert.equal(afterArticle.title, beforeArticle.title);
  assert.equal(afterArticle.summary, beforeArticle.summary);
  assert.equal(afterArticle.content, beforeArticle.content);
  assert.equal(afterArticle.status, ARTICLE_STATUSES.DRAFT);
  assert.equal(afterArticle.verificationSummary.humanSignOffBy, null);
  assert.equal(afterArticle.verificationSummary.humanSignOffAt, null);
});

test("6. API Routes enforce Auth, CSRF, RBAC, Org Isolation, Rate Limiting, Input Validation & Retry Bounds", async () => {
  await VerificationReport.deleteMany({});

  // 6a. Unauthenticated requests return 401
  const anonClient = createHttpClient(baseUrl);
  const unauthRes = await anonClient.request(
    "GET",
    `/api/verification/articles/${articleDraftJ1._id}`
  );
  assert.equal(unauthRes.status, 401);

  // Helper to login cleanly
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

  const j1Client = await loginAs("stage3-j1@pressora.test");
  const j2Client = await loginAs("stage3-j2@pressora.test");
  const editorAClient = await loginAs("stage3-editor-a@pressora.test");
  const editorBClient = await loginAs("stage3-editor-b@pressora.test");

  // 6b. CSRF enforced on state-changing POST
  const noCsrfRes = await fetch(
    `${baseUrl}/api/verification/articles/${articleDraftJ1._id}/run`,
    { method: "POST" }
  );
  assert.ok([401, 403].includes(noCsrfRes.status));

  // Missing CSRF header specifically while authenticated returns 403
  const authNoCsrfRes = await j1Client.request(
    "POST",
    `/api/verification/articles/${articleDraftJ1._id}/run`,
    { triggerMode: "sync" },
    { headers: { "X-CSRF-Token": "invalid-csrf-token" } }
  );
  assert.equal(authNoCsrfRes.status, 403);

  // 6c. Invalid ObjectId & invalid body validation return 400
  const invalidIdRes = await editorAClient.request(
    "GET",
    "/api/verification/articles/not-a-mongo-id"
  );
  assert.equal(invalidIdRes.status, 400);

  const invalidBodyRes = await editorAClient.request(
    "POST",
    `/api/verification/articles/${articleDraftJ1._id}/run`,
    { triggerMode: "illegal_mode" }
  );
  assert.equal(invalidBodyRes.status, 400);

  const invalidQueryRes = await editorAClient.request(
    "GET",
    "/api/verification/reports?status=nonexistent"
  );
  assert.equal(invalidQueryRes.status, 400);

  // 6d. Journalist cannot access peer journalist article (403) or run on Approved article (403)
  const peerForbidden = await j2Client.request(
    "GET",
    `/api/verification/articles/${articleDraftJ1._id}`
  );
  assert.equal(peerForbidden.status, 403);

  const approvedForbidden = await j1Client.request(
    "POST",
    `/api/verification/articles/${articleApprovedJ1._id}/run`,
    { triggerMode: "sync" }
  );
  assert.equal(approvedForbidden.status, 403);

  // 6e. Cross-organization isolation returns 404
  const crossOrgRes = await editorBClient.request(
    "GET",
    `/api/verification/articles/${articleDraftJ1._id}`
  );
  assert.equal(crossOrgRes.status, 404);

  // Also test client-supplied organizationId header mismatch is rejected (403/404)
  const spoofOrgHeader = await j1Client.request(
    "GET",
    `/api/verification/articles/${articleOrgB._id}`,
    null,
    { headers: { "X-Organization-Id": orgB._id.toString() } }
  );
  assert.equal(spoofOrgHeader.status, 403);

  // 6f. Successful Editor verification run hides internal lockOwner
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(
        "<html><head><title>Metro</title></head><body><p>$42 million approved.</p></body></html>",
        { status: 200, headers: { "content-type": "text/html" } }
      ),
  });
  setAiProviderTransportForTesting(async ({ operationType }) => {
    if (operationType === "claim_extraction") {
      return {
        provider: "openai",
        model: "mock-gpt",
        rawContent: JSON.stringify({
          claims: [
            {
              claimText: "Metro Rail Authority approved a $42 million contract.",
              claimCategory: "statistic",
              sourceSentence:
                "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
              importance: "high",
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

  const completedRes = await editorAClient.request(
    "POST",
    `/api/verification/articles/${articleDraftJ1._id}/run`,
    { triggerMode: "sync" }
  );
  assert.equal(completedRes.status, 200);
  assert.equal(completedRes.body.data.report.lockOwner, undefined);
  assert.equal(completedRes.body.data.report.lockUntil, undefined);
  assert.equal(completedRes.body.data.report.leaseEpoch, undefined);
  assert.equal(completedRes.body.data.report.activeWorkflowSlot, undefined);

  const reportId = completedRes.body.data.report.id;

  // Report details & Journalist listing scoping (J2 sees 0 reports, J1 sees only own)
  const reportDetailsRes = await editorAClient.request(
    "GET",
    `/api/verification/reports/${reportId}`
  );
  assert.equal(reportDetailsRes.status, 200);
  assert.equal(reportDetailsRes.body.data.report.lockOwner, undefined);
  assert.equal(reportDetailsRes.body.data.report.lockUntil, undefined);
  assert.equal(reportDetailsRes.body.data.report.leaseEpoch, undefined);
  assert.equal(reportDetailsRes.body.data.report.activeWorkflowSlot, undefined);

  const j2ListRes = await j2Client.request("GET", "/api/verification/reports");
  assert.equal(j2ListRes.status, 200);
  assert.equal(j2ListRes.body.data.reports.length, 0);

  const j1ListRes = await j1Client.request("GET", "/api/verification/reports");
  assert.equal(j1ListRes.status, 200);
  assert.equal(j1ListRes.body.data.reports.length, 1);

  // Completed report cannot be retried (400); failed report CAN retry up to maxRetries then 400
  const retryCompleted = await editorAClient.request(
    "POST",
    `/api/verification/reports/${reportId}/retry`,
    { triggerMode: "sync" }
  );
  assert.equal(retryCompleted.status, 400);

  await VerificationReport.updateOne(
    { _id: reportId },
    { $set: { jobStatus: VERIFICATION_JOB_STATUSES.FAILED, retryCount: 2, maxRetries: 2 } }
  );
  const retryMaxed = await editorAClient.request(
    "POST",
    `/api/verification/reports/${reportId}/retry`,
    { triggerMode: "sync" }
  );
  assert.equal(retryMaxed.status, 400);

  // 6g. verificationRateLimiter returns 429 cleanly (isolated fresh admin client)
  const adminAClient = await loginAs("stage3-admin-a@pressora.test");
  const prevRateMax = env.verification.rateLimitMax;
  env.verification.rateLimitMax = 2;
  try {
    const r1 = await adminAClient.request(
      "POST",
      `/api/verification/articles/${articleDraftJ2._id}/run`,
      { triggerMode: "async" }
    );
    const r2 = await adminAClient.request(
      "POST",
      `/api/verification/articles/${articleDraftJ2._id}/run`,
      { triggerMode: "async" }
    );
    const r3 = await adminAClient.request(
      "POST",
      `/api/verification/articles/${articleDraftJ2._id}/run`,
      { triggerMode: "async" }
    );
    assert.ok([200, 202].includes(r1.status));
    assert.ok([200, 202].includes(r2.status));
    assert.equal(r3.status, 429);
  } finally {
    env.verification.rateLimitMax = prevRateMax;
  }

  // 6h. Journalist can run & retry verification on own Changes Requested article,
  // while Under Review / Rejected / Published remain forbidden (403)
  const [j1ChangesRequested, j1UnderReview, j1Rejected, j1Published] =
    await Article.create([
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "Regional Grid Upgrade Revised Draft",
        summary: "Updated grid upgrade summary after reviewer notes.",
        content: "Regional electricity board allocated funds for feeder upgrades.",
        status: ARTICLE_STATUSES.CHANGES_REQUESTED,
      },
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "Under Review Verification Lock",
        summary: "Article currently under editorial review.",
        content: "Editorial desk is currently inspecting this copy.",
        status: ARTICLE_STATUSES.UNDER_REVIEW,
      },
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "Rejected Verification Lock",
        summary: "Rejected article copy.",
        content: "Rejected copy cannot be re-verified by journalist.",
        status: ARTICLE_STATUSES.REJECTED,
      },
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "Published Verification Lock",
        summary: "Published article copy.",
        content: "Published copy cannot be re-verified by journalist.",
        status: ARTICLE_STATUSES.PUBLISHED,
      },
    ]);

  const j1CrRun = await j1Client.request(
    "POST",
    `/api/verification/articles/${j1ChangesRequested._id}/run`,
    { triggerMode: "sync" }
  );
  assert.equal(j1CrRun.status, 200);
  const crReportId = j1CrRun.body.data.report.id;

  await VerificationReport.updateOne(
    { _id: crReportId },
    { $set: { jobStatus: VERIFICATION_JOB_STATUSES.PARTIAL, retryCount: 0, maxRetries: 2 } }
  );
  const j1CrRetry = await j1Client.request(
    "POST",
    `/api/verification/reports/${crReportId}/retry`,
    { triggerMode: "sync" }
  );
  assert.equal(j1CrRetry.status, 200);

  for (const blockedArt of [j1UnderReview, j1Rejected, j1Published]) {
    const blockedRes = await j1Client.request(
      "POST",
      `/api/verification/articles/${blockedArt._id}/run`,
      { triggerMode: "sync" }
    );
    assert.equal(blockedRes.status, 403);
  }

  // Verify audit trail persisted safely without secrets
  const actLogs = await VerificationActivity.find({ organization: orgA._id });
  assert.ok(actLogs.length >= 4);
  assert.equal(
    actLogs.some((a) => /sk-|apiKey|token/i.test(JSON.stringify(a))),
    false
  );
});

test("7. Hardening: Traceability rejects fabricated claimText/numbers/years/percentages/currencies with genuine sourceSentence", async () => {
  const fullText = articleDraftJ1.content;
  const realSentence =
    "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.";

  // Mandatory unit traceability checks on isClaimTraceableToArticle
  assert.equal(
    isClaimTraceableToArticle(
      realSentence,
      "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
      fullText
    ),
    true
  );
  assert.equal(
    isClaimTraceableToArticle(
      realSentence,
      "Metro Rail Authority authorized $42 million in March 2026 for digital signaling at 18 corridor stations.",
      fullText
    ),
    true
  );
  // Fabricated claimText paired with verbatim sourceSentence -> rejected
  assert.equal(
    isClaimTraceableToArticle(
      realSentence,
      "Emergency senators ratified a controversial treaty in Berlin yesterday.",
      fullText
    ),
    false
  );
  // Fabricated number -> rejected
  assert.equal(
    isClaimTraceableToArticle(
      realSentence,
      "Metro Rail Authority approved a $42 million contract across 29 northern corridor stations.",
      fullText
    ),
    false
  );
  // Fabricated year -> rejected
  assert.equal(
    isClaimTraceableToArticle(
      realSentence,
      "Metro Rail Authority approved a $42 million contract on March 14, 2024.",
      fullText
    ),
    false
  );
  // Fabricated percentage -> rejected
  assert.equal(
    isClaimTraceableToArticle(
      realSentence,
      "Metro Rail Authority approved a $42 million contract with 15% overhead.",
      fullText
    ),
    false
  );
  // Fabricated currency amount -> rejected
  assert.equal(
    isClaimTraceableToArticle(
      realSentence,
      "Metro Rail Authority approved a $99 million contract on March 14, 2026.",
      fullText
    ),
    false
  );
  // Missing sourceSentence -> rejected
  assert.equal(
    isClaimTraceableToArticle(
      "",
      "Metro Rail Authority approved a $42 million contract.",
      fullText
    ),
    false
  );
  // Empty claimText -> rejected
  assert.equal(isClaimTraceableToArticle(realSentence, "", fullText), false);

  // End-to-end extractFactualClaimsForArticle rejects fabricated claim details even with real sourceSentence
  setAiProviderTransportForTesting(async () => ({
    provider: "openai",
    model: "mock-gpt",
    rawContent: JSON.stringify({
      claims: [
        {
          claimText:
            "Metro Rail Authority approved a $42 million contract for 18 corridor stations.",
          claimCategory: "statistic",
          sourceSentence: realSentence,
          importance: "high",
        },
        {
          claimText:
            "Metro Rail Authority approved a $95 million contract in March 2023 showing 22% growth.",
          claimCategory: "statistic",
          sourceSentence: realSentence,
          importance: "high",
        },
        {
          claimText: "Critics argued the project is overly ambitious and exciting.",
          claimCategory: "other",
          sourceSentence:
            "Critics argued the project is overly ambitious and exciting for taxpayers.",
          isOpinion: true,
        },
      ],
    }),
  }));

  const extraction = await extractFactualClaimsForArticle({
    article: articleDraftJ1,
    maxClaims: 5,
  });
  assert.equal(extraction.claims.length, 1);
  assert.equal(extraction.untraceableRejectedCount, 1);
  assert.equal(extraction.excludedCount, 1);
});

test("8. Hardening: Zero-evidence downgraded claims null confidence & exclude null confidence from aggregation", async () => {
  const report = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });

  const evidence = await VerificationEvidence.create({
    organization: orgA._id,
    report: report._id,
    article: articleDraftJ1._id,
    evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
    stance: EVIDENCE_STANCES.SUPPORTING,
    title: "Authority Minutes",
    excerpt: "Approved $42 million upgrade.",
    credibilitySnapshot: { tier: "trusted", score: 85 },
    addedBy: editorA._id,
  });

  const [cValid, cEmptySup, cPartialNoEv, cContraNoEv, cUnverifiedHighConf] =
    await ArticleClaim.create([
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 0,
        claimText: "Approved $42 million upgrade.",
        claimCategory: "statistic",
      },
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 1,
        claimText: "Supported claim lacking refs.",
        claimCategory: "other",
      },
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 2,
        claimText: "Partially supported lacking refs.",
        claimCategory: "other",
      },
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 3,
        claimText: "Contradicted lacking refs.",
        claimCategory: "other",
      },
      {
        organization: orgA._id,
        report: report._id,
        article: articleDraftJ1._id,
        claimIndex: 4,
        claimText: "Directly unverified without refs.",
        claimCategory: "other",
      },
    ]);

  // Direct unit checks
  const partialCheck = validateGroundedAssessment(
    {
      claimId: cPartialNoEv._id.toString(),
      assessmentStatus: "partially_supported",
      supportingEvidenceReferences: [],
      contradictingEvidenceReferences: [],
      confidenceScore: 91,
    },
    {
      validClaimIds: new Set([cPartialNoEv._id.toString()]),
      validEvidenceIds: new Set([evidence._id.toString()]),
      validEvidenceUrls: new Set(),
    }
  );
  assert.equal(partialCheck.assessmentStatus, CLAIM_AI_STATUSES.UNVERIFIED);
  assert.equal(partialCheck.confidenceScore, null);

  const contraCheck = validateGroundedAssessment(
    {
      claimId: cContraNoEv._id.toString(),
      assessmentStatus: "contradicted",
      supportingEvidenceReferences: [],
      contradictingEvidenceReferences: [],
      confidenceScore: 89,
    },
    {
      validClaimIds: new Set([cContraNoEv._id.toString()]),
      validEvidenceIds: new Set([evidence._id.toString()]),
      validEvidenceUrls: new Set(),
    }
  );
  assert.equal(contraCheck.assessmentStatus, CLAIM_AI_STATUSES.UNVERIFIED);
  assert.equal(contraCheck.confidenceScore, null);

  // Mixed batch: only cValid (80) has grounded evidence -> average MUST be 80 (not dragged by nulled 95/88 scores)
  setAiProviderTransportForTesting(async () => ({
    provider: "openai",
    model: "mock-gpt",
    rawContent: JSON.stringify({
      assessments: [
        {
          claimId: cValid._id.toString(),
          assessmentStatus: "supported",
          supportingEvidenceReferences: [evidence._id.toString()],
          contradictingEvidenceReferences: [],
          confidenceScore: 80,
        },
        {
          claimId: cEmptySup._id.toString(),
          assessmentStatus: "supported",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [],
          confidenceScore: 95,
        },
        {
          claimId: cPartialNoEv._id.toString(),
          assessmentStatus: "partially_supported",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [],
          confidenceScore: 91,
        },
        {
          claimId: cContraNoEv._id.toString(),
          assessmentStatus: "contradicted",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [],
          confidenceScore: 89,
        },
        {
          claimId: cUnverifiedHighConf._id.toString(),
          assessmentStatus: "unverified",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [],
          confidenceScore: 88,
        },
      ],
    }),
  }));

  const mixedResult = await assessClaimsAgainstEvidence({
    organizationId: orgA._id,
    reportId: report._id,
    claims: [cValid, cEmptySup, cPartialNoEv, cContraNoEv, cUnverifiedHighConf],
    evidenceList: [evidence],
  });
  assert.equal(mixedResult.advisoryAverageConfidence, 80);

  const reloadedEmptySup = await ArticleClaim.findById(cEmptySup._id);
  const reloadedUnverified = await ArticleClaim.findById(cUnverifiedHighConf._id);
  assert.equal(reloadedEmptySup.aiStatus, CLAIM_AI_STATUSES.UNVERIFIED);
  assert.equal(reloadedEmptySup.aiConfidence, null);
  assert.equal(reloadedUnverified.aiConfidence, null);

  // Zero-evidence run produces null report/article average confidence
  setAiProviderTransportForTesting(async () => ({
    provider: "openai",
    model: "mock-gpt",
    rawContent: JSON.stringify({
      assessments: [
        {
          claimId: cUnverifiedHighConf._id.toString(),
          assessmentStatus: "supported",
          supportingEvidenceReferences: [],
          contradictingEvidenceReferences: [],
          confidenceScore: 93,
        },
      ],
    }),
  }));
  const zeroEvResult = await assessClaimsAgainstEvidence({
    organizationId: orgA._id,
    reportId: report._id,
    claims: [cUnverifiedHighConf],
    evidenceList: [],
  });
  assert.equal(zeroEvResult.advisoryAverageConfidence, null);
});

test("9. Hardening: Concurrent requestArticleVerification & concurrent retryVerificationReport uniqueness & bounds", async () => {
  await VerificationReport.deleteMany({});

  // Ensure partial unique index is synced on collection before concurrent Promise.all test
  await VerificationReport.syncIndexes();

  // 9a. Two simultaneous async verification requests for the same org + article produce ONE active report
  const [r1, r2] = await Promise.all([
    requestArticleVerification({
      organizationId: orgA._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
    requestArticleVerification({
      organizationId: orgA._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
  ]);

  assert.equal(r1.report.id, r2.report.id);
  const reuseFlags = [r1.reusedActiveReport, r2.reusedActiveReport].sort();
  assert.deepEqual(reuseFlags, [false, true]);
  const activeCountJ1 = await VerificationReport.countDocuments({
    organization: orgA._id,
    article: articleDraftJ1._id,
    jobStatus: {
      $in: [VERIFICATION_JOB_STATUSES.QUEUED, VERIFICATION_JOB_STATUSES.RUNNING],
    },
  });
  assert.equal(activeCountJ1, 1);

  // Different article (orgA J2) and different org (orgB) still create independent active reports cleanly
  const [otherArticleRun, otherOrgRun] = await Promise.all([
    requestArticleVerification({
      organizationId: orgA._id,
      articleId: articleDraftJ2._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
    requestArticleVerification({
      organizationId: orgB._id,
      articleId: articleOrgB._id,
      userId: editorB._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
  ]);
  assert.notEqual(otherArticleRun.report.id, r1.report.id);
  assert.notEqual(otherOrgRun.report.id, r1.report.id);

  // 9b. Retrying an already QUEUED report rejects with 400
  await assert.rejects(
    retryVerificationReport({
      organizationId: orgA._id,
      reportId: r1.report.id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
    (err) => err.statusCode === 400
  );

  // 9c. Retrying a RUNNING report rejects with 400
  await VerificationReport.updateOne(
    { _id: r1.report.id },
    { $set: { jobStatus: VERIFICATION_JOB_STATUSES.RUNNING, lockOwner: "w-run" } }
  );
  await assert.rejects(
    retryVerificationReport({
      organizationId: orgA._id,
      reportId: r1.report.id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
    (err) => err.statusCode === 400
  );

  // 9d. Two concurrent retry requests on FAILED report: exactly ONE wins, retryCount increments only once
  await VerificationReport.updateOne(
    { _id: r1.report.id },
    {
      $set: {
        jobStatus: VERIFICATION_JOB_STATUSES.FAILED,
        lockOwner: "",
        lockUntil: null,
        retryCount: 0,
        maxRetries: 2,
      },
    }
  );
  const concurrentRetries = await Promise.allSettled([
    retryVerificationReport({
      organizationId: orgA._id,
      reportId: r1.report.id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
    retryVerificationReport({
      organizationId: orgA._id,
      reportId: r1.report.id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
  ]);

  const fulfilledRetries = concurrentRetries.filter((x) => x.status === "fulfilled");
  const rejectedRetries = concurrentRetries.filter((x) => x.status === "rejected");
  assert.equal(fulfilledRetries.length, 1);
  assert.equal(rejectedRetries.length, 1);
  assert.ok([400, 409].includes(rejectedRetries[0].reason.statusCode));

  const retriedDoc = await VerificationReport.findById(r1.report.id);
  assert.equal(retriedDoc.retryCount, 1);
  assert.equal(retriedDoc.jobStatus, VERIFICATION_JOB_STATUSES.QUEUED);

  // Cross-org retry rejects cleanly with 404
  await assert.rejects(
    retryVerificationReport({
      organizationId: orgB._id,
      reportId: r1.report.id,
      userId: editorB._id,
      membershipRole: USER_ROLES.EDITOR,
      triggerMode: "async",
    }),
    (err) => err.statusCode === 404
  );
});

test("10. Hardening: Fenced worker lease ownership blocks stale overwrite, heartbeat extends lease & AbortSignal cancels timeout cleanly", async () => {
  await VerificationReport.deleteMany({});

  // Create isolated report for stale worker overwrite simulation
  const fencedReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    triggerMode: "async",
    jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });

  // 10a. Acquire lease as Worker 1 (leaseEpoch 1), pause Worker 1 during AI call while Worker 2 steals expired lease and completes!
  const worker1Claimed = await acquireVerificationJobLease({
    reportId: fencedReport._id,
    organizationId: orgA._id,
    workerId: "worker-stale-1",
    leaseMs: 5000,
  });
  assert.equal(worker1Claimed.leaseEpoch, 1);

  let releaseWorker1Ai;
  let worker1EnteredAi;
  const worker1AiStartedPromise = new Promise((resolve) => {
    worker1EnteredAi = resolve;
  });

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(
        "<html><head><title>Signal Notice</title></head><body><p>$42 million across 18 stations.</p></body></html>",
        { status: 200, headers: { "content-type": "text/html" } }
      ),
  });
  setAiProviderTransportForTesting(async ({ operationType }) => {
    if (operationType === "claim_extraction") {
      worker1EnteredAi();
      await new Promise((resolve) => {
        releaseWorker1Ai = resolve;
      });
    }
    return {
      provider: "openai",
      model: "mock-stale",
      rawContent: JSON.stringify({
        claims: [
          {
            claimText: "Stale worker fabricated overwrite check.",
            claimCategory: "other",
            sourceSentence:
              "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
          },
        ],
        assessments: [],
      }),
    };
  });

  const worker1Promise = processVerificationReportCore(worker1Claimed, {
    actorId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
  }).catch((err) => err);

  await worker1AiStartedPromise;

  // Simulate Worker 1 lease expiring while paused in AI call
  await VerificationReport.updateOne(
    { _id: fencedReport._id },
    { $set: { lockUntil: new Date(Date.now() - 5000) } }
  );

  // Worker 2 acquires stolen lease (leaseEpoch becomes 2) and writes legitimate findings!
  setAiProviderTransportForTesting(async ({ operationType }) => {
    if (operationType === "claim_extraction") {
      return {
        provider: "anthropic",
        model: "mock-fresh-worker2",
        rawContent: JSON.stringify({
          claims: [
            {
              claimText:
                "Metro Rail Authority approved a $42 million contract across 18 stations.",
              claimCategory: "statistic",
              sourceSentence:
                "The Metro Rail Authority approved a $42 million contract on March 14, 2026 to install digital signaling across 18 northern corridor stations.",
              importance: "high",
            },
          ],
        }),
      };
    }
    return {
      provider: "anthropic",
      model: "mock-fresh-worker2",
      rawContent: JSON.stringify({ assessments: [] }),
    };
  });

  const worker2Run = await executeVerificationJob({
    reportId: fencedReport._id,
    organizationId: orgA._id,
    workerId: "worker-fresh-2",
    leaseMs: 30000,
    handlerFn: (claimed, ctx) =>
      processVerificationReportCore(claimed, {
        actorId: editorA._id,
        membershipRole: USER_ROLES.EDITOR,
        signal: ctx.signal,
      }),
  });
  assert.equal(worker2Run.acquired, true);
  assert.equal(worker2Run.leaseLost, false);
  assert.equal(worker2Run.report.jobStatus, VERIFICATION_JOB_STATUSES.COMPLETED);
  assert.equal(worker2Run.report.provider, "anthropic");

  // Unblock stale Worker 1 -> MUST reject with LEASE_LOST and leave Worker 2's completed findings intact!
  releaseWorker1Ai();
  const worker1Result = await worker1Promise;
  assert.equal(worker1Result.code, "LEASE_LOST");

  const finalDocAfterRace = await VerificationReport.findById(fencedReport._id);
  assert.equal(finalDocAfterRace.jobStatus, VERIFICATION_JOB_STATUSES.COMPLETED);
  assert.equal(finalDocAfterRace.provider, "anthropic");
  assert.equal(finalDocAfterRace.model, "mock-fresh-worker2");
  assert.equal(finalDocAfterRace.leaseEpoch, 2);

  // 10b. Heartbeat extends lockUntil for matching lockOwner + stops cleanly, & AbortSignal cancels long-running job on timeout
  const hbReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ2._id,
    triggeredBy: editorA._id,
    triggerMode: "async",
    jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ2),
  });

  let signalAbortedObserved = false;
  let initialLockUntil = null;
  let extendedLockUntil = null;

  const hbRun = await executeVerificationJob({
    reportId: hbReport._id,
    organizationId: orgA._id,
    workerId: "worker-hb",
    leaseMs: 200,
    heartbeatIntervalMs: 40,
    jobTimeoutMs: 2000,
    handlerFn: async (claimed, ctx) => {
      initialLockUntil = claimed.lockUntil?.getTime() || 0;
      await new Promise((resolve) => setTimeout(resolve, 110));
      const midDoc = await VerificationReport.findById(hbReport._id);
      extendedLockUntil = midDoc.lockUntil?.getTime() || 0;
      assert.equal(ctx.signal.aborted, false);
      return { jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED };
    },
  });
  assert.equal(hbRun.acquired, true);
  assert.ok(extendedLockUntil > initialLockUntil);

  // Timeout aborts signal cleanly without writing stale state
  const timeoutReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ2._id,
    triggeredBy: editorA._id,
    triggerMode: "async",
    jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ2),
    maxRetries: 1,
  });

  const abortTimeoutRun = await executeVerificationJob({
    reportId: timeoutReport._id,
    organizationId: orgA._id,
    workerId: "worker-timeout-abort",
    leaseMs: 5000,
    jobTimeoutMs: 50,
    autoRequeueOnFailure: false,
    handlerFn: (_claimed, ctx) =>
      new Promise((resolve) => {
        ctx.signal.addEventListener("abort", () => {
          signalAbortedObserved = true;
          resolve({ jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED });
        });
      }),
  });
  assert.equal(signalAbortedObserved, true);
  assert.equal(abortTimeoutRun.failed, true);
  assert.equal(abortTimeoutRun.report.jobStatus, VERIFICATION_JOB_STATUSES.FAILED);

  // Confirm extendVerificationJobLease refuses mismatched owner/epoch
  const invalidExtend = await extendVerificationJobLease({
    reportId: timeoutReport._id,
    organizationId: orgA._id,
    workerId: "wrong-worker",
    leaseEpoch: 99,
  });
  assert.equal(invalidExtend, null);
});
