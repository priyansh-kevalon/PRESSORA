import crypto from "node:crypto";
import { PERMISSIONS, roleHasPermission } from "../../config/permissions.js";
import Article from "../../models/Article.js";
import ArticleClaim, {
  CLAIM_AI_STATUSES,
  CLAIM_HUMAN_STATUSES,
  CLAIM_REVIEW_DECISIONS,
} from "../../models/ArticleClaim.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import VerificationEvidence, {
  HUMAN_EVIDENCE_REVIEW_STATUSES,
} from "../../models/VerificationEvidence.js";
import VerificationReport, {
  REPORT_REVIEW_STATUSES,
  VERIFICATION_AI_STATUSES,
  VERIFICATION_JOB_STATUSES,
} from "../../models/VerificationReport.js";
import ApiError from "../../utils/ApiError.js";
import { stripUnsafeHtmlAndCode } from "../ai/aiProvider.js";
import { computeArticleSnapshotHash } from "./deterministicSupportService.js";
import { doesHumanDisagreeWithAi } from "./factCheckEngineService.js";
import {
  assertValidObjectId,
  assertVerificationArticleAccess,
  assertVerificationReportAccess,
} from "./verificationAccessHelper.js";
import {
  buildClaimCounts,
  buildReportPromotionArticleFence,
  buildSameReportArticleFence,
  deriveReportOverallStatus,
  formatSafeReport,
} from "./verificationWorkflowService.js";

const EVALUABLE_JOB_STATUSES = new Set([
  VERIFICATION_JOB_STATUSES.COMPLETED,
  VERIFICATION_JOB_STATUSES.PARTIAL,
  VERIFICATION_JOB_STATUSES.UNAVAILABLE,
]);

const UNRESOLVED_CLAIM_OUTCOMES = new Set([
  CLAIM_HUMAN_STATUSES.UNABLE_TO_VERIFY,
  CLAIM_HUMAN_STATUSES.UNVERIFIED,
  CLAIM_HUMAN_STATUSES.DISPUTED,
  CLAIM_HUMAN_STATUSES.FALSE,
  CLAIM_HUMAN_STATUSES.CONTRADICTED,
]);

const assertReviewerPermission = (membershipRole, permission) => {
  if (!roleHasPermission(membershipRole, permission)) {
    throw new ApiError(
      403,
      "You do not have permission to perform editorial verification reviews."
    );
  }
};

const computeSignOffSnapshotHash = ({
  report,
  articleSnapshotHash,
  claims = [],
  evidenceList = [],
}) => {
  const payload = {
    reportId: report._id.toString(),
    articleSnapshotHash,
    claimDecisions: claims
      .slice()
      .sort((a, b) => a.claimIndex - b.claimIndex)
      .map((c) => ({
        id: c._id.toString(),
        humanStatus: c.humanStatus,
        reviewVersion: c.reviewVersion || 0,
      })),
    evidenceReviews: evidenceList
      .slice()
      .sort((a, b) => a._id.toString().localeCompare(b._id.toString()))
      .map((e) => ({
        id: e._id.toString(),
        humanReviewStatus: e.humanReviewStatus,
        humanReviewVersion: e.humanReviewVersion || 0,
      })),
  };

  return `sha256:${crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")}`;
};

const buildSignOffInvalidationUpdate = (report, actorId, reason) => {
  const lastIdx = Math.max((report.signOffHistory?.length || 0) - 1, 0);
  const now = new Date();
  const update = {
    $set: {
      reviewStatus: REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED,
      readyForSignOffBy: null,
      readyForSignOffAt: null,
    },
    $inc: { reviewVersion: 1 },
  };
  if (report.signOffHistory && report.signOffHistory.length > 0) {
    update.$set[`signOffHistory.${lastIdx}.invalidatedAt`] = now;
    update.$set[`signOffHistory.${lastIdx}.invalidatedBy`] = actorId;
    update.$set[`signOffHistory.${lastIdx}.invalidationReason`] = reason.slice(
      0,
      600
    );
  }
  return { update, now };
};

/**
 * Invalidates an active human sign-off atomically when underlying report,
 * claim/evidence decisions, or Article copy materially change. Preserves history.
 */
export const invalidateActiveReportSignOff = async ({
  report,
  organizationId,
  actorId,
  reason,
}) => {
  if (!report || report.reviewStatus !== REPORT_REVIEW_STATUSES.SIGNED_OFF) {
    return { invalidated: false, report };
  }

  const cleanReason =
    stripUnsafeHtmlAndCode(reason || "") ||
    "Underlying article copy or verification review state changed.";
  const { update } = buildSignOffInvalidationUpdate(report, actorId, cleanReason);

  const updated = await VerificationReport.findOneAndUpdate(
    {
      _id: report._id,
      organization: organizationId,
      reviewStatus: REPORT_REVIEW_STATUSES.SIGNED_OFF,
    },
    update,
    { new: true }
  );

  if (!updated) {
    return { invalidated: false, report };
  }

  await Promise.all([
    Article.updateOne(
      buildSameReportArticleFence({
        organizationId,
        articleId: report.article,
        reportId: report._id,
        reportReviewVersion: updated.reviewVersion,
      }),
      {
        $set: {
          "verificationSummary.reportReviewVersion": updated.reviewVersion,
          "verificationSummary.humanSignOffBy": null,
          "verificationSummary.humanSignOffAt": null,
        },
      }
    ),
    VerificationActivity.create({
      organization: organizationId,
      report: report._id,
      article: report.article,
      actor: actorId,
      action: "report.signoff_invalidated",
      summary: "Previous verification sign-off marked stale after material change.",
      details: { reason: cleanReason },
    }),
  ]);

  return { invalidated: true, report: updated };
};

