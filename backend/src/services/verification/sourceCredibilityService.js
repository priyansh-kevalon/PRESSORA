import { PERMISSIONS, roleHasPermission } from "../../config/permissions.js";
import EditorialActivity from "../../models/EditorialActivity.js";
import NewsSource, {
  SOURCE_RELIABILITY_RATINGS,
} from "../../models/NewsSource.js";
import SourceCredibility, {
  CREDIBILITY_TIERS,
  isValidHostname,
} from "../../models/SourceCredibility.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import VerificationEvidence, {
  EVIDENCE_STANCES,
} from "../../models/VerificationEvidence.js";
import ApiError from "../../utils/ApiError.js";
import { buildSafeRegexFilter } from "../../utils/regexHelper.js";
import {
  assertValidObjectId,
  extractNormalizedDomain,
} from "./verificationAccessHelper.js";

const MIN_EVIDENCE_FOR_AUTO_TRUST = 3;

const SCORE_BASIS = Object.freeze({
  BASELINE_DEFAULT: "baseline_default",
  SOURCE_AUDIT: "source_audit",
  EVIDENCE_HISTORY: "evidence_history",
  EDITORIAL_OVERRIDE: "editorial_override",
});

const clampScore = (score) =>
  Math.max(0, Math.min(100, Math.round(Number(score) || 0)));

const findMatchingNewsSource = async ({
  organizationId,
  domain,
  newsSourceId = null,
}) => {
  if (newsSourceId) {
    assertValidObjectId(newsSourceId, "News source");
    const byId = await NewsSource.findOne({
      _id: newsSourceId,
      organization: organizationId,
    });
    if (byId) return byId;
  }

  if (!domain) return null;

  const domainPattern = buildSafeRegexFilter(domain, 200);
  if (!domainPattern) return null;

  const candidates = await NewsSource.find({
    organization: organizationId,
    $or: [
      { websiteUrl: domainPattern },
      { feedUrl: domainPattern },
      { normalizedFeedUrl: domainPattern },
    ],
  }).limit(10);

  return (
    candidates.find((source) => {
      const feedDomain = extractNormalizedDomain(
        source.normalizedFeedUrl || source.feedUrl
      );
      const webDomain = extractNormalizedDomain(source.websiteUrl);
      return feedDomain === domain || webDomain === domain;
    }) || null
  );
};

const getDomainEvidenceStats = async ({ organizationId, domain }) => {
  if (!domain) {
    return {
      supporting: 0,
      contradicting: 0,
      neutral: 0,
      totalEvaluated: 0,
    };
  }

  const rows = await VerificationEvidence.aggregate([
    {
      $match: {
        organization: organizationId,
        domain,
      },
    },
    {
      $group: {
        _id: "$stance",
        count: { $sum: 1 },
      },
    },
  ]);

  let supporting = 0;
  let contradicting = 0;
  let neutral = 0;

  for (const row of rows) {
    if (row._id === EVIDENCE_STANCES.SUPPORTING) supporting = row.count;
    else if (row._id === EVIDENCE_STANCES.CONTRADICTING)
      contradicting = row.count;
    else if (row._id === EVIDENCE_STANCES.NEUTRAL_CONTEXT) neutral = row.count;
  }

  return {
    supporting,
    contradicting,
    neutral,
    totalEvaluated: supporting + contradicting + neutral,
  };
};

/**
 * Deterministically derives a baseline or evidence-backed credibility profile
 * from real recorded source audits and evidence counts (never fabricates metrics).
 */
