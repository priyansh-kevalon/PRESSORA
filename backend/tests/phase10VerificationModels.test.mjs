import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import env from "../src/config/env.js";
import { PERMISSIONS, roleHasPermission } from "../src/config/permissions.js";
import { verificationRateLimiter } from "../src/middlewares/rateLimitMiddleware.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import CollectedNews from "../src/models/CollectedNews.js";
import NewsSource from "../src/models/NewsSource.js";
import VerificationReport, {
  VERIFICATION_AI_STATUSES,
  VERIFICATION_JOB_STATUSES,
  VERIFICATION_OVERALL_STATUSES,
  VERIFICATION_RISK_LEVELS,
} from "../src/models/VerificationReport.js";
import ArticleClaim, {
  CLAIM_AI_STATUSES,
  CLAIM_CATEGORIES,
  CLAIM_HUMAN_STATUSES,
} from "../src/models/ArticleClaim.js";
import VerificationEvidence, {
  EVIDENCE_STANCES,
  EVIDENCE_TYPES,
} from "../src/models/VerificationEvidence.js";
import SourceCredibility, {
  CREDIBILITY_TIERS,
} from "../src/models/SourceCredibility.js";
import VerificationActivity, {
  VERIFICATION_ACTIVITY_ACTIONS,
} from "../src/models/VerificationActivity.js";

const BACKEND_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase10_stage1_test";

let orgA;
let orgB;
let editorUser;
let journalistUser;
let articleA;
let articleB;

const resetDatabase = async () => {
  await Promise.all([
    VerificationActivity.deleteMany({}),
    VerificationEvidence.deleteMany({}),
    ArticleClaim.deleteMany({}),
    VerificationReport.deleteMany({}),
    SourceCredibility.deleteMany({}),
    CollectedNews.deleteMany({}),
    NewsSource.deleteMany({}),
    Article.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await resetDatabase();

  await Promise.all([
    Article.syncIndexes(),
    VerificationReport.syncIndexes(),
    ArticleClaim.syncIndexes(),
    VerificationEvidence.syncIndexes(),
    SourceCredibility.syncIndexes(),
    VerificationActivity.syncIndexes(),
  ]);

  [editorUser, journalistUser] = await User.create([
    {
      fullName: "Stage1 Editor",
      email: "stage1-editor@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
    {
      fullName: "Stage1 Journalist",
      email: "stage1-journalist@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
  ]);

  orgA = await Organization.create({
    name: "Stage1 Herald Alpha",
    slug: "stage1-herald-alpha",
    owner: editorUser._id,
  });

  orgB = await Organization.create({
    name: "Stage1 Chronicle Beta",
    slug: "stage1-chronicle-beta",
    owner: editorUser._id,
  });

  [articleA, articleB] = await Article.create([
    {
      organization: orgA._id,
      author: journalistUser._id,
      title: "Municipal Transit Expansion Approved For Eastern Corridor",
      section: "Infrastructure",
      content:
        "City planners approved a 14 km light rail corridor scheduled for Q4.",
    },
    {
      organization: orgB._id,
      author: journalistUser._id,
      title: "Regional Port Modernizes Customs Clearance Gateways",
      section: "Business",
      content: "Port operators deployed automated container scanning lanes.",
    },
  ]);
});

test.after(async () => {
  await resetDatabase();
  await mongoose.disconnect();
});

test("1. Stage 1 env configuration, clamping bounds & verificationRateLimiter defaults", () => {
  assert.ok(env.verification);
  assert.ok(env.verification.rateLimitMax >= 1);
  assert.ok(env.verification.jobLeaseMs >= 15000);
  assert.ok(env.verification.maxClaimsPerArticle >= 1);
  assert.ok(env.verification.maxEvidenceUrls >= 1);
  assert.equal(typeof verificationRateLimiter, "function");

  const readVerificationEnv = (overrides) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          "import env from './src/config/env.js'; console.log(JSON.stringify(env.verification));",
        ],
        {
          cwd: BACKEND_ROOT,
          env: { ...process.env, ...overrides },
          encoding: "utf8",
        }
      ).trim()
    );

  // Lower clamping checks (use explicit below-floor values >= 1 or negative where truthy)
  const lowClamped = readVerificationEnv({
    VERIFICATION_RATE_LIMIT_MAX: "-5",
    VERIFICATION_JOB_LEASE_MS: "1000",
    VERIFICATION_MAX_CLAIMS_PER_ARTICLE: "-1",
    VERIFICATION_MAX_EVIDENCE_URLS: "-3",
  });
  assert.deepEqual(lowClamped, {
    rateLimitMax: 1,
    jobLeaseMs: 15000,
    maxClaimsPerArticle: 1,
    maxEvidenceUrls: 1,
  });

  // Upper clamping checks
  const highClamped = readVerificationEnv({
    VERIFICATION_RATE_LIMIT_MAX: "9999",
    VERIFICATION_JOB_LEASE_MS: "9999999",
    VERIFICATION_MAX_CLAIMS_PER_ARTICLE: "200",
    VERIFICATION_MAX_EVIDENCE_URLS: "100",
  });
  assert.deepEqual(highClamped, {
    rateLimitMax: 500,
    jobLeaseMs: 900000,
    maxClaimsPerArticle: 50,
    maxEvidenceUrls: 20,
  });
});