/**
 * Evaluates deterministic report readiness & sign-off eligibility rules.
 */
export const evaluateReportSignOffEligibility = ({
  report,
  claims = [],
  evidenceList = [],
  article,
}) => {
  const blockers = [];

  if (!EVALUABLE_JOB_STATUSES.has(report.jobStatus)) {
    blockers.push({
      code: "JOB_NOT_READY",
      message: `Verification report cannot be reviewed or signed off while jobStatus is "${report.jobStatus}".`,
    });
  }

  const currentArticleHash = computeArticleSnapshotHash(article);
  const articleSnapshotStale = currentArticleHash !== report.articleSnapshotHash;
  if (articleSnapshotStale) {
    blockers.push({
      code: "ARTICLE_MODIFIED_SINCE_REPORT",
      message:
        "Article content changed after this verification report was generated. Re-run verification before signing off.",
    });
  }

  const pendingClaims = claims.filter(
    (c) => !c.humanStatus || c.humanStatus === CLAIM_HUMAN_STATUSES.PENDING
  );
  if (pendingClaims.length > 0) {
    blockers.push({
      code: "PENDING_CLAIMS",
      message: `${pendingClaims.length} extracted claim(s) still require a human verification decision.`,
      claimIds: pendingClaims.map((c) => c._id.toString()),
    });
  }

  const pendingEvidenceReview = evidenceList.filter(
    (ev) =>
      ev.humanReviewStatus === HUMAN_EVIDENCE_REVIEW_STATUSES.NEEDS_MORE_REVIEW
  );
  if (pendingEvidenceReview.length > 0) {
    blockers.push({
      code: "EVIDENCE_NEEDS_REVIEW",
      message: `${pendingEvidenceReview.length} evidence item(s) remain flagged as needs_more_review.`,
      evidenceIds: pendingEvidenceReview.map((ev) => ev._id.toString()),
    });
  }

  const openEvidenceRequests = (report.additionalEvidenceRequests || []).filter(
    (req) => !req.resolved
  );
  if (openEvidenceRequests.length > 0) {
    blockers.push({
      code: "OPEN_EVIDENCE_REQUESTS",
      message: `${openEvidenceRequests.length} additional evidence request(s) remain unresolved.`,
      requestIds: openEvidenceRequests.map((req) => req._id.toString()),
    });
  }

  const evidenceById = new Map(
    evidenceList.map((ev) => [ev._id.toString(), ev])
  );
  const highConflicts = (report.conflictAlerts || []).filter(
    (alert) => alert.severity === "high"
  );
  const unreviewedConflictEvidenceIds = [];
  for (const alert of highConflicts) {
    for (const evId of alert.evidenceIds || []) {
      const ev = evidenceById.get(evId.toString());
      if (
        ev &&
        ev.humanReviewStatus === HUMAN_EVIDENCE_REVIEW_STATUSES.PENDING
      ) {
        unreviewedConflictEvidenceIds.push(ev._id.toString());
      }
    }
  }
  if (unreviewedConflictEvidenceIds.length > 0) {
    blockers.push({
      code: "UNREVIEWED_HIGH_CONFLICT_EVIDENCE",
      message:
        "Evidence linked to high-severity conflict alerts must be reviewed (accepted or rejected) before sign-off.",
      evidenceIds: [...new Set(unreviewedConflictEvidenceIds)],
    });
  }

  const unresolvedRiskClaims = claims.filter((c) =>
    UNRESOLVED_CLAIM_OUTCOMES.has(c.humanStatus)
  );
  const aiHumanDisagreements = claims.filter((c) => c.assessmentConflictWithHuman);

  const requiresUnresolvedRisksAcknowledgement =
    unresolvedRiskClaims.length > 0 ||
    report.aiStatus === VERIFICATION_AI_STATUSES.UNAVAILABLE ||
    (report.conflictAlerts?.length || 0) > 0 ||
    aiHumanDisagreements.length > 0;

  return {
    eligible: blockers.length === 0,
    articleSnapshotStale,
    alreadySignedOff: report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF,
    blockers,
    requiresUnresolvedRisksAcknowledgement,
    stats: {
      totalClaims: claims.length,
      pendingClaimsCount: pendingClaims.length,
      unresolvedOutcomeClaimsCount: unresolvedRiskClaims.length,
      disagreementsCount: aiHumanDisagreements.length,
      needsMoreReviewEvidenceCount: pendingEvidenceReview.length,
      openEvidenceRequestsCount: openEvidenceRequests.length,
      highSeverityConflictsCount: highConflicts.length,
    },
  };
};

const MAX_SUMMARY_SYNC_ATTEMPTS = 8;
const reportSummaryQueues = new Map();

const runSerializedPerReport = async (reportIdStr, taskFn) => {
  const previous = reportSummaryQueues.get(reportIdStr) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => gate);
  reportSummaryQueues.set(reportIdStr, chained);

  await previous.catch(() => {});
  try {
    return await taskFn();
  } finally {
    release();
    if (reportSummaryQueues.get(reportIdStr) === chained) {
      reportSummaryQueues.delete(reportIdStr);
    }
  }
};

/**
 * Atomically projects committed report summary fields onto Article.verificationSummary
 * using a monotonic reportReviewVersion fence safe across multiple Node workers.
 */
