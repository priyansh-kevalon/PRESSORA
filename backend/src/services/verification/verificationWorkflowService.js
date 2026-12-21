import crypto from "node:crypto";
import env from "../../config/env.js";
import Article from "../../models/Article.js";
import ArticleClaim, {
  CLAIM_AI_STATUSES,
  CLAIM_HUMAN_STATUSES,
} from "../../models/ArticleClaim.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import { USER_ROLES } from "../../models/User.js";
import { ORG_ROLE_KEYS } from "../../config/roles.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import VerificationEvidence from "../../models/VerificationEvidence.js";
import VerificationReport, {
  REPORT_REVIEW_STATUSES,
  VERIFICATION_AI_STATUSES,
  VERIFICATION_JOB_STATUSES,
  VERIFICATION_OVERALL_STATUSES,
  VERIFICATION_RISK_LEVELS,
  VERIFICATION_TRIGGER_MODES,
} from "../../models/VerificationReport.js";
import ApiError from "../../utils/ApiError.js";
import { signMediaUrlIfManaged } from "../../utils/mediaAccessUrl.js";
import { extractFactualClaimsForArticle } from "./claimExtractionService.js";
import { detectVerificationConflictsAndRumours } from "./conflictAndRumourService.js";
import {
  computeArticleSnapshotHash,
  runDeterministicArticleChecks,
} from "./deterministicSupportService.js";
import { collectArticleEvidence } from "./evidenceCollectionService.js";
import { assessClaimsAgainstEvidence } from "./factCheckEngineService.js";
import { inspectArticleMedia } from "./mediaVerificationService.js";
import {
  assertValidObjectId,
  assertVerificationArticleAccess,
  assertVerificationReportAccess,
} from "./verificationAccessHelper.js";
import {
  executeVerificationJob,
  registerVerificationJobProcessor,
} from "./verificationJobRunnerService.js";

/**
 * Strips internal worker lock fields from reports exposed via APIs.
 */
export const formatSafeReport = (reportDoc) => {
  if (!reportDoc) return null;
  const plain =
    typeof reportDoc.toObject === "function"
      ? reportDoc.toObject()
      : { ...reportDoc };
  delete plain.lockOwner;
  delete plain.lockUntil;
  delete plain.leaseEpoch;
  delete plain.activeWorkflowSlot;
  delete plain.__v;
  const orgId = plain.organization?._id
    ? plain.organization._id.toString()
    : plain.organization?.toString() || "";
  if (
    plain.mediaVerificationSummary &&
    typeof plain.mediaVerificationSummary === "object" &&
    plain.mediaVerificationSummary.imageUrl
  ) {
    plain.mediaVerificationSummary = {
      ...plain.mediaVerificationSummary,
      imageUrl: signMediaUrlIfManaged(
        plain.mediaVerificationSummary.imageUrl,
        orgId
      ),
    };
  }
  return {
    ...plain,
    id: plain._id?.toString(),
  };
};

const createLeaseLostError = (
  message = "Verification worker lost active job lease ownership."
) => {
  const err = new ApiError(409, message);
  err.code = "LEASE_LOST";
  return err;
};

/**
 * Verifies that the job signal is not aborted and the MongoDB lease on the
 * running VerificationReport still belongs to this worker & monotonic epoch.
 */
const assertActiveReportLease = async ({
  reportId,
  organizationId,
  lockOwner,
  leaseEpoch = undefined,
  signal = null,
}) => {
  if (signal?.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : createLeaseLostError("Verification job was aborted.");
  }

  if (!lockOwner) {
    throw createLeaseLostError("Verification worker has no valid lease owner.");
  }

  const active = await VerificationReport.findOne({
    _id: reportId,
    organization: organizationId,
    jobStatus: VERIFICATION_JOB_STATUSES.RUNNING,
    lockOwner,
    ...(leaseEpoch !== undefined ? { leaseEpoch } : {}),
  }).select("_id lockUntil");

  if (!active || (active.lockUntil && active.lockUntil < new Date())) {
    throw createLeaseLostError();
  }
};

/**
 * Builds an atomic MongoDB filter ensuring an Article verificationSummary update
 * for the active report cannot overwrite a newer monotonic reportReviewVersion.
 */
export const buildSameReportArticleFence = ({
  organizationId,
  articleId,
  reportId,
  reportReviewVersion,
}) => ({
  _id: articleId,
  organization: organizationId,
  "verificationSummary.latestReport": reportId,
  $or: [
    {
      "verificationSummary.reportReviewVersion": {
        $lt: reportReviewVersion,
      },
    },
    { "verificationSummary.reportReviewVersion": { $exists: false } },
    { "verificationSummary.reportReviewVersion": null },
  ],
});

/**
 * Builds an atomic MongoDB filter allowing initialization, newer-version
 * updates for the same report, or strict total-order promotion to a newer report.
 */
