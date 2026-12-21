import crypto from "node:crypto";
import { computeTextSimilarity } from "../ai/aiDuplicateService.js";
import { getPublicAiStatus } from "../ai/aiProvider.js";
import { assessDomainCredibility } from "./sourceCredibilityService.js";
import { collectArticleEvidence } from "./evidenceCollectionService.js";
import { inspectArticleMedia } from "./mediaVerificationService.js";
import {
  assertVerificationArticleAccess,
  extractNormalizedDomain,
} from "./verificationAccessHelper.js";

const DATE_HINT_REGEX =
  /\b(?:19|20)\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i;
const LOCATION_HINT_REGEX =
  /\b(?:city|district|province|state|capital|corridor|port|airport|minister|municipal|national|county|region)\b/i;

/**
 * Produces an immutable SHA-256 hash of article title/summary/content
 * so edits made after verification can be detected without modifying the article.
 */
export const computeArticleSnapshotHash = (article = {}) => {
  const normalized = [
    String(article.title || "").trim(),
    String(article.summary || "").trim(),
    String(article.content || "").trim(),
  ].join("\n---\n");

  return `sha256:${crypto.createHash("sha256").update(normalized).digest("hex")}`;
};

/**
 * Reports AI verification availability honestly without exposing secrets
 * or fabricating AI confidence scores when unconfigured.
 */
export const getVerificationAiAvailability = () => {
  const aiStatus = getPublicAiStatus();
  if (!aiStatus.configured) {
    return {
      aiConfigured: false,
      aiStatus: "unavailable",
      provider: aiStatus.provider || "",
      model: aiStatus.model || "",
      advisoryOnly: true,
      message:
        "AI provider is not configured. Deterministic evidence, credibility, and media checks remain available; AI verdicts and confidence scores will not be fabricated.",
    };
  }

  return {
    aiConfigured: true,
    aiStatus: "ready",
    provider: aiStatus.provider,
    model: aiStatus.model,
    advisoryOnly: true,
    message:
      "AI provider configured for advisory claim verification assistance. Human editorial approval remains mandatory.",
  };
};

/**
 * Performs strictly deterministic structural and consistency checks over
 * an Article, extracted claims, and retrieved evidence without asserting truth.
 */
export const runDeterministicArticleChecks = ({
  article = {},
  claims = [],
  evidenceList = [],
}) => {
  const combinedText = `${article.title || ""} ${article.summary || ""} ${article.content || ""}`;
  const missingAttribution = !(
    article.sourceInfo?.attribution?.trim() || article.sourceInfo?.url?.trim()
  );
  const missingPublicationDate = !(
    article.publishedAt ||
    DATE_HINT_REGEX.test(combinedText) ||
    evidenceList.some((ev) => ev.fetchedAt)
  );
  const missingLocationDetails = !(
    LOCATION_HINT_REGEX.test(combinedText) ||
    evidenceList.some((ev) => Boolean(ev.domain))
  );

  const validEvidenceIds = new Set(evidenceList.map((ev) => ev._id.toString()));
  let missingEvidenceCount = 0;
  let unresolvedEvidenceCount = 0;
  let duplicateClaimCount = 0;

  for (let i = 0; i < claims.length; i += 1) {
    const claim = claims[i];
    const refs = [
      ...(claim.evidenceRefs || []),
      ...(claim.supportingEvidenceRefs || []),
      ...(claim.contradictingEvidenceRefs || []),
    ].map((id) => id.toString());

    if (refs.length === 0) {
      missingEvidenceCount += 1;
    }

    for (const refId of refs) {
      if (!validEvidenceIds.has(refId)) {
        unresolvedEvidenceCount += 1;
      }
    }

    for (let j = i + 1; j < claims.length; j += 1) {
      const sim = computeTextSimilarity({
        titleA: claim.claimText || "",
        bodyA: claim.sourceSentence || "",
        titleB: claims[j].claimText || "",
        bodyB: claims[j].sourceSentence || "",
      });
      if (sim.similarityScore >= 72) {
        duplicateClaimCount += 1;
      }
    }
  }

  const warnings = [];
  if (missingAttribution) {
    warnings.push("Missing article source attribution or reference URL.");
  }
  if (missingPublicationDate) {
    warnings.push("Missing explicit publication date or temporal reference.");
  }
  if (missingLocationDetails) {
    warnings.push("Location context could not be identified deterministically.");
  }
  if (missingEvidenceCount > 0) {
    warnings.push(
      `${missingEvidenceCount} extracted claim(s) currently have no linked evidence references.`
    );
  }
  if (unresolvedEvidenceCount > 0) {
    warnings.push(
      `${unresolvedEvidenceCount} claim evidence reference(s) did not resolve to stored evidence.`
    );
  }
  if (duplicateClaimCount > 0) {
    warnings.push(
      `${duplicateClaimCount} overlapping or near-duplicate claim pair(s) detected.`
    );
  }

  return {
    snapshotHash: computeArticleSnapshotHash(article),
    missingAttribution,
    missingPublicationDate,
    missingLocationDetails,
    missingEvidenceCount,
    unresolvedEvidenceCount,
    duplicateClaimCount,
    inconsistencies: [],
    warnings,
    checkedAt: new Date(),
    deterministicOnlyDisclaimer:
      "Deterministic checks assess structural completeness only and never prove claim accuracy.",
  };
};

/**
 * Executes deterministic preflight verification checks (evidence collection,
 * source credibility lookup, media technical inspection, and honest AI status)
 * without automatically approving, rejecting, or altering original article text.
 */
export const runDeterministicVerificationSupport = async ({
  organizationId,
  articleId,
  userId,
  membershipRole,
  reportId = null,
  editorUrls = [],
  officialNotes = [],
}) => {
  const article = await assertVerificationArticleAccess({
    organizationId,
    articleId,
    userId,
    membershipRole,
    action: reportId ? "run" : "view",
    reportId,
  });

  const snapshotHash = computeArticleSnapshotHash(article);
  const aiAvailability = getVerificationAiAvailability();
  const sourceDomain = extractNormalizedDomain(article.sourceInfo?.url || "");

  const sourceCredibility = sourceDomain
    ? await assessDomainCredibility({
        organizationId,
        domainOrUrl: sourceDomain,
      })
    : null;

  const mediaVerification = await inspectArticleMedia({
    organizationId,
    articleId,
    userId,
    membershipRole,
    reportId,
  });

  let evidenceResult = null;
  if (reportId) {
    evidenceResult = await collectArticleEvidence({
      organizationId,
      reportId,
      articleId,
      userId,
      membershipRole,
      editorUrls,
      officialNotes,
    });
  }

  return {
    articleId: article._id.toString(),
    articleStatus: article.status,
    snapshotHash,
    aiAvailability,
    sourceCredibility,
    mediaVerification,
    evidenceResult,
    advisoryPolicy: {
      aiConfidenceScore: null,
      evidenceAvailabilityProvesTruth: false,
      autoApproveOrPublishAllowed: false,
      requiresHumanEditorialReview: true,
    },
  };
};