export const applyArticleSummaryUpdateFromReport = async ({
  organizationId,
  articleId,
  report,
}) =>
  Article.updateOne(
    buildSameReportArticleFence({
      organizationId,
      articleId,
      reportId: report._id,
      reportReviewVersion: report.reviewVersion,
    }),
    {
      $set: {
        "verificationSummary.reportReviewVersion": report.reviewVersion,
        "verificationSummary.overallStatus": report.overallStatus,
        "verificationSummary.claimCounts": {
          total: report.claimCounts.total,
          verified: report.claimCounts.verified,
          contradicted: report.claimCounts.contradicted,
          unverified: report.claimCounts.unverified,
        },
      },
    }
  );

/**
 * Synchronizes report-level claimCounts and overallStatus using bounded optimistic
 * concurrency (VerificationReport.reviewVersion CAS + monotonic Article fence)
 * so concurrent reviews across processes cannot write stale counts.
 */
const syncReportAndArticleClaimSummary = async ({
  organizationId,
  reportId,
  articleId,
  nextReviewStatus = null,
}) =>
  runSerializedPerReport(reportId.toString(), async () => {
    for (let attempt = 1; attempt <= MAX_SUMMARY_SYNC_ATTEMPTS; attempt += 1) {
      const currentReport = await VerificationReport.findOne({
        _id: reportId,
        organization: organizationId,
      }).select("reviewVersion reviewStatus");

      if (!currentReport) {
        throw new ApiError(404, "Verification report not found for summary sync.");
      }

      const currentVersion = currentReport.reviewVersion || 0;
      const claims = await ArticleClaim.find({
        organization: organizationId,
        report: reportId,
        article: articleId,
      }).sort({ claimIndex: 1 });

      const claimCounts = buildClaimCounts(claims);
      const overallStatus = deriveReportOverallStatus(claimCounts, claims);

      const applyNextStatus =
        nextReviewStatus &&
        [
          REPORT_REVIEW_STATUSES.NOT_STARTED,
          REPORT_REVIEW_STATUSES.READY_FOR_SIGNOFF,
          REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED,
        ].includes(currentReport.reviewStatus);

      const updatedReport = await VerificationReport.findOneAndUpdate(
        {
          _id: reportId,
          organization: organizationId,
          reviewVersion: currentVersion,
        },
        {
          $set: {
            claimCounts,
            overallStatus,
            ...(applyNextStatus ? { reviewStatus: nextReviewStatus } : {}),
          },
          $inc: { reviewVersion: 1 },
        },
        { new: true }
      );

      if (!updatedReport) {
        continue;
      }

      await applyArticleSummaryUpdateFromReport({
        organizationId,
        articleId,
        report: updatedReport,
      });

      return {
        claims,
        claimCounts: updatedReport.claimCounts,
        overallStatus: updatedReport.overallStatus,
      };
    }

    throw new ApiError(
      409,
      "Verification report summary changed concurrently across retries. Please retry."
    );
  });

/**
 * Lists claims belonging to a verification report with associated evidence and filters.
 */
export const listReportClaims = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
  humanStatus = "",
  disagreementsOnly = false,
}) => {
  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  const claimQuery = {
    organization: organizationId,
    report: report._id,
  };
  if (humanStatus) {
    claimQuery.humanStatus = humanStatus;
  }
  if (disagreementsOnly) {
    claimQuery.assessmentConflictWithHuman = true;
  }

  const [claims, evidenceList] = await Promise.all([
    ArticleClaim.find(claimQuery)
      .populate("verifiedBy", "fullName email role")
      .populate("humanDecisionHistory.reviewedBy", "fullName email role")
      .sort({ claimIndex: 1 }),
    VerificationEvidence.find({
      organization: organizationId,
      report: report._id,
    }).sort({ createdAt: -1 }),
  ]);

  const evidenceMap = new Map(
    evidenceList.map((ev) => [ev._id.toString(), ev])
  );

  const enrichedClaims = claims.map((claim) => {
    const plain = claim.toJSON();
    const linkedIds = new Set([
      ...(claim.evidenceRefs || []).map((id) => id.toString()),
      ...(claim.supportingEvidenceRefs || []).map((id) => id.toString()),
      ...(claim.contradictingEvidenceRefs || []).map((id) => id.toString()),
    ]);
    return {
      ...plain,
      linkedEvidence: Array.from(linkedIds)
        .map((id) => evidenceMap.get(id))
        .filter(Boolean),
    };
  });

  return {
    report: formatSafeReport(report),
    claims: enrichedClaims,
    disagreementCount: enrichedClaims.filter(
      (c) => c.assessmentConflictWithHuman
    ).length,
  };
};

/**
 * Retrieves one claim with its associated report evidence and decision history.
 */
export const getReportClaimDetails = async ({
  organizationId,
  reportId,
  claimId,
  userId,
  membershipRole,
}) => {
  assertValidObjectId(claimId, "Claim");
  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  const claim = await ArticleClaim.findOne({
    _id: claimId,
    organization: organizationId,
    report: report._id,
  })
    .populate("verifiedBy", "fullName email role")
    .populate("humanDecisionHistory.reviewedBy", "fullName email role");

  if (!claim) {
    throw new ApiError(404, "Claim not found in this verification report.");
  }

  const allEvidence = await VerificationEvidence.find({
    organization: organizationId,
    report: report._id,
  })
    .populate("addedBy", "fullName email role")
    .populate("humanReviewedBy", "fullName email role")
    .sort({ createdAt: -1 });

  const refIdSet = new Set([
    ...(claim.evidenceRefs || []).map((id) => id.toString()),
    ...(claim.supportingEvidenceRefs || []).map((id) => id.toString()),
    ...(claim.contradictingEvidenceRefs || []).map((id) => id.toString()),
  ]);

  const associatedEvidence = allEvidence.filter(
    (ev) =>
      refIdSet.has(ev._id.toString()) ||
      (ev.claim && ev.claim.toString() === claim._id.toString())
  );

  return {
    report: formatSafeReport(report),
    claim,
    associatedEvidence,
    reportEvidence: allEvidence,
  };
};