export const buildReportPromotionArticleFence = ({
  organizationId,
  articleId,
  reportId,
  reportReviewVersion,
  reportCreatedAt = null,
}) => ({
  _id: articleId,
  organization: organizationId,
  $or: [
    { "verificationSummary.latestReport": null },
    { "verificationSummary.latestReport": { $exists: false } },
    {
      "verificationSummary.latestReport": reportId,
      $or: [
        {
          "verificationSummary.reportReviewVersion": {
            $lt: reportReviewVersion,
          },
        },
        { "verificationSummary.reportReviewVersion": { $exists: false } },
        { "verificationSummary.reportReviewVersion": null },
      ],
    },
    {
      "verificationSummary.latestReport": { $ne: reportId },
      $or: [
        { "verificationSummary.latestReportCreatedAt": null },
        { "verificationSummary.latestReportCreatedAt": { $exists: false } },
        ...(reportCreatedAt
          ? [
              {
                "verificationSummary.latestReportCreatedAt": {
                  $lt: reportCreatedAt,
                },
              },
              {
                "verificationSummary.latestReportCreatedAt": reportCreatedAt,
                "verificationSummary.latestReport": { $lt: reportId },
              },
            ]
          : []),
      ],
    },
  ],
});

export const buildClaimCounts = (claims = []) => {
  const counts = {
    total: claims.length,
    verified: 0,
    supported: 0,
    partiallySupported: 0,
    contradicted: 0,
    unverified: 0,
    inconclusive: 0,
  };

  for (const claim of claims) {
    if (claim.humanStatus === CLAIM_HUMAN_STATUSES.VERIFIED) {
      counts.verified += 1;
    }

    const humanNegative = [
      CLAIM_HUMAN_STATUSES.FALSE,
      CLAIM_HUMAN_STATUSES.CONTRADICTED,
      CLAIM_HUMAN_STATUSES.DISPUTED,
    ].includes(claim.humanStatus);

    const humanPartial = [
      CLAIM_HUMAN_STATUSES.PARTIALLY_VERIFIED,
      CLAIM_HUMAN_STATUSES.PARTIALLY_SUPPORTED,
    ].includes(claim.humanStatus);

    if (claim.aiStatus === CLAIM_AI_STATUSES.SUPPORTED) {
      counts.supported += 1;
    } else if (
      claim.aiStatus === CLAIM_AI_STATUSES.PARTIALLY_SUPPORTED ||
      humanPartial
    ) {
      counts.partiallySupported += 1;
    } else if (
      humanNegative ||
      claim.aiStatus === CLAIM_AI_STATUSES.CONTRADICTED
    ) {
      counts.contradicted += 1;
    } else if (claim.aiStatus === CLAIM_AI_STATUSES.INCONCLUSIVE) {
      counts.inconclusive += 1;
    } else {
      counts.unverified += 1;
    }
  }

  return counts;
};

export const deriveReportOverallStatus = (claimCounts, claims = []) => {
  const hasHumanContradiction = claims.some((c) =>
    [
      CLAIM_HUMAN_STATUSES.FALSE,
      CLAIM_HUMAN_STATUSES.CONTRADICTED,
      CLAIM_HUMAN_STATUSES.DISPUTED,
    ].includes(c.humanStatus)
  );
  if (claimCounts.contradicted > 0 || hasHumanContradiction) {
    return VERIFICATION_OVERALL_STATUSES.FLAGGED_CONTRADICTIONS;
  }
  if (claimCounts.total > 0 && claimCounts.verified === claimCounts.total) {
    return VERIFICATION_OVERALL_STATUSES.VERIFIED_BY_HUMAN;
  }
  const hasPartialOrVerified =
    claimCounts.verified > 0 ||
    claims.some((c) =>
      [
        CLAIM_HUMAN_STATUSES.VERIFIED,
        CLAIM_HUMAN_STATUSES.PARTIALLY_VERIFIED,
        CLAIM_HUMAN_STATUSES.PARTIALLY_SUPPORTED,
      ].includes(c.humanStatus)
    );
  if (hasPartialOrVerified) {
    return VERIFICATION_OVERALL_STATUSES.PARTIALLY_VERIFIED;
  }
  if (
    claims.length > 0 &&
    claims.every((c) =>
      [
        CLAIM_HUMAN_STATUSES.UNABLE_TO_VERIFY,
        CLAIM_HUMAN_STATUSES.UNVERIFIED,
      ].includes(c.humanStatus)
    )
  ) {
    return VERIFICATION_OVERALL_STATUSES.UNVERIFIED;
  }
  return VERIFICATION_OVERALL_STATUSES.PENDING_REVIEW;
};

/**
 * Core leased processor invoked inside executeVerificationJob for a claimed
 * VerificationReport. Enforces strict lease ownership fencing before every write
 * and preserves original Article content & human review decisions.
 */
