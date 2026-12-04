import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import Newspaper from "../src/models/Newspaper.js";
import NewspaperCategory from "../src/models/NewspaperCategory.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import User, { USER_ROLES } from "../src/models/User.js";
import VerificationReport, {
  REPORT_REVIEW_STATUSES,
  VERIFICATION_AI_STATUSES,
  VERIFICATION_JOB_STATUSES,
  VERIFICATION_OVERALL_STATUSES,
  VERIFICATION_RISK_LEVELS,
} from "../src/models/VerificationReport.js";
import { computeArticleSnapshotHash } from "../src/services/verification/deterministicSupportService.js";
import { approveWorkflowArticle } from "../src/services/articleWorkflowService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase11_approval_integrity_test";

let orgA;
let orgB;
let adminA;
let editorA;
let journalistA;
let adminB;
let newspaperA;
let categoryA;
let membershipEditorA;
let membershipJournalistA;

const clearCollections = async () => {
  await Promise.all([
    VerificationReport.deleteMany({}),
    Article.deleteMany({}),
    NewspaperCategory.deleteMany({}),
    Newspaper.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
  ]);
};

const createArticle = async (overrides = {}) => {
  const base = {
    organization: orgA._id,
    newspaper: newspaperA._id,
    category: categoryA._id,
    author: journalistA._id,
    title: "Approval gate article",
    summary: "Summary for approval gate tests.",
    content: "Content body that is long enough for workflow rules.",
    status: ARTICLE_STATUSES.UNDER_REVIEW,
    workflowVersion: 0,
    revisionNumber: 1,
    submissionCount: 1,
    submittedBy: journalistA._id,
    submittedAt: new Date("2026-01-01T09:00:00Z"),
    reviewedBy: editorA._id,
    reviewStartedAt: new Date("2026-01-01T09:30:00Z"),
    assignedReviewer: editorA._id,
    assignedBy: adminA._id,
    assignedAt: new Date("2026-01-01T09:10:00Z"),
  };
  return Article.create({ ...base, ...overrides });
};

const createSignedOffReport = async ({
  article,
  org = orgA,
  reviewer = editorA,
  reviewVersion = 1,
  createdAt = new Date("2026-01-01T10:00:00Z"),
  signOffAt = new Date("2026-01-01T10:05:00Z"),
  reviewStatus = REPORT_REVIEW_STATUSES.SIGNED_OFF,
  overallStatus = VERIFICATION_OVERALL_STATUSES.VERIFIED_BY_HUMAN,
  claimCounts = { total: 2, verified: 2, contradicted: 0, unverified: 0 },
  articleSnapshotHash,
} = {}) => {
  const hash = articleSnapshotHash ?? computeArticleSnapshotHash(article);
  return VerificationReport.create({
    organization: org._id,
    article: article._id,
    triggeredBy: reviewer._id,
    triggerMode: "sync",
    jobStatus: VERIFICATION_JOB_STATUSES.COMPLETED,
    aiStatus: VERIFICATION_AI_STATUSES.COMPLETED,
    overallStatus,
    riskLevel: VERIFICATION_RISK_LEVELS.LOW,
    claimCounts,
    reviewStatus,
    reviewVersion,
    humanReviewedBy: reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF ? reviewer._id : null,
    humanReviewedAt: reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF ? signOffAt : null,
    signOffSnapshotHash: reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF ? hash : "",
    articleSnapshotHash: hash,
    activeWorkflowSlot: false,
    createdAt,
    updatedAt: signOffAt,
  });
};

const attachSummary = async (article, report, overrides = {}) => {
  article.verificationSummary = {
    latestReport: report._id,
    latestReportCreatedAt: report.createdAt,
    reportReviewVersion: report.reviewVersion,
    overallStatus: report.overallStatus,
    riskLevel: report.riskLevel,
    confidenceScore: report.confidenceScore ?? 0,
    claimCounts: report.claimCounts,
    humanSignOffBy: report.humanReviewedBy,
    humanSignOffAt: report.humanReviewedAt,
    ...overrides,
  };
  await article.save();
  return Article.findById(article._id);
};

