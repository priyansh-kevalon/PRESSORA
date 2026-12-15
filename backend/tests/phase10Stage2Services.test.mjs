import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import mongoose from "mongoose";
import env from "../src/config/env.js";
import { MEDIA_UPLOAD_DIR } from "../src/middlewares/uploadMiddleware.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import NewsSource, {
  SOURCE_RELIABILITY_RATINGS,
} from "../src/models/NewsSource.js";
import CollectedNews, {
  COLLECTED_VERIFICATION_STATUSES,
} from "../src/models/CollectedNews.js";
import VerificationReport from "../src/models/VerificationReport.js";
import VerificationEvidence, {
  EVIDENCE_STANCES,
  EVIDENCE_TYPES,
} from "../src/models/VerificationEvidence.js";
import SourceCredibility, {
  CREDIBILITY_TIERS,
} from "../src/models/SourceCredibility.js";
import VerificationActivity from "../src/models/VerificationActivity.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import {
  setUrlFetcherMocksForTesting,
  URL_FETCH_ERROR_CODES,
} from "../src/services/ai/urlFetcher.js";
import {
  attachExternalEvidenceUrl,
  attachOfficialDocumentNote,
  collectArticleEvidence,
  listArticleEvidence,
} from "../src/services/verification/evidenceCollectionService.js";
import {
  assessDomainCredibility,
  CREDIBILITY_SCORE_BASIS,
  listOrganizationCredibility,
  syncDomainCredibilityFromEvidence,
  updateSourceCredibilityAssessment,
} from "../src/services/verification/sourceCredibilityService.js";
import {
  inspectArticleMedia,
  inspectImageBufferMetadata,
} from "../src/services/verification/mediaVerificationService.js";
import {
  computeArticleSnapshotHash,
  getVerificationAiAvailability,
  runDeterministicVerificationSupport,
} from "../src/services/verification/deterministicSupportService.js";
import { assertVerificationArticleAccess } from "../src/services/verification/verificationAccessHelper.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase10_stage2_test";

// Synthetic binary image helpers (real format signatures + dimensions + optional EXIF chunk)
const buildMinimalPng = ({ width = 800, height = 600, includeExif = false } = {}) => {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // RGB
  const ihdrHeader = Buffer.alloc(8);
  ihdrHeader.writeUInt32BE(13, 0);
  ihdrHeader.write("IHDR", 4, 4, "ascii");
  const ihdrCrc = Buffer.alloc(4);

  const chunks = [sig, ihdrHeader, ihdrData, ihdrCrc];

  if (includeExif) {
    const exifPayload = Buffer.from("Exif\0\0MM", "ascii");
    const exifHeader = Buffer.alloc(8);
    exifHeader.writeUInt32BE(exifPayload.length, 0);
    exifHeader.write("eXIf", 4, 4, "ascii");
    chunks.push(exifHeader, exifPayload, Buffer.alloc(4));
  }

  // Pad safely above 1KB so size warning only triggers when explicitly testing small files
  const textPayload = Buffer.alloc(1100, 0x41);
  const textHeader = Buffer.alloc(8);
  textHeader.writeUInt32BE(textPayload.length, 0);
  textHeader.write(includeExif ? "tEXt" : "IDAT", 4, 4, "ascii");
  chunks.push(textHeader, textPayload, Buffer.alloc(4));

  return Buffer.concat(chunks);
};

const buildMinimalJpeg = ({
  width = 640,
  height = 480,
  includeExif = true,
  padBytes = 1100,
} = {}) => {
  const parts = [Buffer.from([0xff, 0xd8])];

  if (includeExif) {
    const exifBody = Buffer.from("Exif\0\0II*\0", "ascii");
    const app1 = Buffer.alloc(4 + exifBody.length);
    app1[0] = 0xff;
    app1[1] = 0xe1;
    app1.writeUInt16BE(2 + exifBody.length, 2);
    exifBody.copy(app1, 4);
    parts.push(app1);
  }

  const sof0 = Buffer.from([
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x01, 0x01, 0x11,
    0x00,
  ]);
  sof0.writeUInt16BE(height, 5);
  sof0.writeUInt16BE(width, 7);
  parts.push(sof0);

  if (padBytes > 0) {
    const com = Buffer.alloc(4 + padBytes, 0x20);
    com[0] = 0xff;
    com[1] = 0xfe;
    com.writeUInt16BE(2 + padBytes, 2);
    parts.push(com);
  }

  parts.push(Buffer.from([0xff, 0xd9]));
  return Buffer.concat(parts);
};

const buildMinimalWebp = ({ width = 1024, height = 768, includeExif = false } = {}) => {
  const vp8lBody = Buffer.alloc(5);
  const packed = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  vp8lBody[0] = 0x2f;
  vp8lBody.writeUInt32LE(packed >>> 0, 1);

  const chunks = [Buffer.from("VP8L", "ascii")];
  const vp8lLen = Buffer.alloc(4);
  vp8lLen.writeUInt32LE(vp8lBody.length, 0);
  chunks.push(vp8lLen, vp8lBody, Buffer.from([0x00])); // 1 byte padding for even chunk length

  if (includeExif) {
    const exifLen = Buffer.alloc(4);
    exifLen.writeUInt32LE(6, 0);
    chunks.push(Buffer.from("EXIF", "ascii"), exifLen, Buffer.from("Exif\0\0", "ascii"));
  }

  const payload = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, 4, "ascii");
  header.writeUInt32LE(payload.length + 4, 4);
  header.write("WEBP", 8, 4, "ascii");
  return Buffer.concat([header, payload]);
};