/**
 * Retrieves full immutable decision history and VerificationActivity events for a claim.
 */
export const getReportClaimHistory = async ({
  organizationId,
  reportId,
  claimId,
  userId,
  membershipRole,
}) => {
  const details = await getReportClaimDetails({
    organizationId,
    reportId,
    claimId,
    userId,
    membershipRole,
  });

  const activity = await VerificationActivity.find({
    organization: organizationId,
    report: reportId,
    claim: claimId,
  })
    .populate("actor", "fullName email role")
    .sort({ createdAt: -1 });

  return {
    claimId: details.claim._id.toString(),
    currentHumanStatus: details.claim.humanStatus,
    reviewVersion: details.claim.reviewVersion,
    decisionHistory: details.claim.humanDecisionHistory || [],
    activity,
  };
};

/**
 * Submits or updates an authoritative human verification decision on a claim
 * with strict optimistic concurrency control and immutable decision history.
 */
export const reviewArticleClaimDecision = async ({
  organizationId,
  reportId,
  claimId,
  userId,
  membershipRole,
  decision,
  notes = "",
  reason = "",
  expectedVersion = undefined,
  isUpdate = false,
}) => {
  assertReviewerPermission(membershipRole, PERMISSIONS.VERIFICATION_REVIEW);
  assertValidObjectId(claimId, "Claim");

  if (!Object.values(CLAIM_REVIEW_DECISIONS).includes(decision)) {
    throw new ApiError(400, "Invalid human verification decision.");
  }

  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  if (!EVALUABLE_JOB_STATUSES.has(report.jobStatus)) {
    throw new ApiError(
      409,
      `Claims cannot be reviewed while report jobStatus is "${report.jobStatus}".`
    );
  }

  const existing = await ArticleClaim.findOne({
    _id: claimId,
    organization: organizationId,
    report: report._id,
  });

  if (!existing) {
    throw new ApiError(404, "Claim not found in this verification report.");
  }

  const cleanNotes = stripUnsafeHtmlAndCode(String(notes || "")).slice(0, 1000);
  const cleanReason = stripUnsafeHtmlAndCode(String(reason || "")).slice(
    0,
    1000
  );

  if (!isUpdate && existing.humanStatus !== CLAIM_HUMAN_STATUSES.PENDING) {
    throw new ApiError(
      409,
      "Claim already has a human decision. Use PATCH review with an explicit reason and expectedVersion to update it."
    );
  }

  if (isUpdate) {
    if (existing.humanStatus === CLAIM_HUMAN_STATUSES.PENDING) {
      throw new ApiError(
        400,
        "Cannot update claim review before an initial human decision is submitted."
      );
    }
    if (!cleanReason || cleanReason.length < 3) {
      throw new ApiError(
        400,
        "Updating an existing human decision requires an explicit reason."
      );
    }
    if (expectedVersion === undefined || expectedVersion === null) {
      throw new ApiError(
        400,
        "expectedVersion is required when updating an existing claim review."
      );
    }
  }

  const targetVersion =
    expectedVersion !== undefined && expectedVersion !== null
      ? Number(expectedVersion)
      : existing.reviewVersion || 0;

  if (targetVersion !== (existing.reviewVersion || 0)) {
    throw new ApiError(
      409,
      "Claim review version conflict. Refresh the latest claim state before submitting."
    );
  }

  const now = new Date();
  const nextVersion = targetVersion + 1;
  const aiConflict = doesHumanDisagreeWithAi(decision, existing.aiStatus);

  const historyEntry = {
    decision,
    previousDecision: existing.humanStatus,
    notes: cleanNotes,
    reason: cleanReason,
    reviewedBy: userId,
    reviewedAt: now,
    aiStatusAtReview: existing.aiStatus || CLAIM_AI_STATUSES.NOT_EVALUATED,
    reviewVersion: nextVersion,
  };

  // Optimistic concurrency filter protects concurrent reviewers from overwriting each other.
  const filter = {
    _id: existing._id,
    organization: organizationId,
    report: report._id,
    reviewVersion: targetVersion,
    ...(isUpdate ? {} : { humanStatus: CLAIM_HUMAN_STATUSES.PENDING }),
  };

  const updatedClaim = await ArticleClaim.findOneAndUpdate(
    filter,
    {
      $set: {
        humanStatus: decision,
        humanNotes: cleanNotes || existing.humanNotes,
        humanReviewReason: cleanReason,
        verifiedBy: userId,
        verifiedAt: now,
        assessmentConflictWithHuman: aiConflict,
      },
      $inc: { reviewVersion: 1 },
      $push: { humanDecisionHistory: historyEntry },
    },
    { new: true }
  )
    .populate("verifiedBy", "fullName email role")
    .populate("humanDecisionHistory.reviewedBy", "fullName email role");

  if (!updatedClaim) {
    throw new ApiError(
      409,
      "Concurrent review detected on this claim. Please reload and try again."
    );
  }

  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: report.article,
    claim: updatedClaim._id,
    actor: userId,
    action: isUpdate ? "claim.review_updated" : "claim.reviewed",
    summary: isUpdate
      ? `Updated claim human decision from "${existing.humanStatus}" to "${decision}".`
      : `Submitted human claim decision "${decision}".`,
    details: {
      claimId: updatedClaim._id.toString(),
      previousDecision: existing.humanStatus,
      decision,
      reason: cleanReason,
      aiConflict,
      reviewVersion: nextVersion,
    },
  });

  // Invalidate prior active sign-off if a claim decision changes after sign-off
  let nextReviewStatus = null;
  if (report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF) {
    await invalidateActiveReportSignOff({
      report,
      organizationId,
      actorId: userId,
      reason: `Claim "${updatedClaim.claimText.slice(0, 120)}" review changed after sign-off.`,
    });
  } else if (
    [
      REPORT_REVIEW_STATUSES.NOT_STARTED,
      REPORT_REVIEW_STATUSES.READY_FOR_SIGNOFF,
      REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED,
    ].includes(report.reviewStatus)
  ) {
    nextReviewStatus = REPORT_REVIEW_STATUSES.IN_REVIEW;
  }

  const synced = await syncReportAndArticleClaimSummary({
    organizationId,
    reportId: report._id,
    articleId: report.article,
    nextReviewStatus,
  });

  const refreshedReport = await VerificationReport.findOne({
    _id: report._id,
    organization: organizationId,
  });

  return {
    claim: updatedClaim,
    report: formatSafeReport(refreshedReport),
    claimCounts: synced.claimCounts,
  };
};