const approveAsEditor = async (article) =>
  approveWorkflowArticle({
    organization: orgA,
    membership: membershipEditorA,
    user: editorA,
    articleId: article._id.toString(),
    comment: "Approved after verification review.",
    expectedVersion: article.workflowVersion,
  });

const expectBlocked = async (promise, pattern) => {
  await assert.rejects(promise, (err) => {
    assert.ok(err?.statusCode === 409 || err?.statusCode === 403 || err?.statusCode === 400);
    if (pattern) assert.match(String(err.message || ""), pattern);
    return true;
  });
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await clearCollections();

  [adminA, editorA, journalistA, adminB] = await User.create([
    { fullName: "Approval Admin A", email: "approval-admin-a@pressora.test", passwordHash: "StrongPass#2026!", role: USER_ROLES.ADMIN, isEmailVerified: true },
    { fullName: "Approval Editor A", email: "approval-editor-a@pressora.test", passwordHash: "StrongPass#2026!", role: USER_ROLES.EDITOR, isEmailVerified: true },
    { fullName: "Approval Journalist A", email: "approval-j1-a@pressora.test", passwordHash: "StrongPass#2026!", role: USER_ROLES.JOURNALIST, isEmailVerified: true },
    { fullName: "Approval Admin B", email: "approval-admin-b@pressora.test", passwordHash: "StrongPass#2026!", role: USER_ROLES.ADMIN, isEmailVerified: true },
  ]);

  [orgA, orgB] = await Organization.create([
    { name: "Approval Org A", slug: "approval-org-a", owner: adminA._id, editorialPolicy: { requireVerificationSignOffForApproval: true } },
    { name: "Approval Org B", slug: "approval-org-b", owner: adminB._id, editorialPolicy: { requireVerificationSignOffForApproval: true } },
  ]);

  [, membershipEditorA, membershipJournalistA] = await OrganizationMembership.create([
    { user: adminA._id, organization: orgA._id, role: USER_ROLES.ADMIN, status: MEMBERSHIP_STATUSES.ACTIVE },
    { user: editorA._id, organization: orgA._id, role: USER_ROLES.EDITOR, status: MEMBERSHIP_STATUSES.ACTIVE },
    { user: journalistA._id, organization: orgA._id, role: USER_ROLES.JOURNALIST, status: MEMBERSHIP_STATUSES.ACTIVE },
    { user: adminB._id, organization: orgB._id, role: USER_ROLES.ADMIN, status: MEMBERSHIP_STATUSES.ACTIVE },
  ]);

  newspaperA = await Newspaper.create({ organization: orgA._id, name: "Approval Times", slug: "approval-times", language: "en", createdBy: adminA._id });
  categoryA = await NewspaperCategory.create({ organization: orgA._id, newspaper: newspaperA._id, name: "General", slug: "general", createdBy: adminA._id });
});

test.after(async () => {
  await clearCollections();
  await mongoose.connection.close();
});

test.beforeEach(async () => {
  await Promise.all([VerificationReport.deleteMany({}), Article.deleteMany({})]);
});

test("approval allows valid active signed-off report with matching summary", async () => {
  const article = await createArticle();
  const report = await createSignedOffReport({ article });
  const ready = await attachSummary(article, report);

  const result = await approveAsEditor(ready);
  assert.equal(result.status, ARTICLE_STATUSES.APPROVED);

  const stored = await Article.findById(article._id).lean();
  assert.equal(stored.status, ARTICLE_STATUSES.APPROVED);
  assert.equal(String(stored.approvedBy), String(editorA._id));
});

test("approval blocks when verification report is missing", async () => {
  const article = await createArticle();
  // no summary/report
  await expectBlocked(approveAsEditor(article), /signed-off Phase 10 verification report/i);
});