let orgA;
let orgB;
let adminA;
let editorA;
let editorB;
let journalist1;
let journalist2;
let articleDraftJ1;
let articleApprovedJ1;
let articleDraftJ2;
let articleOrgB;
let reportA;
const createdTempFiles = [];

const resetDatabase = async () => {
  await Promise.all([
    VerificationActivity.deleteMany({}),
    EditorialActivity.deleteMany({}),
    VerificationEvidence.deleteMany({}),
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

  [adminA, editorA, editorB, journalist1, journalist2] = await User.create([
    {
      fullName: "Stage2 Admin Alpha",
      email: "stage2-admin-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    },
    {
      fullName: "Stage2 Editor Alpha",
      email: "stage2-editor-a@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
    {
      fullName: "Stage2 Editor Beta",
      email: "stage2-editor-b@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    },
    {
      fullName: "Stage2 Journalist One",
      email: "stage2-j1@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
    {
      fullName: "Stage2 Journalist Two",
      email: "stage2-j2@pressora.test",
      passwordHash: "StrongPass#2026!",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    },
  ]);

  orgA = await Organization.create({
    name: "Stage2 Herald Alpha",
    slug: "stage2-herald-alpha",
    owner: editorA._id,
  });
  orgB = await Organization.create({
    name: "Stage2 Gazette Beta",
    slug: "stage2-gazette-beta",
    owner: editorB._id,
  });

  [articleDraftJ1, articleApprovedJ1, articleDraftJ2, articleOrgB] =
    await Article.create([
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "National Rail Electrification Targets 2027 Corridor Milestone",
        summary:
          "Ministry engineers confirmed 140 km of overhead rail electrification across northern corridors.",
        content:
          "Rail officials reported 140 km electrification completion and new locomotive trials.",
        status: ARTICLE_STATUSES.DRAFT,
        sourceInfo: {
          url: "https://rail-ministry.pressora-test.org/releases/corridor-2027",
          attribution: "Ministry of Railways Release",
        },
        featuredImage: {
          url: "https://media.pressora-test.org/photos/rail-corridor.png",
          caption: "Electrified rail overhead gantry line. Photo: Rail Press Pool",
          altText: "Electrified northern rail corridor",
        },
      },
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "Approved Story Protected From Journalist Re-Run",
        summary: "Locked editorial draft approved for print.",
        content: "Approved content should not be runnable by journalists.",
        status: ARTICLE_STATUSES.APPROVED,
      },
      {
        organization: orgA._id,
        author: journalist2._id,
        title: "Municipal Water Board Schedules Summer Reservoir Audit",
        summary: "Water reservoir engineering audit.",
        content: "Inspection begins next quarter.",
        status: ARTICLE_STATUSES.DRAFT,
      },
      {
        organization: orgB._id,
        author: editorB._id,
        title: "Beta Harbor Freight Throughput Quarterly Update",
        summary: "Beta org story isolated from Alpha.",
        content: "Container volumes increased steadily.",
        status: ARTICLE_STATUSES.DRAFT,
      },
    ]);

  reportA = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });
});

test.afterEach(() => {
  setUrlFetcherMocksForTesting({ fetchFn: null, dnsLookupFn: null });
});

test.after(async () => {
  for (const filePath of createdTempFiles) {
    await fs.unlink(filePath).catch(() => {});
  }
  await resetDatabase();
  await mongoose.disconnect();
});

test("1. Evidence Collection gathers internal org corpus cleanly & rejects cross-org leakage", async () => {
  const sourceA = await NewsSource.create({
    organization: orgA._id,
    name: "Rail Ministry Feed",
    websiteUrl: "https://rail-ministry.pressora-test.org",
    feedUrl: "https://rail-ministry.pressora-test.org/rss.xml",
    reliabilityRating: SOURCE_RELIABILITY_RATINGS.PENDING,
    createdBy: editorA._id,
  });

  await CollectedNews.create([
    {
      organization: orgA._id,
      source: sourceA._id,
      headline: "National Rail Electrification Targets 2027 Corridor Update",
      excerpt: "Ministry engineers confirmed 140 km overhead electrification across northern corridors.",
      originalUrl: "https://rail-ministry.pressora-test.org/releases/north-line",
      verificationStatus: COLLECTED_VERIFICATION_STATUSES.VERIFIED,
    },
    {
      organization: orgA._id,
      source: sourceA._id,
      headline: "Rejected Rumour On National Rail Electrification Budget",
      excerpt: "National Rail Electrification unverified rumour rejected by desk.",
      originalUrl: "https://rumour.pressora-test.org/fake",
      verificationStatus: COLLECTED_VERIFICATION_STATUSES.REJECTED,
    },
    {
      organization: orgB._id,
      headline: "National Rail Electrification Targets 2027 Corridor Secret Beta",
      excerpt: "Same headline in Org B must never appear in Org A evidence.",
      originalUrl: "https://beta-only.pressora-test.org/rail",
      verificationStatus: COLLECTED_VERIFICATION_STATUSES.VERIFIED,
    },
  ]);

  // Configure public DNS + HTML mock for sourceInfo.url
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(
        "<html><head><title>Corridor 2027 Notice</title><meta name='description' content='Official corridor electrification completion announcement.' /></head><body><p>140 km complete.</p></body></html>",
        { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }
      ),
  });

  const result = await collectArticleEvidence({
    organizationId: orgA._id,
    reportId: reportA._id,
    articleId: articleDraftJ1._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
    officialNotes: [
      {
        title: "Gazette Order 2027-RL",
        excerpt: "Official cabinet approval notice for northern corridor electrification.",
        stance: EVIDENCE_STANCES.SUPPORTING,
      },
    ],
  });

  assert.equal(result.counts.internal, 1);
  assert.equal(result.counts.external, 1);
  assert.equal(result.counts.officialNotes, 1);
  assert.equal(result.counts.inaccessible, 0);
  assert.ok(
    result.collectedEvidence.every(
      (ev) => ev.organization.toString() === orgA._id.toString() && ev.isGrounded === true
    )
  );
  assert.equal(
    result.collectedEvidence.some((ev) => ev.url.includes("beta-only")),
    false
  );
  assert.equal(
    result.collectedEvidence.some((ev) => ev.url.includes("rumour")),
    false
  );

  // Cross-org access from Org B Editor must fail with 404
  await assert.rejects(
    listArticleEvidence({
      organizationId: orgB._id,
      articleId: articleDraftJ1._id,
      userId: editorB._id,
      membershipRole: USER_ROLES.EDITOR,
    }),
    (err) => err.statusCode === 404
  );

  // Org A list works for owning journalist and Editor
  const listA = await listArticleEvidence({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    reportId: reportA._id,
  });
  assert.equal(listA.length, 3);

  // Cross-org article access to Org B article from Org A fails
  await assert.rejects(
    listArticleEvidence({
      organizationId: orgA._id,
      articleId: articleOrgB._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
    }),
    (err) => err.statusCode === 404
  );
});

