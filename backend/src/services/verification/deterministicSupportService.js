import crypto from "node:crypto";
import { getPublicAiStatus } from "../ai/aiProvider.js";
import { assessDomainCredibility } from "./sourceCredibilityService.js";
import { collectArticleEvidence } from "./evidenceCollectionService.js";
import { inspectArticleMedia } from "./mediaVerificationService.js";
import {
  assertVerificationArticleAccess,
  extractNormalizedDomain,
} from "./verificationAccessHelper.js";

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