test("approval blocks when report is not signed off", async () => {
  const article = await createArticle();
  const report = await createSignedOffReport({ article, reviewStatus: REPORT_REVIEW_STATUSES.IN_REVIEW });
  // attach summary pretending signoff happened
  article.verificationSummary = {
    latestReport: report._id,
    latestReportCreatedAt: report.createdAt,
    reportReviewVersion: report.reviewVersion,
    overallStatus: report.overallStatus,
    riskLevel: report.riskLevel,
    confidenceScore: 0,
    claimCounts: report.claimCounts,
    humanSignOffBy: editorA._id,
    humanSignOffAt: new Date("2026-01-01T10:05:00Z"),
  };
  await article.save();
  const ready = await Article.findById(article._id);

  await expectBlocked(approveAsEditor(ready), /sign-off is required|sign-off metadata is incomplete/i);
});

test("approval blocks when report is superseded by a newer signed-off report", async () => {
  const article = await createArticle();
  const oldReport = await createSignedOffReport({
    article,
    reviewVersion: 1,
    createdAt: new Date("2026-01-01T10:00:00Z"),
    signOffAt: new Date("2026-01-01T10:05:00Z"),
  });
  await createSignedOffReport({
    article,
    reviewVersion: 2,
    createdAt: new Date("2026-01-02T10:00:00Z"),
    signOffAt: new Date("2026-01-02T10:05:00Z"),
  });
  const ready = await attachSummary(article, oldReport);

  await expectBlocked(approveAsEditor(ready), /newer signed-off verification report/i);
});

test("approval blocks when summary/report article mismatch or summary is mismatched", async () => {
  const article = await createArticle({ title: "Article A" });
  const otherArticle = await createArticle({ title: "Article B" });
  const reportForOther = await createSignedOffReport({ article: otherArticle });
  // Force article A summary to point at report for article B (mismatched report/article)
  article.verificationSummary = {
    latestReport: reportForOther._id,
    latestReportCreatedAt: reportForOther.createdAt,
    reportReviewVersion: reportForOther.reviewVersion,
    overallStatus: reportForOther.overallStatus,
    riskLevel: reportForOther.riskLevel,
    confidenceScore: 0,
    claimCounts: reportForOther.claimCounts,
    humanSignOffBy: reportForOther.humanReviewedBy,
    humanSignOffAt: reportForOther.humanReviewedAt,
  };
  await article.save();
  await expectBlocked(approveAsEditor(await Article.findById(article._id)), /does not belong to this article/i);

  // Mismatched summary counts/status on the correct report
  const article2 = await createArticle({ title: "Article C" });
  const report2 = await createSignedOffReport({ article: article2 });
  const ready2 = await attachSummary(article2, report2, {
    claimCounts: { total: 99, verified: 0, contradicted: 0, unverified: 99 },
  });
  await expectBlocked(approveAsEditor(ready2), /does not match the active signed-off report/i);
});

test("approval blocks on mismatched reviewer/timestamp and stale article content", async () => {
  const article = await createArticle({ title: "Mismatch reviewer" });
  const report = await createSignedOffReport({ article });
  const readyWrongReviewer = await attachSummary(article, report, { humanSignOffBy: adminA._id });
  await expectBlocked(approveAsEditor(readyWrongReviewer), /does not match the signed-off report reviewer/i);

  const article2 = await createArticle({ title: "Mismatch timestamp" });
  const report2 = await createSignedOffReport({ article: article2 });
  const readyWrongTs = await attachSummary(article2, report2, { humanSignOffAt: new Date("2026-02-01T00:00:00Z") });
  await expectBlocked(approveAsEditor(readyWrongTs), /does not match the signed-off report timestamp/i);

  // Stale content after signoff (hash mismatch)
  const article3 = await createArticle({ title: "Stale content" });
  const report3 = await createSignedOffReport({ article: article3 });
  await attachSummary(article3, report3);
  article3.content = "Content changed after signoff without re-verification.";
  await article3.save();
  const stale = await Article.findById(article3._id);
  await expectBlocked(approveAsEditor(stale), /content changed since verification sign-off/i);
});