test("2. External evidence enforces SSRF, redirect, timeout, paywall, size & max URL limits", async () => {
  const freshReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });

  // Block loopback & metadata IP directly
  for (const unsafe of [
    "http://127.0.0.1/secret",
    "http://169.254.169.254/latest/meta-data",
    "http://localhost:5000/api/health",
    "http://user:pass@public.example.org/page",
  ]) {
    await assert.rejects(
      attachExternalEvidenceUrl({
        organizationId: orgA._id,
        reportId: freshReport._id,
        articleId: articleDraftJ1._id,
        userId: editorA._id,
        membershipRole: USER_ROLES.EDITOR,
        rawUrl: unsafe,
      }),
      (err) => err.statusCode === 400
    );
  }

  // DNS resolving to private 10.x IP
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "10.0.0.25", family: 4 }],
  });
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: freshReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://internal-rebind.pressora-test.org/doc",
    }),
    /restricted private/i
  );

  // Redirect to private IP blocked
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async (hostname) =>
      hostname === "public.pressora-test.org"
        ? [{ address: "93.184.216.34", family: 4 }]
        : [{ address: "192.168.1.50", family: 4 }],
    fetchFn: async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://192.168.1.50/admin" },
      }),
  });
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: freshReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://public.pressora-test.org/redir",
    }),
    /private|loopback/i
  );

  // Timeout maps to 504
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    },
  });
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: freshReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://slow.pressora-test.org/release",
    }),
    (err) => err.statusCode === 504
  );

  // Oversized response > 256KB rejected
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response("x".repeat(300 * 1024), {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
  });
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: freshReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://huge.pressora-test.org/page",
    }),
    /exceeds maximum fetch size/i
  );

  // Paywalled text rejected rather than scraped
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(
        "<html><body>Subscribe to continue reading this exclusive article.</body></html>",
        { status: 200, headers: { "content-type": "text/html" } }
      ),
  });
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: freshReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://paywall.pressora-test.org/story",
    }),
    /paywalled/i
  );

  // Exceeding env.verification.maxEvidenceUrls rejected cleanly
  const tooManyUrls = Array.from(
    { length: env.verification.maxEvidenceUrls + 1 },
    (_, idx) => `https://ref-${idx}.pressora-test.org/article`
  );
  await assert.rejects(
    collectArticleEvidence({
      organizationId: orgA._id,
      reportId: freshReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      editorUrls: tooManyUrls,
    }),
    (err) => err.statusCode === 400
  );

  // Unreachable sourceInfo.url during collectArticleEvidence records inaccessibleUrls honestly (treatedAsVerified: false)
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () => new Response("Not Found", { status: 404 }),
  });
  const batchResult = await collectArticleEvidence({
    organizationId: orgA._id,
    reportId: freshReport._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
  });
  assert.equal(batchResult.inaccessibleUrls.length, 1);
  assert.equal(batchResult.inaccessibleUrls[0].treatedAsVerified, false);
});