export const processVerificationReportCore = async (
  claimedReport,
  {
    actorId = claimedReport.triggeredBy,
    membershipRole = USER_ROLES.EDITOR,
    editorUrls = [],
    officialNotes = [],
    signal = null,
  } = {}
) => {
  const organizationId = claimedReport.organization;
  const articleId = claimedReport.article;
  const lockOwner = String(claimedReport.lockOwner || "").trim();
  const leaseEpoch = claimedReport.leaseEpoch;

  const ensureOwnership = () =>
    assertActiveReportLease({
      reportId: claimedReport._id,
      organizationId,
      lockOwner,
      leaseEpoch,
      signal,
    });

  await ensureOwnership();

  const article = await Article.findOne({
    _id: articleId,
    organization: organizationId,
  });
  if (!article) {
    throw new ApiError(404, "Target article not found in this organization.");
  }

  // 1. Grounded evidence collection & media inspection (Stage 2 reuse)
  const evidenceBundle = await collectArticleEvidence({
    organizationId,
    reportId: claimedReport._id,
    articleId: article._id,
    userId: actorId,
    membershipRole,
    editorUrls,
    officialNotes,
  });

  await ensureOwnership();

  const mediaSummary = await inspectArticleMedia({
    organizationId,
    articleId: article._id,
    userId: actorId,
    membershipRole,
    reportId: claimedReport._id,
  });

  await ensureOwnership();

  // 2. Factual claim extraction (never fabricates if AI unavailable)
  const extraction = await extractFactualClaimsForArticle({
    article,
    maxClaims: env.verification.maxClaimsPerArticle,
  });

  await ensureOwnership();

  const existingClaims = await ArticleClaim.find({
    organization: organizationId,
    report: claimedReport._id,
    article: article._id,
  }).sort({ claimIndex: 1 });

  let persistedClaims = [...existingClaims];

  if (extraction.status === "completed") {
    for (let idx = 0; idx < extraction.claims.length; idx += 1) {
      await ensureOwnership();

      const candidate = extraction.claims[idx];
      const existingMatch = existingClaims.find(
        (c) =>
          c.claimText.toLowerCase() === candidate.claimText.toLowerCase()
      );
      if (existingMatch) {
        // Never overwrite human verification fields on an existing claim
        continue;
      }

      const createdClaim = await ArticleClaim.create({
        organization: organizationId,
        report: claimedReport._id,
        article: article._id,
        claimIndex: persistedClaims.length,
        claimText: candidate.claimText,
        claimCategory: candidate.claimCategory,
        sourceSentence: candidate.sourceSentence,
        importance: candidate.importance,
        extractionStatus: candidate.extractionStatus,
      });
      persistedClaims.push(createdClaim);
    }

    await ensureOwnership();

    await VerificationActivity.create({
      organization: organizationId,
      report: claimedReport._id,
      article: article._id,
      actor: actorId,
      action: "claims.extracted",
      summary: `Extracted ${extraction.claims.length} verifiable claim(s) from article copy.`,
      details: {
        extractedCount: extraction.claims.length,
        excludedNonFactual: extraction.excludedCount,
        deduplicated: extraction.deduplicatedCount,
        untraceableRejected: extraction.untraceableRejectedCount,
      },
    });
  } else {
    await VerificationActivity.create({
      organization: organizationId,
      report: claimedReport._id,
      article: article._id,
      actor: actorId,
      action: "report.unavailable",
      summary:
        "AI provider is unavailable; deterministic checks and grounded evidence remain accessible without fabricated verdicts.",
      details: { aiConfigured: false },
    });
  }

  await ensureOwnership();

  const evidenceList = await VerificationEvidence.find({
    organization: organizationId,
    report: claimedReport._id,
    article: article._id,
  }).sort({ createdAt: -1 });

  // 3. AI claim assessment strictly grounded to retrieved evidence IDs
  let aiStatus = VERIFICATION_AI_STATUSES.UNAVAILABLE;
  let aiProvider = extraction.provider || "";
  let aiModel = extraction.model || "";
  let aiConfidenceScore = null;
  let assessmentOutcome = {
    status: extraction.status,
    preservedHumanDecisions: [],
    rejectedReferenceCount: 0,
    fabricatedUrlCount: 0,
  };

  if (extraction.status === "completed") {
    assessmentOutcome = await assessClaimsAgainstEvidence({
      organizationId,
      reportId: claimedReport._id,
      claims: persistedClaims,
      evidenceList,
      assertLeaseValid: ensureOwnership,
    });

    await ensureOwnership();

    if (assessmentOutcome.status === "completed") {
      aiStatus = VERIFICATION_AI_STATUSES.COMPLETED;
      aiProvider = assessmentOutcome.provider || aiProvider;
      aiModel = assessmentOutcome.model || aiModel;
      aiConfidenceScore = assessmentOutcome.advisoryAverageConfidence;

      await VerificationActivity.create({
        organization: organizationId,
        report: claimedReport._id,
        article: article._id,
        actor: actorId,
        action: "claims.ai_assessed",
        summary: `Completed advisory AI evaluation for ${persistedClaims.length} claim(s).`,
        details: {
          rejectedReferenceCount: assessmentOutcome.rejectedReferenceCount,
          fabricatedUrlCount: assessmentOutcome.fabricatedUrlCount,
          preservedHumanCount: assessmentOutcome.preservedHumanDecisions.length,
        },
      });

      if (assessmentOutcome.preservedHumanDecisions.length > 0) {
        await VerificationActivity.create({
          organization: organizationId,
          report: claimedReport._id,
          article: article._id,
          actor: actorId,
          action: "human.decision_preserved",
          summary: `Preserved ${assessmentOutcome.preservedHumanDecisions.length} prior human editorial claim decision(s).`,
          details: {
            decisions: assessmentOutcome.preservedHumanDecisions,
          },
        });
      }
    }
  }

  await ensureOwnership();

  // Re-load claims cleanly after AI assessments
  const finalClaims = await ArticleClaim.find({
    organization: organizationId,
    report: claimedReport._id,
    article: article._id,
  }).sort({ claimIndex: 1 });

  // 4. Deterministic checks & conflict/rumour analysis
  const deterministicFindings = runDeterministicArticleChecks({
    article,
    claims: finalClaims,
    evidenceList,
  });

  const conflictAnalysis = detectVerificationConflictsAndRumours({
    article,
    claims: finalClaims,
    evidenceList,
  });

  if (conflictAnalysis.conflictAlerts.length > 0) {
    await ensureOwnership();
    await VerificationActivity.create({
      organization: organizationId,
      report: claimedReport._id,
      article: article._id,
      actor: actorId,
      action: "conflicts.detected",
      summary: `Detected ${conflictAnalysis.conflictAlerts.length} potential conflict alert(s) for editorial review.`,
      details: {
        conflictCount: conflictAnalysis.conflictAlerts.length,
        rumourSignalCount: conflictAnalysis.rumourSignals.length,
        riskLevel: conflictAnalysis.riskLevel,
      },
    });
  }

  const claimCounts = buildClaimCounts(finalClaims);

  // Determine conservative advisory overallStatus (never auto-marks verified_by_human)
  const overallStatus = deriveReportOverallStatus(claimCounts, finalClaims);

  const hadInaccessibleSources =
    (evidenceBundle.inaccessibleUrls?.length || 0) > 0 ||
    mediaSummary.status === "failed";

  let jobStatus = VERIFICATION_JOB_STATUSES.COMPLETED;
  if (aiStatus === VERIFICATION_AI_STATUSES.UNAVAILABLE) {
    jobStatus = VERIFICATION_JOB_STATUSES.UNAVAILABLE;
  } else if (hadInaccessibleSources) {
    jobStatus = VERIFICATION_JOB_STATUSES.PARTIAL;
  }

  const advisorySummary =
    aiStatus === VERIFICATION_AI_STATUSES.UNAVAILABLE
      ? "AI verification is currently unavailable. Deterministic structural checks, media inspection, and grounded evidence remain available; human editorial review is required."
      : `Advisory assessment completed for ${claimCounts.total} claim(s) across ${evidenceList.length} evidence item(s). Human editorial sign-off remains mandatory before approval or publication.`;

  await ensureOwnership();

  const shouldInvalidateSelfSignOff =
    claimedReport.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF;
  const selfInvalidationReason =
    "Verification report was re-processed; previous human sign-off invalidated pending re-review.";
  const lastSignOffIdx = Math.max(
    (claimedReport.signOffHistory?.length || 0) - 1,
    0
  );
  const invalidationFields = shouldInvalidateSelfSignOff
    ? {
        reviewStatus: REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED,
        readyForSignOffBy: null,
        readyForSignOffAt: null,
        ...(claimedReport.signOffHistory?.length > 0
          ? {
              [`signOffHistory.${lastSignOffIdx}.invalidatedAt`]: new Date(),
              [`signOffHistory.${lastSignOffIdx}.invalidatedBy`]: actorId,
              [`signOffHistory.${lastSignOffIdx}.invalidationReason`]:
                selfInvalidationReason,
            }
          : {}),
      }
    : {};

  // Fenced update: requires active RUNNING lease with matching lockOwner & leaseEpoch.
  // Always increments reviewVersion monotonically so Article summary writes stay fenced.
  const finalizedReport = await VerificationReport.findOneAndUpdate(
    {
      _id: claimedReport._id,
      organization: organizationId,
      jobStatus: VERIFICATION_JOB_STATUSES.RUNNING,
      lockOwner,
      ...(leaseEpoch !== undefined ? { leaseEpoch } : {}),
    },
    {
      $set: {
        aiStatus,
        provider: aiProvider,
        model: aiModel,
        overallStatus,
        riskLevel:
          conflictAnalysis.riskLevel || VERIFICATION_RISK_LEVELS.MEDIUM,
        rumourRiskScore: conflictAnalysis.rumourRiskScore,
        aiConfidenceScore,
        advisorySummary,
        claimCounts,
        conflictAlerts: conflictAnalysis.conflictAlerts,
        rumourSignals: conflictAnalysis.rumourSignals,
        deterministicFindings: {
          missingAttribution: deterministicFindings.missingAttribution,
          missingPublicationDate: deterministicFindings.missingPublicationDate,
          missingLocationDetails: deterministicFindings.missingLocationDetails,
          missingEvidenceCount: deterministicFindings.missingEvidenceCount,
          unresolvedEvidenceCount: deterministicFindings.unresolvedEvidenceCount,
          duplicateClaimCount: deterministicFindings.duplicateClaimCount,
          inconsistencies: deterministicFindings.inconsistencies,
          warnings: deterministicFindings.warnings,
          checkedAt: deterministicFindings.checkedAt,
        },
        ...invalidationFields,
      },
      $inc: { reviewVersion: 1 },
    },
    { new: true }
  );

  if (!finalizedReport) {
    throw createLeaseLostError(
      "Verification worker lost job lease before saving report findings."
    );
  }

  // Atomically update Article.verificationSummary only if no newer report/version won.
  const clearStaleSignOff =
    shouldInvalidateSelfSignOff ||
    finalizedReport.reviewStatus !== REPORT_REVIEW_STATUSES.SIGNED_OFF ||
    (Boolean(article.verificationSummary?.humanSignOffBy) &&
      article.verificationSummary?.latestReport?.toString() !==
        finalizedReport._id.toString());

  await Article.updateOne(
    buildReportPromotionArticleFence({
      organizationId,
      articleId: article._id,
      reportId: finalizedReport._id,
      reportReviewVersion: finalizedReport.reviewVersion,
      reportCreatedAt: finalizedReport.createdAt,
    }),
    {
      $set: {
        "verificationSummary.latestReport": finalizedReport._id,
        "verificationSummary.latestReportCreatedAt":
          finalizedReport.createdAt || new Date(),
        "verificationSummary.reportReviewVersion":
          finalizedReport.reviewVersion,
        "verificationSummary.overallStatus": overallStatus,
        "verificationSummary.riskLevel":
          conflictAnalysis.riskLevel || VERIFICATION_RISK_LEVELS.MEDIUM,
        "verificationSummary.confidenceScore": aiConfidenceScore,
        "verificationSummary.claimCounts": {
          total: claimCounts.total,
          verified: claimCounts.verified,
          contradicted: claimCounts.contradicted,
          unverified: claimCounts.unverified,
        },
        "verificationSummary.lastCheckedAt": new Date(),
        ...(clearStaleSignOff
          ? {
              "verificationSummary.humanSignOffBy": null,
              "verificationSummary.humanSignOffAt": null,
            }
          : {}),
      },
    }
  );

  if (shouldInvalidateSelfSignOff) {
    await VerificationActivity.create({
      organization: organizationId,
      report: claimedReport._id,
      article: article._id,
      actor: actorId,
      action: "report.signoff_invalidated",
      summary:
        "Previous verification sign-off invalidated after report re-processing.",
      details: { reason: selfInvalidationReason },
    });
  }

  const finalAction =
    jobStatus === VERIFICATION_JOB_STATUSES.UNAVAILABLE
      ? "report.unavailable"
      : jobStatus === VERIFICATION_JOB_STATUSES.PARTIAL
        ? "report.partial"
        : "report.completed";

  await Promise.all([
    VerificationActivity.create({
      organization: organizationId,
      report: claimedReport._id,
      article: article._id,
      actor: actorId,
      action: finalAction,
      summary: `Verification run finished with job status "${jobStatus}" (${claimCounts.total} claims, risk: ${conflictAnalysis.riskLevel}).`,
      details: {
        jobStatus,
        aiStatus,
        overallStatus,
        riskLevel: conflictAnalysis.riskLevel,
      },
    }),
    EditorialActivity.create({
      organization: organizationId,
      actor: actorId,
      article: article._id,
      action: `verification_${jobStatus}`,
      summary: `Ran verification checks for "${article.title}" (${jobStatus}; advisory risk: ${conflictAnalysis.riskLevel})`,
      metadata: {
        reportId: claimedReport._id.toString(),
        jobStatus,
        overallStatus,
        riskLevel: conflictAnalysis.riskLevel,
      },
    }),
  ]);

  return {
    jobStatus,
    claims: finalClaims,
    evidence: evidenceList,
    inaccessibleUrls: evidenceBundle.inaccessibleUrls || [],
    deterministicFindings,
    conflictAnalysis,
  };
};