test("2. Stage 1 RBAC permissions enforce Admin/Editor vs Journalist boundary", () => {
  assert.equal(PERMISSIONS.VERIFICATION_VIEW, "verification:view");
  assert.equal(PERMISSIONS.VERIFICATION_RUN, "verification:run");
  assert.equal(PERMISSIONS.VERIFICATION_CLAIM_VERIFY, "verification:claim:verify");
  assert.equal(
    PERMISSIONS.VERIFICATION_CREDIBILITY_MANAGE,
    "verification:credibility:manage"
  );
  assert.equal(PERMISSIONS.VERIFICATION_OVERRIDE, "verification:override");

  for (const role of [USER_ROLES.ADMIN, USER_ROLES.EDITOR]) {
    assert.equal(roleHasPermission(role, PERMISSIONS.VERIFICATION_VIEW), true);
    assert.equal(roleHasPermission(role, PERMISSIONS.VERIFICATION_RUN), true);
    assert.equal(
      roleHasPermission(role, PERMISSIONS.VERIFICATION_CLAIM_VERIFY),
      true
    );
    assert.equal(
      roleHasPermission(role, PERMISSIONS.VERIFICATION_CREDIBILITY_MANAGE),
      true
    );
    assert.equal(roleHasPermission(role, PERMISSIONS.VERIFICATION_OVERRIDE), true);
  }

  assert.equal(
    roleHasPermission(USER_ROLES.JOURNALIST, PERMISSIONS.VERIFICATION_VIEW),
    true
  );
  assert.equal(
    roleHasPermission(USER_ROLES.JOURNALIST, PERMISSIONS.VERIFICATION_RUN),
    true
  );
  assert.equal(
    roleHasPermission(
      USER_ROLES.JOURNALIST,
      PERMISSIONS.VERIFICATION_CLAIM_VERIFY
    ),
    false
  );
  assert.equal(
    roleHasPermission(
      USER_ROLES.JOURNALIST,
      PERMISSIONS.VERIFICATION_CREDIBILITY_MANAGE
    ),
    false
  );
  assert.equal(
    roleHasPermission(USER_ROLES.JOURNALIST, PERMISSIONS.VERIFICATION_OVERRIDE),
    false
  );
});