test("3. Source Credibility anti-conflation: stance does not alter trust; NewsSource audits, overrides & isolation apply", async () => {
  // 1) Missing domain history returns transparent neutral baseline (50)
  const unknownEval = await assessDomainCredibility({
    organizationId: orgA._id,
    domainOrUrl: "https://unknown-outlet.pressora-test.org/post/1",
  });
  assert.equal(unknownEval.domain, "unknown-outlet.pressora-test.org");
  assert.equal(unknownEval.tier, CREDIBILITY_TIERS.PENDING);
  assert.equal(unknownEval.credibilityScore, 50);
  assert.equal(unknownEval.scoreBasis, CREDIBILITY_SCORE_BASIS.BASELINE_DEFAULT);
  assert.equal(unknownEval.isBaselineOnly, true);
  assert.equal(unknownEval.evidenceAffectsTrust, false);

  // 2) Three unreviewed SUPPORTING evidence records CANNOT promote unreviewed domain to TRUSTED
  for (const n of [1, 2, 3]) {
    await VerificationEvidence.create({
      organization: orgA._id,
      report: reportA._id,
      article: articleDraftJ1._id,
      evidenceType: EVIDENCE_TYPES.EDITOR_SUPPLIED_URL,
      stance: EVIDENCE_STANCES.SUPPORTING,
      title: `Unreviewed Supporting Item ${n}`,
      url: `https://emerging-wire.pressora-test.org/story-${n}`,
      domain: "emerging-wire.pressora-test.org",
      addedBy: journalist1._id,
    });
  }
  const threeSupportingSync = await syncDomainCredibilityFromEvidence({
    organizationId: orgA._id,
    domainOrUrl: "emerging-wire.pressora-test.org",
  });
  assert.equal(threeSupportingSync.record.tier, CREDIBILITY_TIERS.PENDING);
  assert.equal(threeSupportingSync.record.credibilityScore, 50);
  assert.equal(
    threeSupportingSync.scoreBasis,
    CREDIBILITY_SCORE_BASIS.BASELINE_DEFAULT
  );
  assert.equal(threeSupportingSync.evidenceAffectsTrust, false);
  // Usage stats still track stance counts neutrally
  assert.equal(threeSupportingSync.record.supportedEvidenceCount, 3);
  assert.equal(threeSupportingSync.record.contradictedEvidenceCount, 0);
  assert.equal(threeSupportingSync.record.totalEvaluatedCount, 3);

  // 3) Verified NewsSource follows trusted path; CONTRADICTING evidence CANNOT penalize it
  await NewsSource.create({
    organization: orgA._id,
    name: "Verified Civic Gazette",
    websiteUrl: "https://verified-gazette.pressora-test.org",
    feedUrl: "https://verified-gazette.pressora-test.org/rss.xml",
    reliabilityRating: SOURCE_RELIABILITY_RATINGS.TRUSTED,
    verifiedBy: editorA._id,
    verifiedAt: new Date(),
    successCount: 12,
    failureCount: 0,
    createdBy: editorA._id,
  });

  for (const n of [1, 2, 3]) {
    await VerificationEvidence.create({
      organization: orgA._id,
      report: reportA._id,
      article: articleDraftJ1._id,
      evidenceType: EVIDENCE_TYPES.SOURCE_URL,
      stance: EVIDENCE_STANCES.CONTRADICTING,
      title: `Authoritative Contradiction ${n}`,
      url: `https://verified-gazette.pressora-test.org/fact-${n}`,
      domain: "verified-gazette.pressora-test.org",
      addedBy: editorA._id,
    });
  }
  const verifiedContradictingEval = await assessDomainCredibility({
    organizationId: orgA._id,
    domainOrUrl: "verified-gazette.pressora-test.org",
  });
  assert.equal(verifiedContradictingEval.tier, CREDIBILITY_TIERS.TRUSTED);
  assert.equal(verifiedContradictingEval.credibilityScore, 80);
  assert.equal(
    verifiedContradictingEval.scoreBasis,
    CREDIBILITY_SCORE_BASIS.SOURCE_AUDIT
  );
  assert.equal(verifiedContradictingEval.evidenceStats.contradicting, 3);

  // 4) Unverified NewsSource marked "trusted" without verifiedBy/verifiedAt stays PENDING
  await NewsSource.create({
    organization: orgA._id,
    name: "Unverified Self-Labeled Source",
    websiteUrl: "https://self-labeled.pressora-test.org",
    feedUrl: "https://self-labeled.pressora-test.org/rss.xml",
    reliabilityRating: SOURCE_RELIABILITY_RATINGS.TRUSTED,
    verifiedBy: null,
    verifiedAt: null,
    createdBy: editorA._id,
  });
  const unverifiedTrustedEval = await assessDomainCredibility({
    organizationId: orgA._id,
    domainOrUrl: "self-labeled.pressora-test.org",
  });
  assert.equal(unverifiedTrustedEval.tier, CREDIBILITY_TIERS.PENDING);
  assert.equal(unverifiedTrustedEval.credibilityScore, 60);

  // 5) NewsSource failureCount >= 3 and failureCount > successCount applies -15 penalty
  await NewsSource.create({
    organization: orgA._id,
    name: "Flaky Pending Wire",
    websiteUrl: "https://flaky-wire.pressora-test.org",
    feedUrl: "https://flaky-wire.pressora-test.org/rss.xml",
    reliabilityRating: SOURCE_RELIABILITY_RATINGS.PENDING,
    successCount: 1,
    failureCount: 4,
    createdBy: editorA._id,
  });
  const flakyEval = await assessDomainCredibility({
    organizationId: orgA._id,
    domainOrUrl: "flaky-wire.pressora-test.org",
  });
  assert.equal(flakyEval.credibilityScore, 35);
  assert.equal(flakyEval.tier, CREDIBILITY_TIERS.CAUTION);

  // 6) Org B remains isolated from Org A's NewsSource/credibility records
  const orgBCheck = await assessDomainCredibility({
    organizationId: orgB._id,
    domainOrUrl: "verified-gazette.pressora-test.org",
  });
  assert.equal(orgBCheck.tier, CREDIBILITY_TIERS.PENDING);
  assert.equal(orgBCheck.credibilityScore, 50);
  assert.equal(
    orgBCheck.scoreBasis,
    CREDIBILITY_SCORE_BASIS.BASELINE_DEFAULT
  );
  assert.equal(orgBCheck.isBaselineOnly, true);

  // 7) Journalist CANNOT override source credibility (403); Editor/Admin CAN, and override survives sync
  await assert.rejects(
    updateSourceCredibilityAssessment({
      organizationId: orgA._id,
      userId: journalist1._id,
      membershipRole: USER_ROLES.JOURNALIST,
      domain: "emerging-wire.pressora-test.org",
      tier: CREDIBILITY_TIERS.UNRELIABLE,
      credibilityScore: 10,
    }),
    (err) => err.statusCode === 403
  );

  const edited = await updateSourceCredibilityAssessment({
    organizationId: orgA._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    domain: "emerging-wire.pressora-test.org",
    tier: CREDIBILITY_TIERS.CAUTION,
    credibilityScore: 55,
    editorialAssessmentNotes: "Requires secondary confirmation.",
  });
  assert.equal(edited.tier, CREDIBILITY_TIERS.CAUTION);
  assert.equal(edited.credibilityScore, 55);

  // Later evidence sync MUST update neutral counts without overwriting tier/score
  await VerificationEvidence.create({
    organization: orgA._id,
    report: reportA._id,
    article: articleDraftJ1._id,
    evidenceType: EVIDENCE_TYPES.EDITOR_SUPPLIED_URL,
    stance: EVIDENCE_STANCES.CONTRADICTING,
    title: "Later Contradiction On Overridden Domain",
    url: "https://emerging-wire.pressora-test.org/story-4",
    domain: "emerging-wire.pressora-test.org",
    addedBy: editorA._id,
  });
  const postOverrideSync = await syncDomainCredibilityFromEvidence({
    organizationId: orgA._id,
    domainOrUrl: "emerging-wire.pressora-test.org",
  });
  assert.equal(postOverrideSync.record.tier, CREDIBILITY_TIERS.CAUTION);
  assert.equal(postOverrideSync.record.credibilityScore, 55);
  assert.equal(
    postOverrideSync.scoreBasis,
    CREDIBILITY_SCORE_BASIS.EDITORIAL_OVERRIDE
  );
  assert.equal(postOverrideSync.record.contradictedEvidenceCount, 1);

  const listResult = await listOrganizationCredibility({
    organizationId: orgA._id,
    tier: CREDIBILITY_TIERS.CAUTION,
  });
  assert.ok(
    listResult.items.some((item) => item.domain === "emerging-wire.pressora-test.org")
  );
  assert.ok(
    (await VerificationActivity.countDocuments({
      organization: orgA._id,
      action: "credibility.updated",
    })) >= 1
  );
});

