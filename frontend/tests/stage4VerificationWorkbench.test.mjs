import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer as createViteServer } from "vite";

import { DASHBOARD_NAV_GROUPS } from "../src/data/dashboardNavData.js";
import { createVerificationApi } from "../src/services/verificationApiFactory.js";
import { PERMISSIONS, hasRolePermission } from "../src/utils/permissions.js";
import {
  buildDecisionPayload,
  buildEvidenceReviewPayload,
  buildOverviewMetrics,
  extractConflictRefreshState,
  filterReportClaims,
  groupEvidenceByStance,
  isSafeHttpUrl,
  isWorkspaceReportCurrent,
  resolveFilteredClaimSelection,
  resolveReviewerDisplayName,
} from "../src/utils/verificationHelpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let viteServer;
let RouterComponent;

const renderWithRouter = (element, initialEntry = "/dashboard/verification/reports/rep-1") =>
  renderToStaticMarkup(
    React.createElement(RouterComponent, { initialEntries: [initialEntry] }, element)
  );

test.before(async () => {
  viteServer = await createViteServer({
    root: frontendRoot,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: {
        "react-router-dom": path.join(
          frontendRoot,
          "node_modules/react-router-dom/dist/index.mjs"
        ),
        "react-router": path.join(
          frontendRoot,
          "node_modules/react-router/dist/development/index.mjs"
        ),
      },
    },
    ssr: { noExternal: ["react-router-dom", "react-router"] },
  });
  const rr = await viteServer.ssrLoadModule("react-router-dom");
  RouterComponent = rr.MemoryRouter;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("1. Role permissions enforce Admin/Editor review & sign-off authority vs Journalist read-only boundary", () => {
  assert.equal(hasRolePermission("Admin", PERMISSIONS.VERIFICATION_VIEW), true);
  assert.equal(hasRolePermission("Admin", PERMISSIONS.VERIFICATION_RUN), true);
  assert.equal(hasRolePermission("Admin", PERMISSIONS.VERIFICATION_REVIEW), true);
  assert.equal(hasRolePermission("Admin", PERMISSIONS.VERIFICATION_SIGNOFF), true);

  assert.equal(hasRolePermission("Editor", PERMISSIONS.VERIFICATION_VIEW), true);
  assert.equal(hasRolePermission("Editor", PERMISSIONS.VERIFICATION_RUN), true);
  assert.equal(hasRolePermission("Editor", PERMISSIONS.VERIFICATION_REVIEW), true);
  assert.equal(hasRolePermission("Editor", PERMISSIONS.VERIFICATION_SIGNOFF), true);

  assert.equal(hasRolePermission("Journalist", PERMISSIONS.VERIFICATION_VIEW), true);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.VERIFICATION_RUN), true);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.VERIFICATION_REVIEW), false);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.VERIFICATION_SIGNOFF), false);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.VERIFICATION_OVERRIDE), false);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.VERIFICATION_CLAIM_VERIFY), false);
});