test("3. Article model remains backward-compatible with safe verificationSummary defaults", async () => {
  assert.equal(articleA.status, ARTICLE_STATUSES.DRAFT);
  assert.ok(articleA.verificationSummary);
  assert.equal(articleA.verificationSummary.latestReport, null);
  assert.equal(articleA.verificationSummary.overallStatus, "not_verified");
  assert.equal(articleA.verificationSummary.riskLevel, "unknown");
  assert.equal(articleA.verificationSummary.confidenceScore, null);
  assert.deepEqual(articleA.verificationSummary.claimCounts.toObject(), {
    total: 0,
    verified: 0,
    contradicted: 0,
    unverified: 0,
  });
  assert.equal(articleA.verificationSummary.humanSignOffBy, null);
  assert.equal(articleA.verificationSummary.humanSignOffAt, null);

  // Confirm AI verification defaults never block or alter manual article status lifecycle
  articleA.status = ARTICLE_STATUSES.APPROVED;
  await articleA.save();
  assert.equal(articleA.status, ARTICLE_STATUSES.APPROVED);

  const articleIndexes = await Article.collection.indexes();
  assert.ok(
    articleIndexes.some(
      (idx) =>
        idx.key.organization === 1 &&
        idx.key["verificationSummary.overallStatus"] === 1
    )
  );
});

test("4. VerificationReport schema enforces advisory lock, boundaries, required fields & tenant scoping", async () => {
  for (const incomplete of [
    { article: articleA._id, triggeredBy: editorUser._id, articleSnapshotHash: "h" },
    { organization: orgA._id, triggeredBy: editorUser._id, articleSnapshotHash: "h" },
    { organization: orgA._id, article: articleA._id, articleSnapshotHash: "h" },
    { organization: orgA._id, article: articleA._id, triggeredBy: editorUser._id },
  ]) {
    await assert.rejects(VerificationReport.create(incomplete));
  }

  for (const invalidField of [
    { isAdvisory: false },
    { aiConfidenceScore: -1 },
    { aiConfidenceScore: 101 },
    { rumourRiskScore: -1 },
    { rumourRiskScore: 101 },
    { jobStatus: "unknown_job_status" },
    { aiStatus: "bogus_ai_status" },
    { overallStatus: "auto_published" },
    { riskLevel: "extreme" },
  ]) {
    await assert.rejects(
      VerificationReport.create({
        organization: orgA._id,
        article: articleA._id,
        triggeredBy: editorUser._id,
        articleSnapshotHash: "sha256:abc",
        ...invalidField,
      })
    );
  }

  const reportA = await VerificationReport.create({
    organization: orgA._id,
    article: articleA._id,
    triggeredBy: editorUser._id,
    articleSnapshotHash: "sha256:hash-alpha-001",
    jobStatus: VERIFICATION_JOB_STATUSES.UNAVAILABLE,
    aiStatus: VERIFICATION_AI_STATUSES.UNAVAILABLE,
    overallStatus: VERIFICATION_OVERALL_STATUSES.PENDING_REVIEW,
    riskLevel: VERIFICATION_RISK_LEVELS.MEDIUM,
  });

  assert.equal(reportA.isAdvisory, true);
  assert.equal(reportA.aiConfidenceScore, null);
  assert.ok(reportA.createdAt);
  assert.ok(reportA.updatedAt);
  assert.equal(reportA.toJSON().__v, undefined);

  // Immutability check across document assignment + save, updateOne, and findOneAndUpdate
  reportA.isAdvisory = false;
  assert.equal(reportA.isAdvisory, true);
  await reportA.save();

  await VerificationReport.updateOne(
    { _id: reportA._id },
    { $set: { isAdvisory: false } }
  );
  await VerificationReport.findOneAndUpdate(
    { _id: reportA._id },
    { $set: { isAdvisory: false } }
  );
  const reloaded = await VerificationReport.findOne({
    _id: reportA._id,
    organization: orgA._id,
  });
  assert.equal(reloaded.isAdvisory, true);

  // Organization isolation check
  const crossOrg = await VerificationReport.findOne({
    _id: reportA._id,
    organization: orgB._id,
  });
  assert.equal(crossOrg, null);

  const reportB = await VerificationReport.create({
    organization: orgB._id,
    article: articleB._id,
    triggeredBy: editorUser._id,
    articleSnapshotHash: "sha256:hash-beta-001",
  });
  assert.equal(reportB.article.toString(), articleB._id.toString());
  const orgBCount = await VerificationReport.countDocuments({
    organization: orgB._id,
  });
  assert.equal(orgBCount, 1);

  const reportIndexes = await VerificationReport.collection.indexes();
  assert.ok(
    reportIndexes.some(
      (idx) => idx.key.organization === 1 && idx.key.article === 1
    )
  );
  assert.ok(
    reportIndexes.some(
      (idx) =>
        idx.key.organization === 1 &&
        idx.key.jobStatus === 1 &&
        idx.key.lockUntil === 1
    )
  );
});