test("4. Media Verification validates dimensions, EXIF, MIME, mismatches & distinguishes human review", async () => {
  // Binary parser sanity across PNG, JPEG, WEBP
  const pngWithExif = buildMinimalPng({ width: 1200, height: 800, includeExif: true });
  const pngNoExif = buildMinimalPng({ width: 800, height: 600, includeExif: false });
  const jpgWithExif = buildMinimalJpeg({ width: 1024, height: 768, includeExif: true });
  const webpWithExif = buildMinimalWebp({ width: 1400, height: 900, includeExif: true });

  assert.deepEqual(inspectImageBufferMetadata(pngWithExif), {
    format: "png",
    width: 1200,
    height: 800,
    exifAvailable: true,
  });
  assert.deepEqual(inspectImageBufferMetadata(jpgWithExif), {
    format: "jpg",
    width: 1024,
    height: 768,
    exifAvailable: true,
  });
  assert.deepEqual(inspectImageBufferMetadata(webpWithExif), {
    format: "webp",
    width: 1400,
    height: 900,
    exifAvailable: true,
  });

  // 4a. Remote valid PNG missing EXIF warns clearly without claiming manipulation
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(pngNoExif, {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
  });
  const missingExifRes = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    reportId: reportA._id,
  });
  assert.equal(missingExifRes.exifAvailable, false);
  assert.equal(missingExifRes.metadataCannotProveAuthenticity, true);
  assert.equal(missingExifRes.reverseImageSearchPerformed, false);
  assert.equal(missingExifRes.requiresHumanVerification, true);
  assert.deepEqual(missingExifRes.dimensions, { width: 800, height: 600 });
  assert.ok(
    missingExifRes.warnings.some((w) => /no exif metadata detected/i.test(w))
  );

  // 4b. Extension vs binary MIME mismatch (.png URL returning JPEG bytes)
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(jpgWithExif, {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
  });
  const mismatchRes = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    mediaUrlOverride: "https://media.pressora-test.org/photo.png",
  });
  assert.equal(mismatchRes.extensionConsistent, false);
  assert.equal(mismatchRes.detectedFormat, "jpg");
  assert.ok(mismatchRes.warnings.some((w) => /does not match/i.test(w)));

  // 4c. Invalid MIME (SVG/HTML) rejected gracefully as FAILED media inspection
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response("<svg></svg>", {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
      }),
  });
  const invalidMimeRes = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    mediaUrlOverride: "https://media.pressora-test.org/vector.svg",
  });
  assert.equal(invalidMimeRes.status, "failed");
  assert.equal(invalidMimeRes.urlReachable, false);

  // 4d. Oversized Content-Length > 2MB fails safely
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(pngWithExif, {
        status: 200,
        headers: {
          "content-type": "image/png",
          "content-length": String(3 * 1024 * 1024),
        },
      }),
  });
  const oversizedMediaRes = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    mediaUrlOverride: "https://media.pressora-test.org/huge.png",
  });
  assert.equal(oversizedMediaRes.status, "failed");

  // 4e. Local uploaded media in MEDIA_UPLOAD_DIR succeeds, path traversal fails safely
  await fs.mkdir(MEDIA_UPLOAD_DIR, { recursive: true });
  const localUuid = `${crypto.randomUUID()}.png`;
  const localFile = path.join(MEDIA_UPLOAD_DIR, localUuid);
  createdTempFiles.push(localFile);
  await fs.writeFile(localFile, pngWithExif);

  const localRes = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    mediaUrlOverride: `/api/media/files/${localUuid}`,
  });
  assert.equal(localRes.status, "checked");
  assert.equal(localRes.exifAvailable, true);
  assert.deepEqual(localRes.dimensions, { width: 1200, height: 800 });

  const traversalRes = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    mediaUrlOverride: "/api/media/files/../../package.json",
  });
  assert.equal(traversalRes.status, "failed");
});