test("2. API factory sends exact Stage 4 backend endpoints, parameters & optimistic concurrency payloads", async () => {
  const calls = [];
  const mockClient = {
    get: async (url, config) => {
      calls.push({ method: "GET", url, config });
      return { data: {} };
    },
    post: async (url, data, config) => {
      calls.push({ method: "POST", url, data, config });
      return { data: {} };
    },
    patch: async (url, data, config) => {
      calls.push({ method: "PATCH", url, data, config });
      return { data: {} };
    },
  };

  const api = createVerificationApi(mockClient);

  await api.listVerificationReports({ status: "completed", riskLevel: "high", page: 2, limit: 15 });
  await api.runArticleVerification("art-1", { triggerMode: "sync", editorUrls: ["https://gov.example/doc"] });
  await api.submitClaimReview("rep-1", "claim-1", { decision: "verified", notes: "Matched filing", expectedVersion: 0 });
  await api.updateClaimReview("rep-1", "claim-1", { decision: "disputed", reason: "Second filing differs", expectedVersion: 1 });
  await api.reviewReportEvidence("rep-1", "ev-1", { status: "rejected", reason: "Broken mirror", expectedVersion: 0 });
  await api.requestAdditionalEvidence("rep-1", { summary: "Need signed council minutes", claimIds: ["claim-1"] });
  await api.resolveAdditionalEvidenceRequest("rep-1", "req-1");
  await api.markReportReadyForSignOff("rep-1", { expectedVersion: 3 });
  await api.signOffVerificationReport("rep-1", {
    notes: "Cleared by desk",
    acknowledgeLimitations: true,
    acknowledgeUnresolvedRisks: true,
    expectedVersion: 4,
  });
  await api.listReportActivities("rep-1", { limit: 75 });

  assert.equal(calls[0].url, "/verification/reports");
  assert.deepEqual(calls[0].config.params, { status: "completed", riskLevel: "high", page: 2, limit: 15 });

  assert.equal(calls[1].url, "/verification/articles/art-1/run");
  assert.equal(calls[1].data.triggerMode, "sync");
  assert.deepEqual(calls[1].data.editorUrls, ["https://gov.example/doc"]);

  assert.equal(calls[2].method, "POST");
  assert.equal(calls[2].url, "/verification/reports/rep-1/claims/claim-1/review");
  assert.equal(calls[2].data.expectedVersion, 0);

  assert.equal(calls[3].method, "PATCH");
  assert.equal(calls[3].data.reason, "Second filing differs");
  assert.equal(calls[3].data.expectedVersion, 1);

  assert.equal(calls[4].method, "PATCH");
  assert.equal(calls[4].url, "/verification/reports/rep-1/evidence/ev-1/review");
  assert.equal(calls[4].data.status, "rejected");

  assert.equal(calls[5].url, "/verification/reports/rep-1/additional-evidence");
  assert.deepEqual(calls[5].data.claimIds, ["claim-1"]);

  assert.equal(calls[6].method, "PATCH");
  assert.equal(calls[6].url, "/verification/reports/rep-1/additional-evidence/req-1/resolve");

  assert.equal(calls[7].url, "/verification/reports/rep-1/ready-for-signoff");
  assert.equal(calls[7].data.expectedVersion, 3);

  assert.equal(calls[8].url, "/verification/reports/rep-1/sign-off");
  assert.equal(calls[8].data.acknowledgeLimitations, true);
  assert.equal(calls[8].data.acknowledgeUnresolvedRisks, true);
  assert.equal(calls[8].data.expectedVersion, 4);

  assert.equal(calls[9].url, "/verification/reports/rep-1/activities");
  assert.equal(calls[9].config.params.limit, 75);

  const serviceSrc = fs.readFileSync(
    path.join(frontendRoot, "src/services/verificationService.js"),
    "utf8"
  );
  assert.match(serviceSrc, /authApiClient/);
});