test("5. ArticleClaim and VerificationEvidence enforce provenance pairing, grounding immutability & field bounds", async () => {
  const report = await VerificationReport.create({
    organization: orgA._id,
    article: articleA._id,
    triggeredBy: editorUser._id,
    articleSnapshotHash: "sha256:hash-alpha-002",
  });

  for (const invalidClaim of [
    { report: report._id, article: articleA._id, claimText: "Valid claim text" },
    { organization: orgA._id, article: articleA._id, claimText: "Valid claim text" },
    { organization: orgA._id, report: report._id, claimText: "Valid claim text" },
    { organization: orgA._id, report: report._id, article: articleA._id },
    { organization: orgA._id, report: report._id, article: articleA._id, claimText: "No" },
    { organization: orgA._id, report: report._id, article: articleA._id, claimText: "Valid claim text", claimIndex: -1 },
    { organization: orgA._id, report: report._id, article: articleA._id, claimText: "Valid claim text", claimCategory: "rumor" },
    { organization: orgA._id, report: report._id, article: articleA._id, claimText: "Valid claim text", aiStatus: "verified" },
    { organization: orgA._id, report: report._id, article: articleA._id, claimText: "Valid claim text", humanStatus: "approved" },
    { organization: orgA._id, report: report._id, article: articleA._id, claimText: "Valid claim text", aiConfidence: -1 },
    { organization: orgA._id, report: report._id, article: articleA._id, claimText: "Valid claim text", aiConfidence: 101 },
  ]) {
    await assert.rejects(ArticleClaim.create(invalidClaim));
  }

  const claim = await ArticleClaim.create({
    organization: orgA._id,
    report: report._id,
    article: articleA._id,
    claimIndex: 0,
    claimText: "City planners approved a 14 km light rail corridor.",
    claimCategory: CLAIM_CATEGORIES.POLICY,
    sourceSentence:
      "City planners approved a 14 km light rail corridor scheduled for Q4.",
    aiStatus: CLAIM_AI_STATUSES.NOT_EVALUATED,
    humanStatus: CLAIM_HUMAN_STATUSES.PENDING,
  });

  assert.equal(claim.aiConfidence, null);
  assert.equal(claim.humanStatus, CLAIM_HUMAN_STATUSES.PENDING);

  const newsSource = await NewsSource.create({
    organization: orgA._id,
    name: "Official Transit Portal",
    feedUrl: "https://transit.example.org/rss.xml",
    createdBy: editorUser._id,
  });

  const collectedItem = await CollectedNews.create({
    organization: orgA._id,
    source: newsSource._id,
    headline: "Eastern Corridor Light Rail Gazette Release",
    originalUrl: "https://transit.example.org/notices/eastern-corridor",
    importMethod: "rss",
  });

  // Reject dangerous or non-HTTP URL schemes
  for (const unsafeUrl of ["javascript:alert(1)", "ftp://files.example.org/doc"]) {
    await assert.rejects(
      VerificationEvidence.create({
        organization: orgA._id,
        report: report._id,
        article: articleA._id,
        claim: claim._id,
        evidenceType: EVIDENCE_TYPES.EDITOR_SUPPLIED_URL,
        title: "Unsafe Payload",
        url: unsafeUrl,
      }),
      /HTTP\/HTTPS URL|http:\/\/ or https:\/\//i
    );
  }

  // Reject isGrounded: false and invalid httpStatus bounds
  await assert.rejects(
    VerificationEvidence.create({
      organization: orgA._id,
      report: report._id,
      article: articleA._id,
      claim: claim._id,
      evidenceType: EVIDENCE_TYPES.SOURCE_URL,
      title: "Fake Grounding",
      url: "https://transit.example.org/notices/eastern-corridor",
      isGrounded: false,
    }),
    /isGrounded/i
  );

  for (const badStatus of [99, 600]) {
    await assert.rejects(
      VerificationEvidence.create({
        organization: orgA._id,
        report: report._id,
        article: articleA._id,
        claim: claim._id,
        evidenceType: EVIDENCE_TYPES.SOURCE_URL,
        title: "Bad HTTP Status",
        url: "https://transit.example.org/notices/eastern-corridor",
        httpStatus: badStatus,
      })
    );
  }

  // Reject evidenceType / provenance mismatches & whitespace official_document_note
  for (const mismatch of [
    {
      evidenceType: EVIDENCE_TYPES.INTERNAL_COLLECTED_NEWS,
      title: "Missing collectedNews ref",
      url: "https://transit.example.org/notices/eastern-corridor",
    },
    {
      evidenceType: EVIDENCE_TYPES.INTERNAL_ARTICLE,
      title: "Missing referencedArticle ref",
      url: "https://transit.example.org/notices/eastern-corridor",
    },
    {
      evidenceType: EVIDENCE_TYPES.SOURCE_URL,
      title: "Missing source URL",
      collectedNews: collectedItem._id,
    },
    {
      evidenceType: EVIDENCE_TYPES.EDITOR_SUPPLIED_URL,
      title: "Missing editor URL",
      excerpt: "Only excerpt supplied",
    },
    {
      evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
      title: "Blank official document note",
      excerpt: "   ",
    },
  ]) {
    await assert.rejects(
      VerificationEvidence.create({
        organization: orgA._id,
        report: report._id,
        article: articleA._id,
        claim: claim._id,
        ...mismatch,
      })
    );
  }

  const officialDocEvidence = await VerificationEvidence.create({
    organization: orgA._id,
    report: report._id,
    article: articleA._id,
    claim: claim._id,
    evidenceType: EVIDENCE_TYPES.OFFICIAL_DOCUMENT_NOTE,
    title: "Gazette Order 2026-44",
    excerpt: "Municipal Gazette Order 2026-44 authorizes the 14 km transit line.",
    addedBy: editorUser._id,
  });
  assert.equal(officialDocEvidence.isGrounded, true);

  const evidence = await VerificationEvidence.create({
    organization: orgA._id,
    report: report._id,
    article: articleA._id,
    claim: claim._id,
    collectedNews: collectedItem._id,
    newsSource: newsSource._id,
    evidenceType: EVIDENCE_TYPES.INTERNAL_COLLECTED_NEWS,
    stance: EVIDENCE_STANCES.SUPPORTING,
    title: "Eastern Corridor Light Rail Gazette Release",
    url: "https://transit.example.org/notices/eastern-corridor",
    domain: "transit.example.org",
    excerpt: "Municipal board approved 14 km light rail expansion budget.",
    addedBy: editorUser._id,
  });

  // Confirm isGrounded update immutability across updateOne & findOneAndUpdate
  await VerificationEvidence.updateOne(
    { _id: evidence._id },
    { $set: { isGrounded: false } }
  );
  await VerificationEvidence.findOneAndUpdate(
    { _id: evidence._id },
    { $set: { isGrounded: false } }
  );
  const reloadedEvidence = await VerificationEvidence.findById(evidence._id);
  assert.equal(reloadedEvidence.isGrounded, true);
  assert.equal(evidence.toJSON().__v, undefined);

  claim.evidenceRefs.push(evidence._id, officialDocEvidence._id);
  await claim.save();
  assert.equal(claim.evidenceRefs.length, 2);
});