test("5. Journalist ownership, editable status enforcement & honest AI unavailability support", async () => {
  // Journalist 1 CANNOT access Journalist 2's article verification (403)
  await assert.rejects(
    runDeterministicVerificationSupport({
      organizationId: orgA._id,
      articleId: articleDraftJ2._id,
      userId: journalist1._id,
      membershipRole: USER_ROLES.JOURNALIST,
    }),
    (err) => err.statusCode === 403
  );

  // Journalist 1 CANNOT run checks on their own APPROVED article (403)
  const approvedReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleApprovedJ1._id,
    triggeredBy: editorA._id,
    articleSnapshotHash: computeArticleSnapshotHash(articleApprovedJ1),
  });
  await assert.rejects(
    attachOfficialDocumentNote({
      organizationId: orgA._id,
      reportId: approvedReport._id,
      articleId: articleApprovedJ1._id,
      userId: journalist1._id,
      membershipRole: USER_ROLES.JOURNALIST,
      title: "Late Official Note",
      excerpt: "Cannot attach run-mode evidence to approved copy as journalist.",
    }),
    (err) => err.statusCode === 403
  );

  // Journalist CAN still view verification support on their own approved article
  const viewApproved = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleApprovedJ1._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
  });
  assert.equal(viewApproved.hasFeaturedImage, false);

  // Journalist 1 CAN run checks on their own CHANGES_REQUESTED article,
  // while UNDER_REVIEW, APPROVED, REJECTED, and PUBLISHED remain forbidden (403)
  const [crArticle, urArticle, rejArticle, pubArticle] = await Article.create([
    {
      organization: orgA._id,
      author: journalist1._id,
      title: "Journalist Changes Requested Draft For Verification",
      summary: "Summary ready for re-verification.",
      content: "Updated copy addressing reviewer feedback.",
      status: ARTICLE_STATUSES.CHANGES_REQUESTED,
    },
    {
      organization: orgA._id,
      author: journalist1._id,
      title: "Journalist Under Review Locked Verification",
      summary: "Under review summary.",
      content: "Locked under review body.",
      status: ARTICLE_STATUSES.UNDER_REVIEW,
    },
    {
      organization: orgA._id,
      author: journalist1._id,
      title: "Journalist Rejected Locked Verification",
      summary: "Rejected summary.",
      content: "Locked rejected body.",
      status: ARTICLE_STATUSES.REJECTED,
    },
    {
      organization: orgA._id,
      author: journalist1._id,
      title: "Journalist Published Locked Verification",
      summary: "Published summary.",
      content: "Locked published body.",
      status: ARTICLE_STATUSES.PUBLISHED,
    },
  ]);

  const allowedCr = await assertVerificationArticleAccess({
    organizationId: orgA._id,
    articleId: crArticle._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
    action: "run",
  });
  assert.equal(allowedCr.status, ARTICLE_STATUSES.CHANGES_REQUESTED);

  for (const lockedArt of [urArticle, rejArticle, pubArticle]) {
    await assert.rejects(
      assertVerificationArticleAccess({
        organizationId: orgA._id,
        articleId: lockedArt._id,
        userId: journalist1._id,
        membershipRole: USER_ROLES.JOURNALIST,
        action: "run",
      }),
      (err) => err.statusCode === 403
    );
  }

  // AI unavailability reporting never fabricates scores or auto-approves articles
  const prevProvider = process.env.AI_PROVIDER;
  const prevKey = process.env.AI_API_KEY;
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;

  try {
    const aiAvail = getVerificationAiAvailability();
    assert.equal(aiAvail.aiConfigured, false);
    assert.equal(aiAvail.aiStatus, "unavailable");
    assert.equal(aiAvail.advisoryOnly, true);

    const beforeContent = articleDraftJ1.content;
    const preflight = await runDeterministicVerificationSupport({
      organizationId: orgA._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
    });

    assert.equal(preflight.aiAvailability.aiStatus, "unavailable");
    assert.equal(preflight.advisoryPolicy.aiConfidenceScore, null);
    assert.equal(preflight.advisoryPolicy.autoApproveOrPublishAllowed, false);
    assert.equal(preflight.advisoryPolicy.requiresHumanEditorialReview, true);

    const reloadedArticle = await Article.findById(articleDraftJ1._id);
    assert.equal(reloadedArticle.content, beforeContent);
    assert.equal(reloadedArticle.status, ARTICLE_STATUSES.DRAFT);
  } finally {
    if (prevProvider !== undefined) process.env.AI_PROVIDER = prevProvider;
    if (prevKey !== undefined) process.env.AI_API_KEY = prevKey;
  }
});