// Register default background job processor cleanly
registerVerificationJobProcessor((report, execContext = {}) =>
  processVerificationReportCore(report, {
    actorId: report.triggeredBy,
    membershipRole: USER_ROLES.EDITOR,
    signal: execContext.signal || null,
  })
);

/**
 * Initiates or reuses an active VerificationReport for an article inside the org.
 */
export const requestArticleVerification = async ({
  organizationId,
  articleId,
  userId,
  membershipRole,
  triggerMode = VERIFICATION_TRIGGER_MODES.SYNC,
  editorUrls = [],
  officialNotes = [],
}) => {
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: "run",
  });

  const safeTriggerMode = Object.values(VERIFICATION_TRIGGER_MODES).includes(
    triggerMode
  )
    ? triggerMode
    : VERIFICATION_TRIGGER_MODES.SYNC;

  const snapshotHash = computeArticleSnapshotHash(article);

  const loadActiveReportResult = async (activeReport) => {
    const [claims, evidence] = await Promise.all([
      ArticleClaim.find({
        organization: organizationId,
        report: activeReport._id,
      }).sort({ claimIndex: 1 }),
      VerificationEvidence.find({
        organization: organizationId,
        report: activeReport._id,
      }).sort({ createdAt: -1 }),
    ]);

    return {
      report: formatSafeReport(activeReport),
      claims,
      evidence,
      reusedActiveReport: true,
    };
  };

  // Reuse existing active report (queued or running) instead of spawning duplicate concurrent jobs.
  const existingActive = await VerificationReport.findOne({
    organization: organizationId,
    article: article._id,
    jobStatus: {
      $in: [VERIFICATION_JOB_STATUSES.QUEUED, VERIFICATION_JOB_STATUSES.RUNNING],
    },
  }).sort({ createdAt: -1 });

  if (existingActive) {
    return loadActiveReportResult(existingActive);
  }

  let createdReport = null;
  try {
    createdReport = await VerificationReport.create({
      organization: organizationId,
      article: article._id,
      triggeredBy: userId,
      triggerMode: safeTriggerMode,
      jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
      activeWorkflowSlot: true,
      articleSnapshotHash: snapshotHash,
    });
  } catch (err) {
    // Partial unique index guards simultaneous requests from creating duplicate active jobs.
    if (err?.code === 11000) {
      const concurrentActive = await VerificationReport.findOne({
        organization: organizationId,
        article: article._id,
        jobStatus: {
          $in: [VERIFICATION_JOB_STATUSES.QUEUED, VERIFICATION_JOB_STATUSES.RUNNING],
        },
      }).sort({ createdAt: -1 });

      if (concurrentActive) {
        return loadActiveReportResult(concurrentActive);
      }
    }
    throw err;
  }

  await VerificationActivity.create({
    organization: organizationId,
    report: createdReport._id,
    article: article._id,
    actor: userId,
    action: "report.requested",
    summary: `Requested ${safeTriggerMode} verification run for "${article.title}".`,
    details: {
      snapshotHash,
      triggerMode: safeTriggerMode,
    },
  });

  if (safeTriggerMode === VERIFICATION_TRIGGER_MODES.ASYNC) {
    return {
      report: formatSafeReport(createdReport),
      claims: [],
      evidence: [],
      reusedActiveReport: false,
      queued: true,
    };
  }

  const workerId = `sync-${crypto.randomUUID().slice(0, 8)}`;
  const execution = await executeVerificationJob({
    reportId: createdReport._id,
    organizationId,
    workerId,
    handlerFn: (claimed, execContext = {}) =>
      processVerificationReportCore(claimed, {
        actorId: userId,
        membershipRole,
        editorUrls,
        officialNotes,
        signal: execContext.signal || null,
      }),
  });

  if (execution.failed) {
    throw execution.error;
  }

  const refreshedReport = await VerificationReport.findOne({
    _id: createdReport._id,
    organization: organizationId,
  });

  return {
    report: formatSafeReport(refreshedReport),
    claims: execution.outcome?.claims || [],
    evidence: execution.outcome?.evidence || [],
    inaccessibleUrls: execution.outcome?.inaccessibleUrls || [],
    deterministicChecks: execution.outcome?.deterministicFindings || null,
    conflictAnalysis: execution.outcome?.conflictAnalysis || null,
    reusedActiveReport: false,
    queued: false,
  };
};