/**
 * Records a human evidence-review decision (accepted, rejected, needs_more_review)
 * without deleting rejected evidence or auto-verifying claims.
 */
export const reviewReportEvidence = async ({
  organizationId,
  reportId,
  evidenceId,
  userId,
  membershipRole,
  status,
  reason = "",
  expectedVersion = undefined,
}) => {
  assertReviewerPermission(membershipRole, PERMISSIONS.VERIFICATION_REVIEW);
  assertValidObjectId(evidenceId, "Evidence");

  const allowedStatuses = [
    HUMAN_EVIDENCE_REVIEW_STATUSES.ACCEPTED,
    HUMAN_EVIDENCE_REVIEW_STATUSES.REJECTED,
    HUMAN_EVIDENCE_REVIEW_STATUSES.NEEDS_MORE_REVIEW,
  ];
  if (!allowedStatuses.includes(status)) {
    throw new ApiError(400, "Invalid evidence review status.");
  }

  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  if (!EVALUABLE_JOB_STATUSES.has(report.jobStatus)) {
    throw new ApiError(
      409,
      `Evidence cannot be reviewed while report jobStatus is "${report.jobStatus}".`
    );
  }

  const existing = await VerificationEvidence.findOne({
    _id: evidenceId,
    organization: organizationId,
    report: report._id,
  });

  if (!existing) {
    throw new ApiError(
      404,
      "Evidence record not found in this verification report."
    );
  }

  const cleanReason = stripUnsafeHtmlAndCode(String(reason || "")).slice(
    0,
    1000
  );
  if (
    status === HUMAN_EVIDENCE_REVIEW_STATUSES.REJECTED &&
    cleanReason.length < 3
  ) {
    throw new ApiError(
      400,
      "Rejecting an evidence item requires an explicit reason."
    );
  }

  const currentVersion = existing.humanReviewVersion || 0;
  const targetVersion =
    expectedVersion !== undefined && expectedVersion !== null
      ? Number(expectedVersion)
      : currentVersion;

  if (
    existing.humanReviewStatus !== HUMAN_EVIDENCE_REVIEW_STATUSES.PENDING &&
    (expectedVersion === undefined || expectedVersion === null)
  ) {
    throw new ApiError(
      400,
      "expectedVersion is required when updating an already-reviewed evidence item."
    );
  }

  if (targetVersion !== currentVersion) {
    throw new ApiError(
      409,
      "Evidence review version conflict. Reload the latest evidence state."
    );
  }

  const now = new Date();
  const nextVersion = targetVersion + 1;
  const historyEntry = {
    status,
    previousStatus: existing.humanReviewStatus,
    reason: cleanReason,
    reviewedBy: userId,
    reviewedAt: now,
    reviewVersion: nextVersion,
  };

  // Preserve original evidence provenance, isGrounded, url, domain, excerpt & AI stance untouched.
  const updatedEvidence = await VerificationEvidence.findOneAndUpdate(
    {
      _id: existing._id,
      organization: organizationId,
      report: report._id,
      humanReviewVersion: targetVersion,
    },
    {
      $set: {
        humanReviewStatus: status,
        humanReviewReason: cleanReason,
        humanReviewedBy: userId,
        humanReviewedAt: now,
      },
      $inc: { humanReviewVersion: 1 },
      $push: { humanReviewHistory: historyEntry },
    },
    { new: true }
  )
    .populate("addedBy", "fullName email role")
    .populate("humanReviewedBy", "fullName email role");

  if (!updatedEvidence) {
    throw new ApiError(
      409,
      "Concurrent evidence review detected. Reload and retry."
    );
  }

  const action =
    status === HUMAN_EVIDENCE_REVIEW_STATUSES.ACCEPTED
      ? "evidence.accepted"
      : status === HUMAN_EVIDENCE_REVIEW_STATUSES.REJECTED
        ? "evidence.rejected"
        : "evidence.review_requested";

  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: report.article,
    claim: updatedEvidence.claim || null,
    actor: userId,
    action,
    summary: `Marked evidence "${updatedEvidence.title.slice(0, 120)}" as "${status}".`,
    details: {
      evidenceId: updatedEvidence._id.toString(),
      previousStatus: existing.humanReviewStatus,
      status,
      reason: cleanReason,
      humanReviewVersion: nextVersion,
    },
  });

  if (report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF) {
    await invalidateActiveReportSignOff({
      report,
      organizationId,
      actorId: userId,
      reason: `Evidence "${updatedEvidence.title.slice(0, 120)}" review changed after sign-off.`,
    });
  } else if (
    [
      REPORT_REVIEW_STATUSES.NOT_STARTED,
      REPORT_REVIEW_STATUSES.READY_FOR_SIGNOFF,
      REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED,
    ].includes(report.reviewStatus)
  ) {
    await VerificationReport.updateOne(
      { _id: report._id, organization: organizationId },
      { $set: { reviewStatus: REPORT_REVIEW_STATUSES.IN_REVIEW } }
    );
  }

  return { evidence: updatedEvidence };
};