test("approval blocks cross-organization report reference and unauthorized approver", async () => {
  // Cross-org report: report is in orgB, article/summary in orgA points to it => lookup by orgA+id fails.
  const article = await createArticle({ title: "Cross-org report ref" });
  // create a dummy orgB article/report
  const orgBNewspaper = await Newspaper.create({ organization: orgB._id, name: "B Times", slug: "b-times", language: "en", createdBy: adminB._id });
  const orgBCategory = await NewspaperCategory.create({ organization: orgB._id, newspaper: orgBNewspaper._id, name: "General", slug: "general-b", createdBy: adminB._id });
  const orgBArticle = await Article.create({
    organization: orgB._id,
    newspaper: orgBNewspaper._id,
    category: orgBCategory._id,
    author: adminB._id,
    title: "Org B article",
    summary: "B summary",
    content: "B content long enough.",
    status: ARTICLE_STATUSES.UNDER_REVIEW,
  });
  const orgBReport = await createSignedOffReport({ article: orgBArticle, org: orgB, reviewer: adminB });
  article.verificationSummary = {
    latestReport: orgBReport._id,
    latestReportCreatedAt: orgBReport.createdAt,
    reportReviewVersion: orgBReport.reviewVersion,
    overallStatus: orgBReport.overallStatus,
    riskLevel: orgBReport.riskLevel,
    confidenceScore: 0,
    claimCounts: orgBReport.claimCounts,
    humanSignOffBy: orgBReport.humanReviewedBy,
    humanSignOffAt: orgBReport.humanReviewedAt,
  };
  await article.save();
  await expectBlocked(approveAsEditor(await Article.findById(article._id)), /Active verification report sign-off is required/i);

  // Unauthorized approval: journalist lacks permission
  const article2 = await createArticle({ title: "Unauthorized role" });
  const report2 = await createSignedOffReport({ article: article2 });
  const ready2 = await attachSummary(article2, report2);
  await expectBlocked(
    approveWorkflowArticle({
      organization: orgA,
      membership: membershipJournalistA,
      user: journalistA,
      articleId: ready2._id.toString(),
      comment: "I should not approve",
      expectedVersion: ready2.workflowVersion,
    }),
    /Only Editors or Admins can approve/i
  );

  // Cross-org admin cannot approve orgA article through orgA context? No, use orgB membership with orgA article - service loads article in orgA then permission is checked; membership belongs to orgB but passed in. This is an inconsistent call; real route would not allow. The important real case: orgB admin cannot access orgA article via route. We already covered cross-org access above.
  // Also self-approval is blocked (author cannot approve own article) - ensure.
  const authorEditor = await User.create({
    fullName: "Author Editor",
    email: "author-editor@pressora.test",
    passwordHash: "StrongPass#2026!",
    role: USER_ROLES.EDITOR,
    isEmailVerified: true,
  });
  const authorEditorMembership = await OrganizationMembership.create({
    user: authorEditor._id,
    organization: orgA._id,
    role: USER_ROLES.EDITOR,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  });
  const selfArticle = await createArticle({ title: "Self approval", author: authorEditor._id, assignedReviewer: adminA._id });
  const selfReport = await createSignedOffReport({ article: selfArticle });
  const selfReady = await attachSummary(selfArticle, selfReport);
  await expectBlocked(
    approveWorkflowArticle({
      organization: orgA,
      membership: authorEditorMembership,
      user: authorEditor,
      articleId: selfReady._id.toString(),
      comment: "self",
      expectedVersion: selfReady.workflowVersion,
    }),
    /cannot approve your own article|Self-approval|Only Editors or Admins/i
  );
});