export const computeDeterministicCredibility = ({
  existingRecord = null,
  newsSource = null,
  evidenceStats = { supporting: 0, contradicting: 0, neutral: 0, totalEvaluated: 0 },
}) => {
  const { supporting, contradicting, totalEvaluated } = evidenceStats;
  const decisiveCount = supporting + contradicting;

  // Respect explicit human Admin/Editor credibility reviews above automated heuristics.
  if (existingRecord?.reviewedBy && existingRecord?.reviewedAt) {
    return {
      tier: existingRecord.tier,
      score: clampScore(existingRecord.credibilityScore),
      scoreBasis: SCORE_BASIS.EDITORIAL_OVERRIDE,
      isBaselineOnly: false,
      hasVerifiedEvidenceHistory: totalEvaluated > 0,
      advisoryNote:
        "Credibility tier reflects an explicit organization editorial assessment.",
    };
  }

  // Compute baseline signal from an audited NewsSource if linked in this organization.
  let sourceScore = 50;
  let sourceReviewedTrusted = false;
  let hasSourceAudit = false;

  if (newsSource) {
    hasSourceAudit = true;
    if (newsSource.reliabilityRating === SOURCE_RELIABILITY_RATINGS.UNRELIABLE) {
      sourceScore = 20;
    } else if (
      newsSource.reliabilityRating === SOURCE_RELIABILITY_RATINGS.TRUSTED
    ) {
      sourceReviewedTrusted = Boolean(newsSource.verifiedBy && newsSource.verifiedAt);
      sourceScore = sourceReviewedTrusted ? 78 : 65;
    } else {
      sourceScore = 50;
    }

    if (
      newsSource.failureCount >= 3 &&
      newsSource.failureCount > newsSource.successCount
    ) {
      sourceScore = clampScore(sourceScore - 15);
    }
  }

  // If genuine supporting/contradicting evidence exists, compute weighted evidence score.
  if (decisiveCount > 0) {
    const netSupportRatio = (supporting - contradicting * 1.5) / decisiveCount;
    const evidenceScore = clampScore(50 + netSupportRatio * 40);
    const blendedScore = hasSourceAudit
      ? clampScore(sourceScore * 0.35 + evidenceScore * 0.65)
      : evidenceScore;

    let tier = CREDIBILITY_TIERS.PENDING;
    if (contradicting > supporting || blendedScore < 35) {
      tier = CREDIBILITY_TIERS.UNRELIABLE;
    } else if (contradicting > 0 || blendedScore < 55) {
      tier = CREDIBILITY_TIERS.CAUTION;
    } else if (
      (supporting >= MIN_EVIDENCE_FOR_AUTO_TRUST || sourceReviewedTrusted) &&
      contradicting === 0 &&
      blendedScore >= 75
    ) {
      tier = CREDIBILITY_TIERS.TRUSTED;
    }

    return {
      tier,
      score: blendedScore,
      scoreBasis: SCORE_BASIS.EVIDENCE_HISTORY,
      isBaselineOnly: false,
      hasVerifiedEvidenceHistory: true,
      advisoryNote:
        tier === CREDIBILITY_TIERS.TRUSTED
          ? "Score reflects recorded supporting evidence with zero contradicting evidence."
          : "Automated trust classification requires sufficient corroborating evidence or explicit editorial verification.",
    };
  }

  if (hasSourceAudit) {
    let tier = CREDIBILITY_TIERS.PENDING;
    if (newsSource.reliabilityRating === SOURCE_RELIABILITY_RATINGS.UNRELIABLE) {
      tier = CREDIBILITY_TIERS.UNRELIABLE;
    } else if (sourceScore < 45) {
      tier = CREDIBILITY_TIERS.CAUTION;
    } else if (sourceReviewedTrusted) {
      tier = CREDIBILITY_TIERS.TRUSTED;
    }

    return {
      tier,
      score: sourceScore,
      scoreBasis: SCORE_BASIS.SOURCE_AUDIT,
      isBaselineOnly: true,
      hasVerifiedEvidenceHistory: false,
      advisoryNote:
        "Baseline credibility derived from organization NewsSource configuration and fetch history; no claim-evidence history recorded yet.",
    };
  }

  return {
    tier: CREDIBILITY_TIERS.PENDING,
    score: 50,
    scoreBasis: SCORE_BASIS.BASELINE_DEFAULT,
    isBaselineOnly: true,
    hasVerifiedEvidenceHistory: false,
    advisoryNote:
      "Baseline default neutral score (50). No prior NewsSource audit or claim evidence exists for this domain in your organization.",
  };
};

/**
 * Assesses domain credibility strictly within an organization using real DB data.
 */