/**
 * Retrieves latest verification state for an article (strictly org & role scoped).
 */
export const getLatestArticleVerification = async ({
  organizationId,
  articleId,
  userId,
  membershipRole,
}) => {
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: "view",
  });

  const latestReport = await VerificationReport.findOne({
    organization: organizationId,
    article: article._id,
    ...(membershipRole === ORG_ROLE_KEYS.VERIFICATION_OFFICER
      ? { assignedOfficer: userId }
      : {}),
  })
    .populate("triggeredBy", "fullName email")
    .populate("humanReviewedBy", "fullName email")
    .sort({ createdAt: -1 });

  if (!latestReport) {
    return {
      articleId: article._id.toString(),
      articleTitle: article.title,
      articleStatus: article.status,
      verificationSummary: article.verificationSummary,
      report: null,
      claims: [],
      evidence: [],
      activity: [],
    };
  }

  const [claims, evidence, activity] = await Promise.all([
    ArticleClaim.find({
      organization: organizationId,
      report: latestReport._id,
    }).sort({ claimIndex: 1 }),
    VerificationEvidence.find({
      organization: organizationId,
      report: latestReport._id,
    }).sort({ createdAt: -1 }),
    VerificationActivity.find({
      organization: organizationId,
      report: latestReport._id,
    })
      .populate("actor", "fullName email")
      .sort({ createdAt: -1 })
      .limit(30),
  ]);

  const currentSnapshotHash = computeArticleSnapshotHash(article);

  return {
    articleId: article._id.toString(),
    articleTitle: article.title,
    articleStatus: article.status,
    snapshotChangedSinceReport:
      currentSnapshotHash !== latestReport.articleSnapshotHash,
    verificationSummary: article.verificationSummary,
    report: formatSafeReport(latestReport),
    claims,
    evidence,
    activity,
  };
};