test("6. SourceCredibility enforces strict hostname validation, boundaries & per-organization isolation", async () => {
  const overlongLabel = `${"a".repeat(64)}.example.org`;
  const overlongHost = `${"a.".repeat(126)}example.org`;

  for (const malformedDomain of [
    "a..b.com",
    "-bad.com",
    "bad-.com",
    ".example.com",
    "example.com.",
    "localhost",
    "not_a_valid_domain",
    overlongLabel,
    overlongHost,
  ]) {
    await assert.rejects(
      SourceCredibility.create({
        organization: orgA._id,
        domain: malformedDomain,
      })
    );
  }

  for (const invalidCred of [
    { domain: "valid.example.org", tier: "verified_gold" },
    { domain: "valid.example.org", credibilityScore: -1 },
    { domain: "valid.example.org", credibilityScore: 101 },
    { organization: undefined, domain: "valid.example.org" },
  ]) {
    await assert.rejects(
      SourceCredibility.create({
        organization: orgA._id,
        ...invalidCred,
      })
    );
  }

  for (const validDomain of ["reuters.com", "sub.gov.in", "news-1.bbc.co.uk"]) {
    const validDoc = new SourceCredibility({
      organization: orgA._id,
      domain: validDomain,
    });
    await validDoc.validate();
  }

  const credA = await SourceCredibility.create({
    organization: orgA._id,
    domain: "civic-gazette.example.org",
    displayName: "Civic Gazette",
    tier: CREDIBILITY_TIERS.TRUSTED,
    credibilityScore: 88,
    reviewedBy: editorUser._id,
    reviewedAt: new Date(),
  });

  // Same domain in Organization B must succeed independently (strict tenant isolation)
  const credB = await SourceCredibility.create({
    organization: orgB._id,
    domain: "civic-gazette.example.org",
    displayName: "Civic Gazette (Org B)",
    tier: CREDIBILITY_TIERS.CAUTION,
    credibilityScore: 52,
  });

  assert.notEqual(credA._id.toString(), credB._id.toString());

  // Duplicate domain inside the same organization must fail with duplicate key error
  await assert.rejects(
    SourceCredibility.create({
      organization: orgA._id,
      domain: "CIVIC-GAZETTE.EXAMPLE.ORG",
      tier: CREDIBILITY_TIERS.PENDING,
    }),
    (err) => err?.code === 11000
  );
});