export const assessDomainCredibility = async ({
  organizationId,
  domainOrUrl,
  newsSourceId = null,
}) => {
  assertValidObjectId(organizationId, "Organization");

  const domain = extractNormalizedDomain(domainOrUrl);
  if (!domain) {
    throw new ApiError(400, "A valid HTTP/HTTPS URL or domain hostname is required.");
  }

  const [existingRecord, newsSource, evidenceStats] = await Promise.all([
    SourceCredibility.findOne({ organization: organizationId, domain }),
    findMatchingNewsSource({ organizationId, domain, newsSourceId }),
    getDomainEvidenceStats({ organizationId, domain }),
  ]);

  const evaluation = computeDeterministicCredibility({
    existingRecord,
    newsSource,
    evidenceStats,
  });

  return {
    domain,
    credibilityId: existingRecord?._id?.toString() || null,
    displayName: existingRecord?.displayName || newsSource?.name || domain,
    tier: evaluation.tier,
    credibilityScore: evaluation.score,
    scoreBasis: evaluation.scoreBasis,
    isBaselineOnly: evaluation.isBaselineOnly,
    hasVerifiedEvidenceHistory: evaluation.hasVerifiedEvidenceHistory,
    advisoryNote: evaluation.advisoryNote,
    evidenceStats,
    newsSourceSummary: newsSource
      ? {
          id: newsSource._id.toString(),
          name: newsSource.name,
          reliabilityRating: newsSource.reliabilityRating,
          successCount: newsSource.successCount,
          failureCount: newsSource.failureCount,
          isActive: newsSource.isActive,
        }
      : null,
    editorialAssessment: existingRecord?.reviewedAt
      ? {
          notes: existingRecord.editorialAssessmentNotes || "",
          reviewedBy: existingRecord.reviewedBy?.toString() || null,
          reviewedAt: existingRecord.reviewedAt,
        }
      : null,
  };
};

/**
 * Recomputes and stores organization-scoped SourceCredibility metrics from
 * actual persisted VerificationEvidence counts without overwriting human reviews.
 */
export const syncDomainCredibilityFromEvidence = async ({
  organizationId,
  domainOrUrl,
  newsSourceId = null,
}) => {
  assertValidObjectId(organizationId, "Organization");
  const domain = extractNormalizedDomain(domainOrUrl);
  if (!domain) return null;

  const [existingRecord, newsSource, evidenceStats] = await Promise.all([
    SourceCredibility.findOne({ organization: organizationId, domain }),
    findMatchingNewsSource({ organizationId, domain, newsSourceId }),
    getDomainEvidenceStats({ organizationId, domain }),
  ]);

  const evaluation = computeDeterministicCredibility({
    existingRecord,
    newsSource,
    evidenceStats,
  });

  const updateFields = {
    supportedEvidenceCount: evidenceStats.supporting,
    contradictedEvidenceCount: evidenceStats.contradicting,
    totalEvaluatedCount: evidenceStats.totalEvaluated,
    ...(newsSource ? { newsSource: newsSource._id } : {}),
  };

  if (!existingRecord?.reviewedAt) {
    updateFields.tier = evaluation.tier;
    updateFields.credibilityScore = evaluation.score;
  }

  const doc = await SourceCredibility.findOneAndUpdate(
    { organization: organizationId, domain },
    {
      $set: updateFields,
      $setOnInsert: {
        organization: organizationId,
        domain,
        displayName: newsSource?.name || domain,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  return {
    record: doc,
    scoreBasis: evaluation.scoreBasis,
    isBaselineOnly: evaluation.isBaselineOnly,
  };
};

/**
 * Lists organization-scoped source credibility records with safe filtering.
 */
export const listOrganizationCredibility = async ({
  organizationId,
  tier = "",
  search = "",
  page = 1,
  limit = 20,
}) => {
  assertValidObjectId(organizationId, "Organization");

  const query = { organization: organizationId };
  if (tier && Object.values(CREDIBILITY_TIERS).includes(tier)) {
    query.tier = tier;
  }
  const regex = buildSafeRegexFilter(search, 120);
  if (regex) {
    query.$or = [{ domain: regex }, { displayName: regex }];
  }

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 50);
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);

  const total = await SourceCredibility.countDocuments(query);
  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);
  const currentPage = Math.min(safePage, totalPages);

  const items = await SourceCredibility.find(query)
    .populate("newsSource", "name reliabilityRating sourceType")
    .populate("reviewedBy", "fullName email")
    .sort({ credibilityScore: -1, domain: 1 })
    .skip((currentPage - 1) * safeLimit)
    .limit(safeLimit);

  return {
    items,
    pagination: {
      total,
      page: currentPage,
      limit: safeLimit,
      totalPages,
    },
  };
};