/**
 * Retrieves details for a specific VerificationReport cleanly enforcing org
 * and Journalist authorship access boundaries.
 */
export const getVerificationReportDetails = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
}) => {
  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });

  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    userId,
    membershipRole,
    action: "view",
    reportId: report._id,
  });

  const [claims, evidence, activity] = await Promise.all([
    ArticleClaim.find({
      organization: organizationId,
      report: report._id,
    }).sort({ claimIndex: 1 }),
    VerificationEvidence.find({
      organization: organizationId,
      report: report._id,
    }).sort({ createdAt: -1 }),
    VerificationActivity.find({
      organization: organizationId,
      report: report._id,
    })
      .populate("actor", "fullName email")
      .sort({ createdAt: -1 })
      .limit(30),
  ]);

  return {
    report: formatSafeReport(report),
    claims,
    evidence,
    activity,
  };
};

/**
 * Lists organization verification reports with Journalist own-article scoping.
 */
export const listVerificationReports = async ({
  organizationId,
  userId,
  membershipRole,
  status = "",
  riskLevel = "",
  articleId = "",
  page = 1,
  limit = 20,
}) => {
  assertValidObjectId(organizationId, "Organization");

  const query = { organization: organizationId };

  if (membershipRole === USER_ROLES.JOURNALIST) {
    const ownedArticles = await Article.find({
      organization: organizationId,
      author: userId,
    }).select("_id");
    const ownedIds = ownedArticles.map((a) => a._id);
    if (articleId) {
      assertValidObjectId(articleId, "Article");
      if (!ownedIds.some((id) => id.toString() === String(articleId))) {
        throw new ApiError(
          403,
          "Access denied. Journalists can only view verification reports for their own articles."
        );
      }
      query.article = articleId;
    } else {
      query.article = { $in: ownedIds };
    }
  } else if (membershipRole === ORG_ROLE_KEYS.VERIFICATION_OFFICER) {
    query.assignedOfficer = userId;
    if (articleId) {
      assertValidObjectId(articleId, "Article");
      const assignedReport = await VerificationReport.exists({
        organization: organizationId,
        article: articleId,
        assignedOfficer: userId,
      });
      if (!assignedReport) {
        throw new ApiError(403, "Article has no verification report assigned to this officer.");
      }
      query.article = articleId;
    }
  } else if (articleId) {
    assertValidObjectId(articleId, "Article");
    query.article = articleId;
  }

  if (status && Object.values(VERIFICATION_JOB_STATUSES).includes(status)) {
    query.jobStatus = status;
  }
  if (riskLevel && Object.values(VERIFICATION_RISK_LEVELS).includes(riskLevel)) {
    query.riskLevel = riskLevel;
  }

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 50);
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);

  const total = await VerificationReport.countDocuments(query);
  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);
  const currentPage = Math.min(safePage, totalPages);

  const docs = await VerificationReport.find(query)
    .populate("article", "title status section")
    .populate("triggeredBy", "fullName email")
    .populate("assignedOfficer", "fullName email")
    .sort({ createdAt: -1 })
    .skip((currentPage - 1) * safeLimit)
    .limit(safeLimit);

  return {
    reports: docs.map(formatSafeReport),
    pagination: {
      total,
      page: currentPage,
      limit: safeLimit,
      totalPages,
    },
  };
};