test("6. Evidence deduplication, redirect canonicalization, quota exclusion & internal corpus hygiene", async () => {
  const dedupReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: editorA._id,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });

  // Peer Draft & Rejected articles with matching topic MUST NOT appear in internal corpus;
  // Approved article DOES appear; same-author Draft is clearly marked unverified context.
  const [peerDraft, ownRejected, approvedRef, ownDraftContext] =
    await Article.create([
      {
        organization: orgA._id,
        author: journalist2._id,
        title: "National Rail Electrification Targets Peer Unapproved Draft",
        summary: "Peer unapproved draft about 140 km rail electrification.",
        content: "Unverified peer draft body.",
        status: ARTICLE_STATUSES.DRAFT,
      },
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "National Rail Electrification Targets Rejected Copy",
        summary: "Rejected rail electrification story.",
        content: "Rejected article must never corroborate.",
        status: ARTICLE_STATUSES.REJECTED,
      },
      {
        organization: orgA._id,
        author: editorA._id,
        title: "National Rail Electrification Targets Approved Policy Brief",
        summary: "Approved editorial brief covering 140 km rail electrification.",
        content: "Approved content.",
        status: ARTICLE_STATUSES.APPROVED,
      },
      {
        organization: orgA._id,
        author: journalist1._id,
        title: "National Rail Electrification Targets Working Notes Draft",
        summary: "Same-author working draft covering rail electrification.",
        content: "Same-author draft notes.",
        status: ARTICLE_STATUSES.DRAFT,
      },
    ]);

  // Duplicate URLs, redirect-converged duplicates, and concurrent submissions
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async (targetUrl) => {
      if (targetUrl.includes("alias-redirect")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://wire.pressora-test.org/canonical-story" },
        });
      }
      return new Response(
        `<html><head><title>Reference ${targetUrl}</title></head><body><p>Grounded excerpt for ${targetUrl}</p></body></html>`,
        { status: 200, headers: { "content-type": "text/html" } }
      );
    },
  });

  const batchWithCorpus = await collectArticleEvidence({
    organizationId: orgA._id,
    reportId: dedupReport._id,
    articleId: articleDraftJ1._id,
    userId: journalist1._id,
    membershipRole: USER_ROLES.JOURNALIST,
  });

  const internalArticleRefs = batchWithCorpus.collectedEvidence
    .filter((ev) => ev.evidenceType === EVIDENCE_TYPES.INTERNAL_ARTICLE)
    .map((ev) => ({
      refId: ev.referencedArticle?.toString(),
      excerpt: ev.excerpt,
    }));

  assert.equal(
    internalArticleRefs.some((r) => r.refId === peerDraft._id.toString()),
    false
  );
  assert.equal(
    internalArticleRefs.some((r) => r.refId === ownRejected._id.toString()),
    false
  );
  assert.equal(
    internalArticleRefs.some((r) => r.refId === approvedRef._id.toString()),
    true
  );
  const sameAuthorRef = internalArticleRefs.find(
    (r) => r.refId === ownDraftContext._id.toString()
  );
  assert.ok(sameAuthorRef);
  assert.match(sameAuthorRef.excerpt, /Unpublished Same-Author Draft Context — Unverified/i);

  // Dedup test on external URLs up to quota (already 1 URL from sourceInfo.url -> fill remaining slots)
  const firstCanonical = await attachExternalEvidenceUrl({
    organizationId: orgA._id,
    reportId: dedupReport._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    rawUrl: "https://wire.pressora-test.org/canonical-story",
  });
  assert.equal(firstCanonical.deduplicated, false);

  // Repeated exact URL + redirected alias URL + concurrent race must ALL reuse firstCanonical without burning quota
  const [dupDirect, dupRedirect, concurrentA, concurrentB] = await Promise.all([
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: dedupReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://wire.pressora-test.org/canonical-story",
    }),
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: dedupReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://wire.pressora-test.org/alias-redirect",
    }),
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: dedupReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://wire.pressora-test.org/concurrent-unique",
    }),
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: dedupReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://wire.pressora-test.org/concurrent-unique",
    }),
  ]);

  assert.equal(dupDirect.deduplicated, true);
  assert.equal(dupDirect.evidence._id.toString(), firstCanonical.evidence._id.toString());
  assert.equal(dupRedirect.deduplicated, true);
  assert.equal(dupRedirect.evidence._id.toString(), firstCanonical.evidence._id.toString());
  assert.equal(concurrentA.evidence._id.toString(), concurrentB.evidence._id.toString());

  // Fill remaining external slots up to maxEvidenceUrls, confirm duplicate still succeeds after cap, and new URL rejects
  let currentUrlCount = await VerificationEvidence.countDocuments({
    organization: orgA._id,
    report: dedupReport._id,
    evidenceType: {
      $in: [EVIDENCE_TYPES.SOURCE_URL, EVIDENCE_TYPES.EDITOR_SUPPLIED_URL],
    },
  });
  let slotIdx = 0;
  while (currentUrlCount < env.verification.maxEvidenceUrls) {
    slotIdx += 1;
    await attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: dedupReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: `https://wire.pressora-test.org/slot-${slotIdx}`,
    });
    currentUrlCount += 1;
  }

  // Re-attaching duplicate at full quota MUST succeed cleanly
  const dupAtCap = await attachExternalEvidenceUrl({
    organizationId: orgA._id,
    reportId: dedupReport._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    rawUrl: "https://wire.pressora-test.org/alias-redirect",
  });
  assert.equal(dupAtCap.deduplicated, true);

  // Attaching another distinct URL beyond cap MUST fail with 400
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: dedupReport._id,
      articleId: articleDraftJ1._id,
      userId: editorA._id,
      membershipRole: USER_ROLES.EDITOR,
      rawUrl: "https://wire.pressora-test.org/over-quota",
    }),
    (err) => err.statusCode === 400
  );
});