/**
 * Loads consolidated report-level review workspace & automatically detects
 * stale article snapshots on previously signed-off reports.
 */
export const getReportReviewSummary = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
}) => {
  let report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  // Automatically detect if Article content mutated after sign-off and mark sign-off stale.
  const currentHash = computeArticleSnapshotHash(article);
  if (
    report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF &&
    currentHash !== report.articleSnapshotHash
  ) {
    const inv = await invalidateActiveReportSignOff({
      report,
      organizationId,
      actorId: userId,
      reason: "Article copy was modified after report sign-off.",
    });
    report = inv.report;
  }

  const [claims, evidenceList, activity] = await Promise.all([
    ArticleClaim.find({
      organization: organizationId,
      report: report._id,
    })
      .populate("verifiedBy", "fullName email role")
      .sort({ claimIndex: 1 }),
    VerificationEvidence.find({
      organization: organizationId,
      report: report._id,
    })
      .populate("addedBy", "fullName email role")
      .populate("humanReviewedBy", "fullName email role")
      .sort({ createdAt: -1 }),
    VerificationActivity.find({
      organization: organizationId,
      report: report._id,
    })
      .populate("actor", "fullName email role")
      .sort({ createdAt: -1 })
      .limit(50),
  ]);

  const signOffEligibility = evaluateReportSignOffEligibility({
    report,
    claims,
    evidenceList,
    article,
  });

  return {
    report: formatSafeReport(report),
    article: {
      id: article._id.toString(),
      title: article.title,
      status: article.status,
      verificationSummary: article.verificationSummary,
    },
    claims,
    unresolvedClaims: claims.filter(
      (c) =>
        c.humanStatus === CLAIM_HUMAN_STATUSES.PENDING ||
        UNRESOLVED_CLAIM_OUTCOMES.has(c.humanStatus)
    ),
    aiHumanDisagreements: claims.filter((c) => c.assessmentConflictWithHuman),
    evidence: evidenceList,
    contradictoryEvidence: evidenceList.filter(
      (ev) => ev.stance === "contradicting"
    ),
    missingInformation: [
      ...new Set(claims.flatMap((c) => c.missingInformation || [])),
    ],
    signOffEligibility,
    activity,
  };
};

/**
 * Appends an overall editorial review note to a verification report.
 */
export const addReportEditorialNote = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
  note,
}) => {
  assertReviewerPermission(membershipRole, PERMISSIONS.VERIFICATION_REVIEW);
  const cleanNote = stripUnsafeHtmlAndCode(String(note || "")).slice(0, 1500);
  if (cleanNote.length < 3) {
    throw new ApiError(400, "Editorial review note must be at least 3 characters.");
  }

  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  const now = new Date();
  const nextStatus =
    report.reviewStatus === REPORT_REVIEW_STATUSES.NOT_STARTED
      ? REPORT_REVIEW_STATUSES.IN_REVIEW
      : report.reviewStatus;

  const updated = await VerificationReport.findOneAndUpdate(
    { _id: report._id, organization: organizationId },
    {
      $set: { reviewStatus: nextStatus },
      $push: {
        editorialReviewNotes: {
          note: cleanNote,
          addedBy: userId,
          addedAt: now,
        },
      },
    },
    { new: true }
  );

  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: report.article,
    actor: userId,
    action: "report.review_note_added",
    summary: "Added an editorial review note to the verification report.",
    details: { noteLength: cleanNote.length },
  });

  return { report: formatSafeReport(updated) };
};

/**
 * Requests additional evidence on a report, blocking sign-off until resolved.
 */