/**
 * Retries a failed, unavailable, or partial VerificationReport safely within
 * bounded retry limits without creating duplicate jobs.
 */
export const retryVerificationReport = async ({
  organizationId,
  reportId,
  userId,
  membershipRole,
  triggerMode = VERIFICATION_TRIGGER_MODES.SYNC,
}) => {
  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });

  await assertVerificationArticleAccess({
    organizationId,
    articleId: report.article,
    userId,
    membershipRole,
    action: "run",
    reportId: report._id,
  });

  if (
    [
      VERIFICATION_JOB_STATUSES.QUEUED,
      VERIFICATION_JOB_STATUSES.RUNNING,
      VERIFICATION_JOB_STATUSES.COMPLETED,
    ].includes(report.jobStatus)
  ) {
    throw new ApiError(
      400,
      `Verification report cannot be retried while in "${report.jobStatus}" state.`
    );
  }

  if ((report.retryCount || 0) >= (report.maxRetries ?? 2)) {
    throw new ApiError(
      400,
      "Maximum verification retry attempts reached for this report."
    );
  }

  const now = new Date();
  const hadActiveSignOff =
    report.reviewStatus === REPORT_REVIEW_STATUSES.SIGNED_OFF;
  const signOffInvalidationReason =
    "Verification report retry requested; previous sign-off invalidated before re-processing.";
  const lastSignOffIdx = Math.max((report.signOffHistory?.length || 0) - 1, 0);

  const retrySetFields = {
    jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
    activeWorkflowSlot: true,
    lockUntil: null,
    lockOwner: "",
    errorMessage: "",
    completedAt: null,
    lastFailedAt: now,
  };

  if (hadActiveSignOff) {
    retrySetFields.reviewStatus = REPORT_REVIEW_STATUSES.SIGNOFF_INVALIDATED;
    retrySetFields.readyForSignOffBy = null;
    retrySetFields.readyForSignOffAt = null;
    if (report.signOffHistory?.length > 0) {
      retrySetFields[`signOffHistory.${lastSignOffIdx}.invalidatedAt`] = now;
      retrySetFields[`signOffHistory.${lastSignOffIdx}.invalidatedBy`] = userId;
      retrySetFields[`signOffHistory.${lastSignOffIdx}.invalidationReason`] =
        signOffInvalidationReason;
    }
  }

  let requeued = null;
  try {
    requeued = await VerificationReport.findOneAndUpdate(
      {
        _id: report._id,
        organization: organizationId,
        jobStatus: {
          $in: [
            VERIFICATION_JOB_STATUSES.FAILED,
            VERIFICATION_JOB_STATUSES.UNAVAILABLE,
            VERIFICATION_JOB_STATUSES.PARTIAL,
          ],
        },
        retryCount: { $lt: report.maxRetries ?? 2 },
        reviewStatus: report.reviewStatus,
        reviewVersion: report.reviewVersion || 0,
      },
      {
        $inc: {
          retryCount: 1,
          ...(hadActiveSignOff ? { reviewVersion: 1 } : {}),
        },
        $set: retrySetFields,
      },
      { new: true }
    );
  } catch (err) {
    if (err?.code === 11000) {
      throw new ApiError(
        409,
        "Another verification report is already queued or running for this article."
      );
    }
    throw err;
  }

  if (!requeued) {
    throw new ApiError(
      409,
      "Verification report state changed or exceeded retry limits."
    );
  }

  if (hadActiveSignOff) {
    await Promise.all([
      Article.updateOne(
        buildSameReportArticleFence({
          organizationId,
          articleId: requeued.article,
          reportId: requeued._id,
          reportReviewVersion: requeued.reviewVersion,
        }),
        {
          $set: {
            "verificationSummary.reportReviewVersion": requeued.reviewVersion,
            "verificationSummary.humanSignOffBy": null,
            "verificationSummary.humanSignOffAt": null,
          },
        }
      ),
      VerificationActivity.create({
        organization: organizationId,
        report: requeued._id,
        article: requeued.article,
        actor: userId,
        action: "report.signoff_invalidated",
        summary:
          "Previous verification sign-off invalidated prior to report retry.",
        details: {
          reason: signOffInvalidationReason,
          retryCount: requeued.retryCount,
        },
      }),
    ]);
  }

  await VerificationActivity.create({
    organization: organizationId,
    report: requeued._id,
    article: requeued.article,
    actor: userId,
    action: "report.retried",
    summary: `Retry requested for verification report (${requeued.retryCount}/${requeued.maxRetries}).`,
    details: { retryCount: requeued.retryCount, maxRetries: requeued.maxRetries },
  });

  if (triggerMode === VERIFICATION_TRIGGER_MODES.ASYNC) {
    return {
      report: formatSafeReport(requeued),
      claims: [],
      evidence: [],
      queued: true,
    };
  }

  const workerId = `retry-${crypto.randomUUID().slice(0, 8)}`;
  const execution = await executeVerificationJob({
    reportId: requeued._id,
    organizationId,
    workerId,
    handlerFn: (claimed, execContext = {}) =>
      processVerificationReportCore(claimed, {
        actorId: userId,
        membershipRole,
        signal: execContext.signal || null,
      }),
  });

  if (execution.failed) {
    throw execution.error;
  }

  const refreshed = await VerificationReport.findOne({
    _id: requeued._id,
    organization: organizationId,
  });

  return {
    report: formatSafeReport(refreshed),
    claims: execution.outcome?.claims || [],
    evidence: execution.outcome?.evidence || [],
    queued: false,
  };
};