test("7. Security & media edge cases: redirect hop limit, streaming >2MB image, tiny pixel, Admin RBAC & typed SSRF codes", async () => {
  const secReport = await VerificationReport.create({
    organization: orgA._id,
    article: articleDraftJ1._id,
    triggeredBy: adminA._id,
    articleSnapshotHash: computeArticleSnapshotHash(articleDraftJ1),
  });

  // 1) Typed SSRF error codes on direct attach & strict rejection in collectArticleEvidence
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: secReport._id,
      articleId: articleDraftJ1._id,
      userId: adminA._id,
      membershipRole: USER_ROLES.ADMIN,
      rawUrl: "http://127.0.0.1/internal",
    }),
    (err) =>
      err.statusCode === 400 &&
      err.errorCode === URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED
  );

  await assert.rejects(
    collectArticleEvidence({
      organizationId: orgA._id,
      reportId: secReport._id,
      articleId: articleDraftJ1._id,
      userId: adminA._id,
      membershipRole: USER_ROLES.ADMIN,
      editorUrls: ["ftp://unsafe.pressora-test.org/doc"],
    }),
    (err) =>
      err.statusCode === 400 &&
      err.errorCode === URL_FETCH_ERROR_CODES.UNSAFE_PROTOCOL
  );

  // 2) Three consecutive redirects exceed MAX_REDIRECTS=2 -> REDIRECT_LIMIT_EXCEEDED
  let hopCounter = 0;
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () => {
      hopCounter += 1;
      return new Response(null, {
        status: 302,
        headers: { location: `https://hop.pressora-test.org/step-${hopCounter}` },
      });
    },
  });
  await assert.rejects(
    attachExternalEvidenceUrl({
      organizationId: orgA._id,
      reportId: secReport._id,
      articleId: articleDraftJ1._id,
      userId: adminA._id,
      membershipRole: USER_ROLES.ADMIN,
      rawUrl: "https://hop.pressora-test.org/start",
    }),
    (err) =>
      err.statusCode === 400 &&
      err.errorCode === URL_FETCH_ERROR_CODES.REDIRECT_LIMIT_EXCEEDED
  );

  // 3) External image streaming beyond 2MB WITHOUT Content-Length rejected cleanly
  const oversizedStream = new ReadableStream({
    start(controller) {
      const chunk = Buffer.alloc(600 * 1024, 0x41);
      for (let i = 0; i < 4; i += 1) {
        controller.enqueue(chunk); // 2.4 MB total
      }
      controller.close();
    },
  });
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(oversizedStream, {
        status: 200,
        headers: { "content-type": "image/png" }, // intentionally NO content-length
      }),
  });
  const streamOversizeMedia = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: adminA._id,
    membershipRole: USER_ROLES.ADMIN,
    mediaUrlOverride: "https://media.pressora-test.org/streamed-huge.png",
  });
  assert.equal(streamOversizeMedia.status, "failed");
  assert.equal(streamOversizeMedia.urlReachable, false);
  assert.ok(
    streamOversizeMedia.warnings.some((w) => /exceeds maximum fetch size/i.test(w))
  );

  // 4) Tiny 16x16px (< 1KB) tracking pixel PNG triggers both size & dimension warnings
  const tinySig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const tinyIhdrLen = Buffer.from([0x00, 0x00, 0x00, 0x0d]);
  const tinyIhdrType = Buffer.from("IHDR", "ascii");
  const tinyIhdrData = Buffer.alloc(13);
  tinyIhdrData.writeUInt32BE(16, 0);
  tinyIhdrData.writeUInt32BE(16, 4);
  const tinyPng = Buffer.concat([
    tinySig,
    tinyIhdrLen,
    tinyIhdrType,
    tinyIhdrData,
    Buffer.alloc(4),
  ]);

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(tinyPng, {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
  });
  const tinyMediaRes = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ1._id,
    userId: editorA._id,
    membershipRole: USER_ROLES.EDITOR,
    mediaUrlOverride: "https://media.pressora-test.org/pixel.png",
  });
  assert.equal(tinyMediaRes.status, "warnings");
  assert.deepEqual(tinyMediaRes.dimensions, { width: 16, height: 16 });
  assert.ok(tinyMediaRes.warnings.some((w) => /under 1 KB/i.test(w)));
  assert.ok(tinyMediaRes.warnings.some((w) => /16x16/i.test(w)));

  // 5) Admin permissions cleanly authorized for credibility update & cross-author inspection
  const adminCredUpdate = await updateSourceCredibilityAssessment({
    organizationId: orgA._id,
    userId: adminA._id,
    membershipRole: USER_ROLES.ADMIN,
    domain: "admin-audited.pressora-test.org",
    tier: CREDIBILITY_TIERS.TRUSTED,
    credibilityScore: 90,
  });
  assert.equal(adminCredUpdate.tier, CREDIBILITY_TIERS.TRUSTED);

  const adminCrossAuthorView = await inspectArticleMedia({
    organizationId: orgA._id,
    articleId: articleDraftJ2._id,
    userId: adminA._id,
    membershipRole: USER_ROLES.ADMIN,
  });
  assert.equal(adminCrossAuthorView.hasFeaturedImage, false);
});