test("3. Domain helpers validate human decisions, reject reasons, HTTP 409 conflicts, XSS URLs & honest metrics", () => {
  const initial = buildDecisionPayload({
    claim: { humanStatus: "pending", reviewVersion: 0 },
    decision: "verified",
    notes: "Primary budget table verified",
  });
  assert.equal(initial.valid, true);
  assert.equal(initial.isUpdate, false);
  assert.equal(initial.payload.expectedVersion, 0);

  const missingUpdateReason = buildDecisionPayload({
    claim: { humanStatus: "verified", reviewVersion: 1 },
    decision: "disputed",
    reason: "ab",
  });
  assert.equal(missingUpdateReason.valid, false);
  assert.match(missingUpdateReason.error, /explicit reason/i);

  const validUpdate = buildDecisionPayload({
    claim: { humanStatus: "verified", reviewVersion: 1 },
    decision: "disputed",
    reason: "Treasury revised Q3 annex",
  });
  assert.equal(validUpdate.valid, true);
  assert.equal(validUpdate.isUpdate, true);
  assert.equal(validUpdate.payload.expectedVersion, 1);

  const badRejectEvidence = buildEvidenceReviewPayload({
    evidence: { humanReviewStatus: "pending", humanReviewVersion: 0 },
    status: "rejected",
    reason: "",
  });
  assert.equal(badRejectEvidence.valid, false);

  const okAcceptEvidence = buildEvidenceReviewPayload({
    evidence: { humanReviewStatus: "pending", humanReviewVersion: 0 },
    status: "accepted",
  });
  assert.equal(okAcceptEvidence.valid, true);

  const conflictState = extractConflictRefreshState(
    { statusCode: 409, message: "Version mismatch" },
    "claim"
  );
  assert.equal(conflictState.isConflict, true);
  assert.equal(conflictState.message, "Version mismatch");

  assert.equal(isSafeHttpUrl("https://pressora.org/doc"), true);
  assert.equal(isSafeHttpUrl("http://archive.example/file"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("data:text/html,<script>alert(1)</script>"), false);

  const sampleReports = [
    { _id: "r1", jobStatus: "completed", reviewStatus: "signed_off", riskLevel: "low" },
    { _id: "r2", jobStatus: "completed", reviewStatus: "ready_for_signoff", riskLevel: "medium" },
    { _id: "r3", jobStatus: "partial", reviewStatus: "signoff_invalidated", riskLevel: "high", conflictAlerts: [{ severity: "high" }] },
    { _id: "r4", jobStatus: "queued", reviewStatus: "not_started", riskLevel: "critical" },
  ];
  const sampleClaimsMap = new Map([
    [
      "r1",
      [
        { humanStatus: "verified", assessmentConflictWithHuman: false },
        { humanStatus: "partially_verified", assessmentConflictWithHuman: true },
      ],
    ],
    [
      "r2",
      [
        { humanStatus: "false", assessmentConflictWithHuman: true },
        { humanStatus: "disputed", assessmentConflictWithHuman: false },
        { humanStatus: "unable_to_verify", assessmentConflictWithHuman: false },
      ],
    ],
  ]);

  const metrics = buildOverviewMetrics({
    reports: sampleReports,
    totalReportsFromPagination: 12,
    sampledClaimsByReportId: sampleClaimsMap,
  });

  assert.equal(metrics.totalReports, 12);
  assert.equal(metrics.isPartialReportWindow, true);
  assert.equal(metrics.completedVerifications, 2);
  assert.equal(metrics.pendingHumanReviews, 1);
  assert.equal(metrics.awaitingSignOff, 1);
  assert.equal(metrics.signedOffReports, 1);
  assert.equal(metrics.invalidatedSignOffs, 1);
  assert.equal(metrics.claimStats.verified, 1);
  assert.equal(metrics.claimStats.partially_verified, 1);
  assert.equal(metrics.claimStats.false, 1);
  assert.equal(metrics.claimStats.disputed, 1);
  assert.equal(metrics.claimStats.unable_to_verify, 1);
  assert.equal(metrics.claimStats.disagreements, 2);
  assert.equal(metrics.claimBreakdownComplete, false);
  assert.equal(metrics.highRiskAlerts.length, 2);

  const filtered = filterReportClaims(
    [
      { claimText: "Budget $24M approved", humanStatus: "verified", assessmentConflictWithHuman: true },
      { claimText: "Station opens May", humanStatus: "pending", assessmentConflictWithHuman: false },
    ],
    { disagreementsOnly: true, search: "24M" }
  );
  assert.equal(filtered.length, 1);

  const grouped = groupEvidenceByStance([
    { _id: "1", stance: "supporting" },
    { _id: "2", stance: "contradicting" },
    { _id: "3", stance: "neutral_context" },
  ]);
  assert.equal(grouped.supporting.length, 1);
  assert.equal(grouped.contradicting.length, 1);
  assert.equal(grouped.neutral_context.length, 1);
});

test("4. VerificationOverviewSection renders 12 live KPIs, alerts, queue, timeline & honest scope disclosure", async () => {
  const { default: VerificationOverviewSection } = await viteServer.ssrLoadModule(
    "/src/components/verification/VerificationOverviewSection.jsx"
  );

  const reports = [
    {
      _id: "rep-1",
      jobStatus: "completed",
      reviewStatus: "signoff_invalidated",
      riskLevel: "high",
      article: { title: "City Transit Bond Report", section: "Metro" },
      conflictAlerts: [{ severity: "high", description: "Conflicting bond amount" }],
      createdAt: "2026-12-03T08:00:00Z",
    },
  ];

  const metrics = buildOverviewMetrics({
    reports,
    totalReportsFromPagination: 1,
    sampledClaimsByReportId: new Map([
      [
        "rep-1",
        [
          { humanStatus: "verified", assessmentConflictWithHuman: false },
          { humanStatus: "false", assessmentConflictWithHuman: true },
        ],
      ],
    ]),
  });

  const html = renderWithRouter(
    React.createElement(VerificationOverviewSection, {
      metrics,
      reports,
      activities: [
        {
          _id: "act-1",
          action: "report.signoff_invalidated",
          summary: "Previous sign-off invalidated after article edit.",
          actor: { fullName: "Chief Editor" },
          createdAt: "2026-12-03T09:00:00Z",
        },
      ],
      isJournalist: false,
    }),
    "/dashboard/verification"
  );

  assert.match(html, /Total Reports/);
  assert.match(html, /Completed Verifications/);
  assert.match(html, /Pending Human Reviews/);
  assert.match(html, /Verified Claims/);
  assert.match(html, /Partially Verified Claims/);
  assert.match(html, /False Claims/);
  assert.match(html, /Disputed Claims/);
  assert.match(html, /Unable-to-Verify Claims/);
  assert.match(html, /AI-Human Disagreements/);
  assert.match(html, /Awaiting Sign-off/);
  assert.match(html, /Signed-off Reports/);
  assert.match(html, /Invalidated Sign-offs/);
  assert.match(html, /City Transit Bond Report/);
  assert.match(html, /Previous sign-off invalidated after article edit/);
});

test("5. VerificationReportsTable renders responsive desktop table + mobile cards, filters & empty state", async () => {
  const { default: VerificationReportsTable } = await viteServer.ssrLoadModule(
    "/src/components/verification/VerificationReportsTable.jsx"
  );

  const filledHtml = renderWithRouter(
    React.createElement(VerificationReportsTable, {
      reports: [
        {
          _id: "rep-10",
          article: { title: "Water Tariff Audit", section: "Civic" },
          triggeredBy: { fullName: "Editor Alpha" },
          jobStatus: "partial",
          aiStatus: "unavailable",
          reviewStatus: "in_review",
          riskLevel: "medium",
          claimCounts: { verified: 2, contradicted: 1, total: 4 },
          completedAt: "2026-12-03T10:00:00Z",
        },
      ],
      pagination: { total: 1, page: 1, limit: 15, totalPages: 1 },
      onFilterChange: () => {},
      onPageChange: () => {},
    }),
    "/dashboard/verification/reports"
  );

  assert.match(filledHtml, /Water Tariff Audit/);
  assert.match(filledHtml, /hidden overflow-x-auto md:block/);
  assert.match(filledHtml, /space-y-3 md:hidden/);
  assert.match(filledHtml, /Partial/);
  assert.match(filledHtml, /AI Unavailable/);
  assert.match(filledHtml, /In Review/);

  const emptyHtml = renderWithRouter(
    React.createElement(VerificationReportsTable, {
      reports: [],
      pagination: { total: 0, page: 1, limit: 15, totalPages: 1 },
      onFilterChange: () => {},
    }),
    "/dashboard/verification/reports"
  );
  assert.match(emptyHtml, /No verification reports match this view/);
});

test("6. ClaimsReviewSection enforces role-based controls, advisory labels, history & explicit update reason", async () => {
  const { default: ClaimsReviewSection } = await viteServer.ssrLoadModule(
    "/src/components/verification/ClaimsReviewSection.jsx"
  );

  const report = { _id: "rep-1", jobStatus: "completed" };
  const claims = [
    {
      _id: "claim-1",
      claimIndex: 0,
      claimText: "Municipal council passed a $24M transit bond.",
      sourceSentence: "The council passed a $24M transit bond yesterday.",
      claimCategory: "statistic",
      importance: "high",
      aiStatus: "contradicted",
      aiConfidence: 68,
      aiRationale: "Draft memo listed $18M earlier.",
      missingInformation: ["Final signed council resolution"],
      supportingEvidenceRefs: ["ev-1"],
      contradictingEvidenceRefs: ["ev-2"],
      humanStatus: "verified",
      humanNotes: "Verified against signed gazette PDF.",
      verifiedBy: { fullName: "Senior Editor" },
      verifiedAt: "2026-12-03T10:00:00Z",
      reviewVersion: 2,
      assessmentConflictWithHuman: true,
      humanDecisionHistory: [
        {
          decision: "verified",
          previousDecision: "pending",
          notes: "Matched gazette.",
          reviewedBy: { fullName: "Senior Editor" },
          reviewedAt: "2026-12-03T10:00:00Z",
          reviewVersion: 1,
        },
      ],
    },
    {
      _id: "claim-2",
      claimIndex: 1,
      claimText: "Electric bus depot upgrades commence Q1 2027.",
      sourceSentence: "Depot upgrades start Q1 2027.",
      claimCategory: "event",
      importance: "medium",
      aiStatus: "supported",
      aiConfidence: 82,
      aiRationale: "Matches transit authority tender timeline.",
      missingInformation: [],
      supportingEvidenceRefs: [],
      contradictingEvidenceRefs: [],
      humanStatus: "pending",
      reviewVersion: 0,
      assessmentConflictWithHuman: false,
      humanDecisionHistory: [],
    },
  ];
  const evidence = [
    { _id: "ev-1", title: "City Gazette PDF", stance: "supporting", humanReviewStatus: "accepted", domain: "city.gov" },
    { _id: "ev-2", title: "Draft Budget Memo", stance: "contradicting", humanReviewStatus: "rejected", domain: "city.gov" },
  ];

  const deepLinkedHtml = renderWithRouter(
    React.createElement(ClaimsReviewSection, {
      report,
      claims,
      evidence,
      canReview: true,
    }),
    "/dashboard/verification/reports/rep-1/claims?claimId=claim-2"
  );
  assert.match(deepLinkedHtml, /Claim #2<\/span>/);
  assert.match(deepLinkedHtml, /Submit Human Decision/);

  const editorHtml = renderWithRouter(
    React.createElement(ClaimsReviewSection, {
      report,
      claims,
      evidence,
      canReview: true,
    })
  );

  assert.match(editorHtml, /Municipal council passed a \$24M transit bond\./);
  assert.match(editorHtml, /AI Advisory Assessment \(Non-Authoritative\)/);
  assert.match(editorHtml, /Final signed council resolution/);
  assert.match(editorHtml, /Explicit Reason for Updating Decision/);
  assert.match(editorHtml, /Update Human Decision/);
  assert.match(editorHtml, /Partially Verified/);
  assert.match(editorHtml, /Unable to Verify/);
  assert.match(editorHtml, /Decision History \(1\)/);

  const journalistHtml = renderWithRouter(
    React.createElement(ClaimsReviewSection, {
      report,
      claims,
      evidence,
      canReview: false,
    })
  );

  assert.match(journalistHtml, /Read-only mode/);
  assert.doesNotMatch(journalistHtml, /Update Human Decision/);
  assert.doesNotMatch(journalistHtml, /Submit Human Decision/);
});

test("7. EvidenceReviewSection separates stances, prevents XSS hrefs, preserves provenance & enforces Journalist read-only", async () => {
  const { default: EvidenceReviewSection } = await viteServer.ssrLoadModule(
    "/src/components/verification/EvidenceReviewSection.jsx"
  );

  const report = { _id: "rep-1", jobStatus: "completed" };
  const evidence = [
    {
      _id: "ev-1",
      title: "Official Treasury Bulletin",
      stance: "supporting",
      evidenceType: "source_url",
      url: "https://treasury.gov/bulletin-2026",
      domain: "treasury.gov",
      excerpt: "Verified bond issuance of $24 million.",
      isGrounded: true,
      httpStatus: 200,
      similarityScore: 88,
      credibilitySnapshot: { tier: "trusted", score: 92 },
      humanReviewStatus: "accepted",
      humanReviewedBy: { fullName: "Desk Editor" },
      humanReviewedAt: "2026-12-03T10:05:00Z",
      humanReviewVersion: 1,
    },
    {
      _id: "ev-xss",
      title: "Unsafe Scheme Item",
      stance: "supporting",
      evidenceType: "editor_supplied_url",
      url: "javascript:alert('xss')",
      domain: "malicious.test",
      isGrounded: true,
      humanReviewStatus: "pending",
      humanReviewVersion: 0,
    },
  ];

  const editorHtml = renderWithRouter(
    React.createElement(EvidenceReviewSection, {
      report,
      evidence,
      canReview: true,
    })
  );

  assert.match(editorHtml, /Accepted evidence is not conclusive proof and never automatically marks any claim verified/);
  assert.match(editorHtml, /Supporting \(2\)/);
  assert.match(editorHtml, /Contradicting \(0\)/);
  assert.match(editorHtml, /Neutral Context \(0\)/);
  assert.match(editorHtml, /https:\/\/treasury\.gov\/bulletin-2026/);
  assert.doesNotMatch(editorHtml, /href="javascript:/);
  assert.match(editorHtml, /Needs More Review/);

  const journalistHtml = renderWithRouter(
    React.createElement(EvidenceReviewSection, {
      report,
      evidence,
      canReview: false,
    })
  );

  assert.doesNotMatch(journalistHtml, /Confirm Reject/);
  assert.doesNotMatch(journalistHtml, />Accept</);
});

test("8. Disagreements, Additional Evidence Requests, Editorial Sign-off & History Timeline honor blockers & RBAC", async () => {
  const [
    { default: DisagreementsSection },
    { default: AdditionalEvidenceRequestsSection },
    { default: EditorialReviewSignOffSection },
    { default: SignOffHistoryTimelineSection },
    { VerificationErrorState, VerificationToast, WorkbenchSkeleton },
  ] = await Promise.all([
    viteServer.ssrLoadModule("/src/components/verification/DisagreementsSection.jsx"),
    viteServer.ssrLoadModule("/src/components/verification/AdditionalEvidenceRequestsSection.jsx"),
    viteServer.ssrLoadModule("/src/components/verification/EditorialReviewSignOffSection.jsx"),
    viteServer.ssrLoadModule("/src/components/verification/SignOffHistoryTimelineSection.jsx"),
    viteServer.ssrLoadModule("/src/components/verification/VerificationFeedbackUI.jsx"),
  ]);

  const report = {
    _id: "rep-99",
    jobStatus: "partial",
    reviewStatus: "additional_evidence_requested",
    reviewVersion: 5,
    additionalEvidenceRequests: [
      {
        _id: "req-1",
        summary: "Provide certified county auditor ledger PDF.",
        claimIds: ["c-1"],
        requestedAt: "2026-12-03T09:00:00Z",
        resolved: false,
      },
    ],
    conflictAlerts: [{ severity: "high", description: "Source dates conflict" }],
    editorialReviewNotes: [{ note: "Waiting on city clerk call.", addedAt: "2026-12-03T09:10:00Z" }],
    signOffHistory: [
      {
        signedOffAt: "2026-12-03T08:00:00Z",
        snapshotHash: "sha256:abcdef1234567890",
        acknowledgedLimitations: true,
        acknowledgedUnverifiedClaims: false,
        invalidatedAt: "2026-12-03T08:30:00Z",
        invalidationReason: "Retried after updated copy",
      },
    ],
  };

  const claims = [
    {
      _id: "c-1",
      claimIndex: 0,
      claimText: "Audited balance was $12.4M.",
      aiStatus: "contradicted",
      humanStatus: "verified",
      assessmentConflictWithHuman: true,
      humanNotes: "Confirmed by auditor statement.",
      supportingEvidenceRefs: [],
      contradictingEvidenceRefs: [],
      humanDecisionHistory: [],
    },
  ];

  const disagreementHtml = renderWithRouter(
    React.createElement(DisagreementsSection, { report, claims, evidence: [] })
  );
  assert.match(disagreementHtml, /AI vs\. Human Disagreement\(s\) Recorded/);
  assert.match(disagreementHtml, /Open in Claims Workbench/);

  const reqEditorHtml = renderWithRouter(
    React.createElement(AdditionalEvidenceRequestsSection, {
      report,
      claims,
      canReview: true,
    })
  );
  assert.match(reqEditorHtml, /Sign-off Blocked \(1 Open Request\)/);
  assert.match(reqEditorHtml, /Mark Resolved/);

  const reqJournalistHtml = renderWithRouter(
    React.createElement(AdditionalEvidenceRequestsSection, {
      report,
      claims,
      canReview: false,
    })
  );
  assert.doesNotMatch(reqJournalistHtml, /Mark Resolved/);

  const eligibilityWithBlockers = {
    eligible: false,
    articleSnapshotStale: true,
    alreadySignedOff: false,
    requiresUnresolvedRisksAcknowledgement: true,
    blockers: [
      { code: "OPEN_EVIDENCE_REQUESTS", message: "1 additional evidence request(s) remain unresolved." },
      { code: "ARTICLE_MODIFIED_SINCE_REPORT", message: "Article content changed after verification report." },
    ],
    stats: {
      pendingClaimsCount: 0,
      needsMoreReviewEvidenceCount: 0,
      highSeverityConflictsCount: 1,
      openEvidenceRequestsCount: 1,
    },
  };

  const signOffEditorHtml = renderWithRouter(
    React.createElement(EditorialReviewSignOffSection, {
      report,
      article: { title: "County Balance Story", status: "Under Review" },
      signOffEligibility: eligibilityWithBlockers,
      canReview: true,
      canSignOff: true,
    })
  );
  assert.match(signOffEditorHtml, /Blockers Active/);
  assert.match(signOffEditorHtml, /OPEN_EVIDENCE_REQUESTS/);
  assert.match(signOffEditorHtml, /ARTICLE_MODIFIED_SINCE_REPORT/);
  assert.match(signOffEditorHtml, /Final Human Sign-off/);

  const signOffJournalistHtml = renderWithRouter(
    React.createElement(EditorialReviewSignOffSection, {
      report,
      article: { title: "County Balance Story", status: "Under Review" },
      signOffEligibility: eligibilityWithBlockers,
      canReview: false,
      canSignOff: false,
    })
  );
  assert.match(signOffJournalistHtml, /Journalists cannot mark reports ready for sign-off/);
  assert.doesNotMatch(signOffJournalistHtml, /Final Human Sign-off/);

  const historyHtml = renderWithRouter(
    React.createElement(SignOffHistoryTimelineSection, {
      report,
      activities: [
        {
          _id: "a-1",
          action: "report.signoff_invalidated",
          summary: "Previous verification sign-off marked stale.",
          actor: { fullName: "Chief Editor", role: "Admin" },
          createdAt: "2026-12-03T08:30:00Z",
        },
      ],
    })
  );
  assert.match(historyHtml, /Immutable Read-Only Audit Record/);
  assert.match(historyHtml, /Retried after updated copy/);
  assert.match(historyHtml, /Sign-off Invalidated/);
  assert.doesNotMatch(historyHtml, />Delete</);

  const skeletonHtml = renderToStaticMarkup(React.createElement(WorkbenchSkeleton));
  const errHtml = renderToStaticMarkup(
    React.createElement(VerificationErrorState, { message: "Network timeout", onRetry: () => {} })
  );
  const toastHtml = renderToStaticMarkup(
    React.createElement(VerificationToast, {
      toast: { type: "conflict", message: "Refresh required" },
    })
  );
  assert.match(skeletonHtml, /Loading verification data/);
  assert.match(errHtml, /Network timeout/);
  assert.match(toastHtml, /Concurrency Conflict Detected/);
});

test("9. Phase 1-9 navigation & router remain intact alongside Stage 4 Verification routes", async () => {
  const verificationItem = DASHBOARD_NAV_GROUPS.flatMap((g) => g.items).find(
    (item) => item.id === "verification"
  );
  assert.ok(verificationItem);
  assert.equal(verificationItem.to, "/dashboard/verification");

  const routerSrc = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRouter.jsx"),
    "utf8"
  );
  assert.match(routerSrc, /path="verification"/);
  assert.match(routerSrc, /path="verification\/reports"/);
  assert.match(routerSrc, /path="verification\/reports\/:reportId"/);
  assert.match(routerSrc, /path="verification\/reports\/:reportId\/claims"/);
  assert.match(routerSrc, /path="verification\/reports\/:reportId\/evidence"/);
  assert.match(routerSrc, /path="verification\/reports\/:reportId\/disagreements"/);
  assert.match(routerSrc, /path="verification\/reports\/:reportId\/requests"/);
  assert.match(routerSrc, /path="verification\/reports\/:reportId\/editorial-review"/);
  assert.match(routerSrc, /path="verification\/reports\/:reportId\/history"/);

  // Confirm Phase 1-9 core routes remain present
  for (const routeNeedle of [
    'path="articles"',
    'path="review"',
    'path="ai-newsroom"',
    'path="news-sources"',
    'path="editions"',
    'path="newspapers"',
  ]) {
    assert.ok(routerSrc.includes(routeNeedle), `Missing existing route: ${routeNeedle}`);
  }
});

test("10. Stage 3 Fix 1: SignOffConfirmDialog resets all acknowledgement & note states on open/cancel and prevents duplicate submission", async () => {
  const { SignOffConfirmDialog } = await viteServer.ssrLoadModule(
    "/src/components/verification/EditorialReviewSignOffSection.jsx"
  );

  const openHtml = renderToStaticMarkup(
    React.createElement(SignOffConfirmDialog, {
      open: true,
      report: { _id: "rep-10", reviewVersion: 4, aiStatus: "completed", conflictAlerts: [] },
      article: { title: "Audit Article", status: "Under Review" },
      eligibility: {
        eligible: true,
        requiresUnresolvedRisksAcknowledgement: true,
        stats: { unresolvedOutcomeClaimsCount: 1, disagreementsCount: 1 },
      },
      loading: false,
      error: "",
      onConfirm: () => {},
      onCancel: () => {},
    })
  );

  assert.match(openHtml, /Confirm Final Editorial Sign-off/);
  assert.match(openHtml, /Required Limitation Acknowledgement/);
  assert.match(openHtml, /Required Unresolved-Risk Acknowledgement/);
  assert.match(openHtml, /maxLength="1500"/);
  // Fresh open renders both checkboxes unchecked
  assert.doesNotMatch(openHtml, /checked=""/);

  const closedHtml = renderToStaticMarkup(
    React.createElement(SignOffConfirmDialog, {
      open: false,
      report: { _id: "rep-10" },
      article: { title: "Audit Article", status: "Under Review" },
      eligibility: { eligible: true },
    })
  );
  assert.equal(closedHtml, "");

  const dialogSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/verification/EditorialReviewSignOffSection.jsx"),
    "utf8"
  );
  assert.match(dialogSrc, /useEffect\(\(\) => \{\s*setAckLimitations\(false\);/);
  assert.match(dialogSrc, /if \(loading\) return;/);
  assert.match(dialogSrc, /if \(submitLockRef\.current\) return;/);
  assert.match(dialogSrc, /if \(signingOffRef\.current\) return;/);
  assert.match(dialogSrc, /\{confirmOpen && \(\s*<SignOffConfirmDialog/);
});

test("11. Stage 3 Fix 2: VerificationReportWorkspacePage guards against stale A->B, A->invalid, rapid A->B->C, and failed loads", () => {
  assert.equal(
    isWorkspaceReportCurrent({
      summaryData: { report: { _id: "rep-A" } },
      routeReportId: "rep-B",
    }),
    false
  );
  assert.equal(
    isWorkspaceReportCurrent({
      summaryData: { report: { _id: "rep-B" } },
      routeReportId: "rep-B",
    }),
    true
  );
  assert.equal(
    isWorkspaceReportCurrent({
      summaryData: null,
      routeReportId: "not-a-valid-id",
    }),
    false
  );

  const workspaceSrc = fs.readFileSync(
    path.join(frontendRoot, "src/pages/VerificationReportWorkspacePage.jsx"),
    "utf8"
  );
  assert.match(workspaceSrc, /latestLoadSeqRef/);
  assert.match(workspaceSrc, /requestSeq !== latestLoadSeqRef\.current/);
  assert.match(workspaceSrc, /if \(loading && !loadedMatchesRoute\)/);
  assert.match(workspaceSrc, /if \(error \|\| !loadedMatchesRoute\)/);
});

test("12. Stage 3 Part 2: Reviewer identity fallback, filtered claim consistency, validation maxLength, RunVerificationModal & org reset", async () => {
  const activities = [
    {
      action: "report.signed_off",
      actor: { _id: "user-admin-1", fullName: "Chief Editor Alpha" },
    },
    {
      action: "report.signoff_invalidated",
      actor: { _id: "user-admin-2", fullName: "Desk Managing Editor" },
    },
  ];
  assert.equal(
    resolveReviewerDisplayName({ fullName: "Direct User" }, activities),
    "Direct User"
  );
  assert.equal(
    resolveReviewerDisplayName("user-admin-1", activities),
    "Chief Editor Alpha"
  );
  assert.equal(
    resolveReviewerDisplayName("unknown-id", activities),
    "Authorized Reviewer"
  );

  // Filtered claim consistency when updated claim no longer matches active filter
  const remainingFiltered = [
    { _id: "c-2", claimIndex: 1, humanStatus: "pending" },
  ];
  const nextClaim = resolveFilteredClaimSelection(remainingFiltered, "c-1", "c-1");
  assert.equal(nextClaim?._id, "c-2");
  assert.equal(resolveFilteredClaimSelection([], "c-1", "c-1"), null);

  const [
    { default: EditorialReviewSignOffSection },
    { default: SignOffHistoryTimelineSection },
    { default: AdditionalEvidenceRequestsSection },
    { default: RunVerificationModal },
  ] = await Promise.all([
    viteServer.ssrLoadModule("/src/components/verification/EditorialReviewSignOffSection.jsx"),
    viteServer.ssrLoadModule("/src/components/verification/SignOffHistoryTimelineSection.jsx"),
    viteServer.ssrLoadModule("/src/components/verification/AdditionalEvidenceRequestsSection.jsx"),
    viteServer.ssrLoadModule("/src/components/verification/RunVerificationModal.jsx"),
  ]);

  const unpopulatedSignedReport = {
    _id: "rep-20",
    jobStatus: "completed",
    reviewStatus: "signed_off",
    reviewVersion: 3,
    humanReviewedBy: "user-admin-1",
    humanReviewedAt: "2026-12-03T11:00:00Z",
    editorialReviewNotes: [
      { note: "Checked council gazette.", addedBy: "user-admin-1", addedAt: "2026-12-03T10:50:00Z" },
    ],
    additionalEvidenceRequests: [
      {
        _id: "req-10",
        summary: "Attach signed annex",
        requestedBy: "user-admin-1",
        requestedAt: "2026-12-03T10:20:00Z",
        resolved: true,
        resolvedBy: "user-admin-2",
        resolvedAt: "2026-12-03T10:40:00Z",
      },
    ],
    signOffHistory: [
      {
        signedOffBy: "user-admin-1",
        signedOffAt: "2026-12-03T10:30:00Z",
        snapshotHash: "sha256:11223344",
        acknowledgedLimitations: true,
        invalidatedAt: "2026-12-03T10:45:00Z",
        invalidatedBy: "user-admin-2",
        invalidationReason: "Copy updated",
      },
    ],
  };

  const signOffHtml = renderWithRouter(
    React.createElement(EditorialReviewSignOffSection, {
      report: unpopulatedSignedReport,
      article: { title: "Audit Copy", status: "Draft" },
      signOffEligibility: { eligible: true, blockers: [], stats: {} },
      activities,
      canReview: true,
      canSignOff: true,
    })
  );
  assert.match(signOffHtml, /Signed off by <span[^>]*>Chief Editor Alpha<\/span>/);
  assert.match(signOffHtml, /maxLength="1500"/);

  const historyHtml = renderWithRouter(
    React.createElement(SignOffHistoryTimelineSection, {
      report: unpopulatedSignedReport,
      activities,
    })
  );
  assert.match(historyHtml, /Chief Editor Alpha/);
  assert.match(historyHtml, /Invalidated by Desk Managing Editor/);

  const reqHtml = renderWithRouter(
    React.createElement(AdditionalEvidenceRequestsSection, {
      report: unpopulatedSignedReport,
      claims: [],
      activities,
      canReview: true,
    })
  );
  assert.match(reqHtml, /Resolved by Desk Managing Editor/);
  assert.match(reqHtml, /maxLength="1000"/);

  const closedModal = renderToStaticMarkup(
    React.createElement(RunVerificationModal, {
      open: false,
      organizationId: "org-1",
      onClose: () => {},
    })
  );
  assert.equal(closedModal, "");

  const modalSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/verification/RunVerificationModal.jsx"),
    "utf8"
  );
  assert.match(modalSrc, /\}, \[open, organizationId\]\);/);

  const workbenchSrc = fs.readFileSync(
    path.join(frontendRoot, "src/pages/VerificationWorkbenchPage.jsx"),
    "utf8"
  );
  assert.match(workbenchSrc, /setSampledClaimsByReportId\(new Map\(\)\);\s*setRecentActivities\(\[\]\);/);
});
