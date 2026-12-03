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

export const CREDIBILITY_SCORE_BASIS = Object.freeze({
  BASELINE_DEFAULT: "baseline_default",
  SOURCE_AUDIT: "source_audit",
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

/**
 * Computes neutral citation usage statistics across organization reports.
 * Stance counts describe how a source related to draft claims and MUST NOT be
 * treated as proof of source trustworthiness.
 */
const getDomainEvidenceUsageStats = async ({ organizationId, domain }) => {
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
 * Deterministically evaluates domain trustworthiness strictly from independent
 * reliability signals:
 *  1) Explicit organization editorial overrides (reviewedBy + reviewedAt)
 *  2) Verified organization NewsSource audits & operational fetch health
 *  3) Neutral baseline default (50, pending) when no verified audit exists
 *
 * Evidence stance counts remain neutral metadata and never alter score or tier.
 */
export const computeDeterministicCredibility = ({
  existingRecord = null,
  newsSource = null,
}) => {
  if (existingRecord?.reviewedBy && existingRecord?.reviewedAt) {
    return {
      tier: existingRecord.tier,
      score: clampScore(existingRecord.credibilityScore),
      scoreBasis: CREDIBILITY_SCORE_BASIS.EDITORIAL_OVERRIDE,
      isBaselineOnly: false,
      advisoryNote:
        "Credibility tier and score reflect an explicit Admin/Editor assessment.",
    };
  }

  if (newsSource) {
    let sourceScore = 50;
    const isVerifiedTrustedSource =
      newsSource.reliabilityRating === SOURCE_RELIABILITY_RATINGS.TRUSTED &&
      Boolean(newsSource.verifiedBy && newsSource.verifiedAt);
    const hasPersistentFailures =
      newsSource.failureCount >= 3 &&
      newsSource.failureCount > newsSource.successCount;

    if (newsSource.reliabilityRating === SOURCE_RELIABILITY_RATINGS.UNRELIABLE) {
      sourceScore = 20;
    } else if (isVerifiedTrustedSource) {
      sourceScore = 80;
    } else if (
      newsSource.reliabilityRating === SOURCE_RELIABILITY_RATINGS.TRUSTED
    ) {
      // Unverified "trusted" rating without reviewer timestamp cannot auto-grant TRUSTED tier.
      sourceScore = 60;
    }

    if (hasPersistentFailures) {
      sourceScore = clampScore(sourceScore - 15);
    }

    let tier = CREDIBILITY_TIERS.PENDING;
    if (newsSource.reliabilityRating === SOURCE_RELIABILITY_RATINGS.UNRELIABLE) {
      tier = CREDIBILITY_TIERS.UNRELIABLE;
    } else if (sourceScore < 45) {
      tier = CREDIBILITY_TIERS.CAUTION;
    } else if (isVerifiedTrustedSource && !hasPersistentFailures) {
      tier = CREDIBILITY_TIERS.TRUSTED;
    }

    return {
      tier,
      score: sourceScore,
      scoreBasis: CREDIBILITY_SCORE_BASIS.SOURCE_AUDIT,
      isBaselineOnly: !isVerifiedTrustedSource && tier === CREDIBILITY_TIERS.PENDING,
      advisoryNote: isVerifiedTrustedSource
        ? hasPersistentFailures
          ? "Organization NewsSource was previously verified, but persistent fetch failures lowered operational health to caution."
          : "Credibility reflects an Admin/Editor-verified NewsSource inside this organization."
        : "Baseline credibility derived from unverified NewsSource configuration and fetch history; explicit editorial verification is required for trusted status.",
    };
  }

  return {
    tier: CREDIBILITY_TIERS.PENDING,
    score: 50,
    scoreBasis: CREDIBILITY_SCORE_BASIS.BASELINE_DEFAULT,
    isBaselineOnly: true,
    advisoryNote:
      "Baseline default neutral score (50). Evidence claim stances do not prove source reliability; explicit Admin/Editor assessment is required.",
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
    throw new ApiError(
      400,
      "A valid HTTP/HTTPS URL or domain hostname is required."
    );
  }

  const [existingRecord, newsSource, evidenceStats] = await Promise.all([
    SourceCredibility.findOne({ organization: organizationId, domain }),
    findMatchingNewsSource({ organizationId, domain, newsSourceId }),
    getDomainEvidenceUsageStats({ organizationId, domain }),
  ]);

  const evaluation = computeDeterministicCredibility({
    existingRecord,
    newsSource,
  });

  return {
    domain,
    credibilityId: existingRecord?._id?.toString() || null,
    displayName: existingRecord?.displayName || newsSource?.name || domain,
    tier: evaluation.tier,
    credibilityScore: evaluation.score,
    scoreBasis: evaluation.scoreBasis,
    isBaselineOnly: evaluation.isBaselineOnly,
    evidenceAffectsTrust: false,
    advisoryNote: evaluation.advisoryNote,
    evidenceStats,
    newsSourceSummary: newsSource
      ? {
          id: newsSource._id.toString(),
          name: newsSource.name,
          reliabilityRating: newsSource.reliabilityRating,
          verifiedBy: newsSource.verifiedBy?.toString() || null,
          verifiedAt: newsSource.verifiedAt || null,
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
 * Synchronizes neutral evidence citation usage counts per organization domain
 * without altering editorial overrides or promoting domains from claim stances.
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
    getDomainEvidenceUsageStats({ organizationId, domain }),
  ]);

  const evaluation = computeDeterministicCredibility({
    existingRecord,
    newsSource,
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
    evidenceAffectsTrust: false,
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
    !roleHasPermission(
      membershipRole,
      PERMISSIONS.VERIFICATION_CREDIBILITY_MANAGE
    )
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
    getDomainEvidenceUsageStats({ organizationId, domain }),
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