export const requestAdditionalEvidenceForReport = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
  summary,
  claimIds = [],
}) => {
  assertReviewerPermission(membershipRole, PERMISSIONS.VERIFICATION_REVIEW);
  const cleanSummary = stripUnsafeHtmlAndCode(String(summary || "")).slice(
    0,
    1000
  );
  if (cleanSummary.length < 3) {
    throw new ApiError(
      400,
      "Additional evidence request summary must be at least 3 characters."
    );
  }

  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  const validatedClaimIds = [];
  if (Array.isArray(claimIds) && claimIds.length > 0) {
    for (const cid of claimIds) {
      assertValidObjectId(cid, "Claim");
    }
    const matchingClaims = await ArticleClaim.find({
      _id: { $in: claimIds },
      organization: organizationId,
      report: report._id,
    }).select("_id");

    if (matchingClaims.length !== new Set(claimIds.map(String)).size) {
      throw new ApiError(
        400,
        "One or more claimIds do not belong to this verification report."
      );
    }
    validatedClaimIds.push(...matchingClaims.map((c) => c._id));
  }

  if (report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF) {
    await invalidateActiveReportSignOff({
      report,
      organizationId,
      actorId: userId,
      reason: "Additional evidence requested after report sign-off.",
    });
  }

  const updated = await VerificationReport.findOneAndUpdate(
    { _id: report._id, organization: organizationId },
    {
      $set: {
        reviewStatus: REPORT_REVIEW_STATUSES.ADDITIONAL_EVIDENCE_REQUESTED,
        readyForSignOffBy: null,
        readyForSignOffAt: null,
      },
      $inc: { reviewVersion: 1 },
      $push: {
        additionalEvidenceRequests: {
          summary: cleanSummary,
          claimIds: validatedClaimIds,
          requestedBy: userId,
          requestedAt: new Date(),
          resolved: false,
        },
      },
    },
    { new: true }
  );

  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: report.article,
    actor: userId,
    action: "report.additional_evidence_requested",
    summary: "Requested additional verification evidence before sign-off.",
    details: {
      summary: cleanSummary,
      claimCount: validatedClaimIds.length,
    },
  });

  return { report: formatSafeReport(updated) };
};

/**
 * Marks an additional evidence request as resolved.
 */
export const resolveAdditionalEvidenceRequest = async ({
  organizationId,
  reportId,
  requestId,
  userId,
  membershipRole,
}) => {
  assertReviewerPermission(membershipRole, PERMISSIONS.VERIFICATION_REVIEW);
  assertValidObjectId(requestId, "Additional evidence request");

  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  const now = new Date();
  const updated = await VerificationReport.findOneAndUpdate(
    {
      _id: report._id,
      organization: organizationId,
      "additionalEvidenceRequests._id": requestId,
    },
    {
      $set: {
        "additionalEvidenceRequests.$.resolved": true,
        "additionalEvidenceRequests.$.resolvedBy": userId,
        "additionalEvidenceRequests.$.resolvedAt": now,
        reviewStatus:
          report.reviewStatus ===
          REPORT_REVIEW_STATUSES.ADDITIONAL_EVIDENCE_REQUESTED
            ? REPORT_REVIEW_STATUSES.IN_REVIEW
            : report.reviewStatus,
      },
      $inc: { reviewVersion: 1 },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(404, "Additional evidence request not found.");
  }

  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: report.article,
    actor: userId,
    action: "report.additional_evidence_resolved",
    summary: "Marked additional evidence request as resolved.",
    details: { requestId: String(requestId) },
  });

  return { report: formatSafeReport(updated) };
};

/**
 * Transitions a report to READY_FOR_SIGNOFF once all claim & conflict conditions pass.
 */
export const markReportReadyForSignOff = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
  expectedVersion = undefined,
}) => {
  assertReviewerPermission(membershipRole, PERMISSIONS.VERIFICATION_REVIEW);

  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  if (report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF) {
    throw new ApiError(400, "Verification report is already signed off.");
  }

  const [claims, evidenceList] = await Promise.all([
    ArticleClaim.find({
      organization: organizationId,
      report: report._id,
    }),
    VerificationEvidence.find({
      organization: organizationId,
      report: report._id,
    }),
  ]);

  const eligibility = evaluateReportSignOffEligibility({
    report,
    claims,
    evidenceList,
    article,
  });

  if (!eligibility.eligible) {
    throw new ApiError(
      400,
      eligibility.blockers[0]?.message ||
        "Verification report is not yet eligible for sign-off readiness.",
      eligibility.blockers
    );
  }

  const targetVersion =
    expectedVersion !== undefined && expectedVersion !== null
      ? Number(expectedVersion)
      : report.reviewVersion || 0;

  if (targetVersion !== (report.reviewVersion || 0)) {
    throw new ApiError(
      409,
      "Report review state changed concurrently. Refresh and retry."
    );
  }

  const now = new Date();
  const updated = await VerificationReport.findOneAndUpdate(
    {
      _id: report._id,
      organization: organizationId,
      reviewVersion: targetVersion,
      reviewStatus: { $ne: REPORT_REVIEW_STATUSES.SIGNED_OFF },
    },
    {
      $set: {
        reviewStatus: REPORT_REVIEW_STATUSES.READY_FOR_SIGNOFF,
        readyForSignOffBy: userId,
        readyForSignOffAt: now,
      },
      $inc: { reviewVersion: 1 },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(409, "Report review version conflict.");
  }

  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: report.article,
    actor: userId,
    action: "report.ready_for_signoff",
    summary: "Verification report marked ready for final human editorial sign-off.",
    details: { reviewVersion: updated.reviewVersion },
  });

  return {
    report: formatSafeReport(updated),
    signOffEligibility: eligibility,
  };
};

/**
 * Executes authoritative final human sign-off on a verification report without
 * automatically approving or publishing the Article itself.
 */