test("7. VerificationActivity enforces required fields, valid action enums, timestamps & tenant indexes", async () => {
  for (const invalidActivity of [
    { actor: editorUser._id, action: "report.started", summary: "Missing org" },
    { organization: orgA._id, action: "report.started", summary: "Missing actor" },
    { organization: orgA._id, actor: editorUser._id, summary: "Missing action" },
    { organization: orgA._id, actor: editorUser._id, action: "report.started" },
    { organization: orgA._id, actor: editorUser._id, action: "report.started", summary: "Ok" },
    {
      organization: orgA._id,
      actor: editorUser._id,
      action: "invalid.action",
      summary: "Should fail validation",
    },
  ]) {
    await assert.rejects(VerificationActivity.create(invalidActivity));
  }

  const report = await VerificationReport.findOne({ organization: orgA._id });
  const activity = await VerificationActivity.create({
    organization: orgA._id,
    report: report._id,
    article: articleA._id,
    actor: editorUser._id,
    action: VERIFICATION_ACTIVITY_ACTIONS[2],
    summary: "Verification check ran in deterministic mode (AI unconfigured).",
    details: { aiConfigured: false },
  });

  assert.equal(activity.action, "report.unavailable");
  assert.ok(activity.createdAt);
  assert.equal(activity.toJSON().__v, undefined);

  const activityIndexes = await VerificationActivity.collection.indexes();
  assert.ok(
    activityIndexes.some(
      (idx) => idx.key.organization === 1 && idx.key.article === 1
    )
  );
});