/**
 * Allows authorized Admins or Editors to manage/override organization-scoped
 * SourceCredibility assessments with full audit trail persistence.
 */
export const updateSourceCredibilityAssessment = async ({
  organizationId,
  userId,
  membershipRole,
  domain: rawDomain,
  tier,
  credibilityScore = null,
  displayName = "",
  editorialAssessmentNotes = "",
}) => {
  assertValidObjectId(organizationId, "Organization");
  assertValidObjectId(userId, "User");

  if (
    !roleHasPermission(membershipRole, PERMISSIONS.VERIFICATION_CREDIBILITY_MANAGE)
  ) {
    throw new ApiError(
      403,
      "Only Admins or Editors can manage organization source credibility ratings."
    );
  }

  const domain = extractNormalizedDomain(rawDomain);
  if (!domain || !isValidHostname(domain)) {
    throw new ApiError(400, "A valid hostname domain is required.");
  }

  if (!Object.values(CREDIBILITY_TIERS).includes(tier)) {
    throw new ApiError(400, "Invalid source credibility tier specified.");
  }

  const [existingRecord, newsSource, evidenceStats] = await Promise.all([
    SourceCredibility.findOne({ organization: organizationId, domain }),
    findMatchingNewsSource({ organizationId, domain }),
    getDomainEvidenceStats({ organizationId, domain }),
  ]);

  let nextScore = existingRecord?.credibilityScore ?? 50;
  if (credibilityScore !== null && credibilityScore !== undefined) {
    const parsedScore = Number(credibilityScore);
    if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      throw new ApiError(
        400,
        "Credibility score must be a number between 0 and 100."
      );
    }
    nextScore = clampScore(parsedScore);
  } else {
    const tierDefaults = {
      [CREDIBILITY_TIERS.TRUSTED]: 85,
      [CREDIBILITY_TIERS.PENDING]: 50,
      [CREDIBILITY_TIERS.CAUTION]: 40,
      [CREDIBILITY_TIERS.UNRELIABLE]: 15,
    };
    nextScore = tierDefaults[tier];
  }

  const updated = await SourceCredibility.findOneAndUpdate(
    { organization: organizationId, domain },
    {
      $set: {
        tier,
        credibilityScore: nextScore,
        displayName:
          String(displayName || "").trim().slice(0, 160) ||
          existingRecord?.displayName ||
          newsSource?.name ||
          domain,
        editorialAssessmentNotes: String(editorialAssessmentNotes || "")
          .trim()
          .slice(0, 1000),
        supportedEvidenceCount: evidenceStats.supporting,
        contradictedEvidenceCount: evidenceStats.contradicting,
        totalEvaluatedCount: evidenceStats.totalEvaluated,
        reviewedBy: userId,
        reviewedAt: new Date(),
        ...(newsSource ? { newsSource: newsSource._id } : {}),
      },
      $setOnInsert: {
        organization: organizationId,
        domain,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  await Promise.all([
    VerificationActivity.create({
      organization: organizationId,
      actor: userId,
      action: "credibility.updated",
      summary: `Updated source credibility for ${domain} to ${tier} (${nextScore}/100)`,
      details: {
        domain,
        tier,
        credibilityScore: nextScore,
        previousTier: existingRecord?.tier || null,
      },
    }),
    EditorialActivity.create({
      organization: organizationId,
      actor: userId,
      action: "verification_credibility_updated",
      summary: `Updated credibility profile for ${domain} (${tier})`,
      metadata: {
        domain,
        tier,
        credibilityScore: nextScore,
      },
    }),
  ]);

  return updated;
};