export const signOffVerificationReport = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
  notes = "",
  acknowledgeLimitations = false,
  acknowledgeUnresolvedRisks = false,
  expectedVersion = undefined,
}) => {
  assertReviewerPermission(membershipRole, PERMISSIONS.VERIFICATION_SIGNOFF);

  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  const currentHash = computeArticleSnapshotHash(article);
  if (
    report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF &&
    currentHash !== report.articleSnapshotHash
  ) {
    await invalidateActiveReportSignOff({
      report,
      organizationId,
      actorId: userId,
      reason: "Article copy mutated after prior sign-off.",
    });
  }

  if (report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF) {
    throw new ApiError(400, "Verification report already holds an active sign-off.");
  }

  const [claims, evidenceList] = await Promise.all([
    ArticleClaim.find({
      organization: organizationId,
      report: report._id,
    }).sort({ claimIndex: 1 }),
    VerificationEvidence.find({
      organization: organizationId,
      report: report._id,
    }),
  ]);

  const eligibility = evaluateReportSignOffEligibility({
    report,
    claims,
    evidenceList,
    article,
  });

  if (!eligibility.eligible) {
    const statusCode = eligibility.articleSnapshotStale ? 409 : 400;
    throw new ApiError(
      statusCode,
      eligibility.blockers[0]?.message ||
        "Verification report has unresolved conditions blocking final sign-off.",
      eligibility.blockers
    );
  }

  if (acknowledgeLimitations !== true) {
    throw new ApiError(
      400,
      "Reviewer must explicitly acknowledge advisory verification limitations before final sign-off."
    );
  }

  if (
    eligibility.requiresUnresolvedRisksAcknowledgement &&
    acknowledgeUnresolvedRisks !== true
  ) {
    throw new ApiError(
      400,
      "Reviewer must explicitly acknowledge remaining unverified/disputed claims or conflict risks before final sign-off."
    );
  }

  const targetVersion =
    expectedVersion !== undefined && expectedVersion !== null
      ? Number(expectedVersion)
      : report.reviewVersion || 0;

  if (targetVersion !== (report.reviewVersion || 0)) {
    throw new ApiError(
      409,
      "Concurrent update detected on verification report before sign-off."
    );
  }

  const cleanNotes = stripUnsafeHtmlAndCode(String(notes || "")).slice(0, 1500);
  const now = new Date();
  const signOffSnapshotHash = computeSignOffSnapshotHash({
    report,
    articleSnapshotHash: currentHash,
    claims,
    evidenceList,
  });

  const claimCounts = buildClaimCounts(claims);
  const overallStatus = deriveReportOverallStatus(claimCounts, claims);

  const historyEntry = {
    signedOffBy: userId,
    signedOffAt: now,
    notes: cleanNotes,
    snapshotHash: signOffSnapshotHash,
    articleSnapshotHash: currentHash,
    acknowledgedLimitations: true,
    acknowledgedUnverifiedClaims: Boolean(acknowledgeUnresolvedRisks),
    claimSummarySnapshot: claimCounts,
  };

  const signedOffReport = await VerificationReport.findOneAndUpdate(
    {
      _id: report._id,
      organization: organizationId,
      reviewVersion: targetVersion,
      reviewStatus: { $ne: REPORT_REVIEW_STATUSES.SIGNED_OFF },
    },
    {
      $set: {
        reviewStatus: REPORT_REVIEW_STATUSES.SIGNED_OFF,
        humanReviewedBy: userId,
        humanReviewedAt: now,
        humanDecisionNotes: cleanNotes,
        signOffSnapshotHash,
        claimCounts,
        overallStatus,
      },
      $inc: { reviewVersion: 1 },
      $push: { signOffHistory: historyEntry },
    },
    { new: true }
  );

  if (!signedOffReport) {
    throw new ApiError(
      409,
      "Report state changed concurrently; final sign-off was not applied."
    );
  }

  // Atomically update Article.verificationSummary sign-off fields under monotonic guard; NEVER auto-approve/publish Article.
  await Article.updateOne(
    buildReportPromotionArticleFence({
      organizationId,
      articleId: article._id,
      reportId: signedOffReport._id,
      reportReviewVersion: signedOffReport.reviewVersion,
      reportCreatedAt: signedOffReport.createdAt,
    }),
    {
      $set: {
        "verificationSummary.latestReport": signedOffReport._id,
        "verificationSummary.latestReportCreatedAt":
          signedOffReport.createdAt || now,
        "verificationSummary.reportReviewVersion":
          signedOffReport.reviewVersion,
        "verificationSummary.overallStatus": overallStatus,
        "verificationSummary.claimCounts": {
          total: claimCounts.total,
          verified: claimCounts.verified,
          contradicted: claimCounts.contradicted,
          unverified: claimCounts.unverified,
        },
        "verificationSummary.humanSignOffBy": userId,
        "verificationSummary.humanSignOffAt": now,
      },
    }
  );

  await Promise.all([
    VerificationActivity.create({
      organization: organizationId,
      report: signedOffReport._id,
      article: article._id,
      actor: userId,
      action: "report.signed_off",
      summary: "Verification report completed final human editorial sign-off.",
      details: {
        signOffSnapshotHash,
        articleSnapshotHash: currentHash,
        overallStatus,
        claimCounts,
      },
    }),
    EditorialActivity.create({
      organization: organizationId,
      actor: userId,
      article: article._id,
      action: "verification_signed_off",
      summary: `Completed final verification sign-off for "${article.title}" (editorial approval remains separate)`,
      metadata: {
        reportId: signedOffReport._id.toString(),
        signOffSnapshotHash,
        overallStatus,
      },
    }),
  ]);

  return {
    report: formatSafeReport(signedOffReport),
    signOffSnapshotHash,
    articleStatusPreserved: article.status,
  };
};

/**
 * Lists append-only VerificationActivity entries for a report.
 */
export const listReportActivities = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
  limit = 50,
}) => {
  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    reportId: report._id,
    userId,
    membershipRole,
    action: "view",
  });

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 100);

  const activities = await VerificationActivity.find({
    organization: organizationId,
    report: report._id,
  })
    .populate("actor", "fullName email role")
    .sort({ createdAt: -1 })
    .limit(safeLimit);

  return { activities };
};
