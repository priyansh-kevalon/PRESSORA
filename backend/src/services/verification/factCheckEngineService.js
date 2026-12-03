import ArticleClaim, {
  CLAIM_AI_STATUSES,
  CLAIM_HUMAN_STATUSES,
} from "../../models/ArticleClaim.js";
import ApiError from "../../utils/ApiError.js";
import {
  getPublicAiStatus,
  invokeStructuredAi,
  stripUnsafeHtmlAndCode,
} from "../ai/aiProvider.js";

const ALLOWED_ASSESSMENT_STATUSES = new Set(Object.values(CLAIM_AI_STATUSES));
const URL_IN_TEXT_REGEX = /https?:\/\/[^\s"'<>)]+/gi;

const normalizeEvidenceUrl = (rawUrl = "") =>
  String(rawUrl || "").trim().replace(/\/+$/, "").toLowerCase();

const stripUngroundedUrls = (text = "", validUrlSet = new Set()) => {
  const fabricatedUrls = [];
  const cleaned = String(text || "").replace(URL_IN_TEXT_REGEX, (match) => {
    const normalized = normalizeEvidenceUrl(match);
    if (validUrlSet.has(normalized)) {
      return match;
    }
    fabricatedUrls.push(match);
    return "[unverified-url-removed]";
  });
  return { cleaned: stripUnsafeHtmlAndCode(cleaned), fabricatedUrls };
};

/**
 * Validates and grounds a single AI claim assessment strictly against actual
 * VerificationEvidence records retrieved for the report.
 */
export const validateGroundedAssessment = (
  rawItem,
  { validClaimIds, validEvidenceIds, validEvidenceUrls }
) => {
  if (!rawItem || typeof rawItem !== "object") {
    throw new ApiError(502, "Malformed assessment object from AI provider.");
  }

  const claimId = String(rawItem.claimId || "").trim();
  if (!claimId || !validClaimIds.has(claimId)) {
    throw new ApiError(
      502,
      "AI fact-checking referenced an unknown or invalid claimId."
    );
  }

  const rawStatus = String(rawItem.assessmentStatus || CLAIM_AI_STATUSES.UNVERIFIED)
    .trim()
    .toLowerCase();
  let assessmentStatus = ALLOWED_ASSESSMENT_STATUSES.has(rawStatus)
    ? rawStatus
    : CLAIM_AI_STATUSES.UNVERIFIED;

  const checkEvidenceList = (refs) => {
    if (refs !== undefined && !Array.isArray(refs)) {
      throw new ApiError(
        502,
        "Evidence reference list in AI assessment must be an array."
      );
    }
    const valid = [];
    const rejected = [];
    for (const ref of refs || []) {
      const refStr = String(ref || "").trim();
      if (!refStr) continue;
      if (validEvidenceIds.has(refStr)) {
        if (!valid.includes(refStr)) valid.push(refStr);
      } else {
        rejected.push(refStr);
      }
    }
    return { valid, rejected };
  };

  const supportingCheck = checkEvidenceList(rawItem.supportingEvidenceReferences);
  const contradictingCheck = checkEvidenceList(
    rawItem.contradictingEvidenceReferences
  );

  const rejectedInvalidRefs = [
    ...supportingCheck.rejected,
    ...contradictingCheck.rejected,
  ];

  const explanationClean = stripUngroundedUrls(
    rawItem.conciseExplanation || "",
    validEvidenceUrls
  );
  const limitationsClean = stripUngroundedUrls(
    rawItem.limitations || "",
    validEvidenceUrls
  );
  const fabricatedUrlsDetected = [
    ...explanationClean.fabricatedUrls,
    ...limitationsClean.fabricatedUrls,
  ];

  const hasValidSupporting = supportingCheck.valid.length > 0;
  const hasValidContradicting = contradictingCheck.valid.length > 0;

  let limitations = limitationsClean.cleaned.slice(0, 600);
  const missingInformation = Array.isArray(rawItem.missingInformation)
    ? rawItem.missingInformation
        .map((m) => stripUngroundedUrls(String(m || ""), validEvidenceUrls).cleaned)
        .filter(Boolean)
        .slice(0, 8)
    : [];

  // Enforce grounding invariant: claims asserting support or contradiction MUST cite real evidence IDs.
  if (
    [
      CLAIM_AI_STATUSES.SUPPORTED,
      CLAIM_AI_STATUSES.PARTIALLY_SUPPORTED,
    ].includes(assessmentStatus) &&
    !hasValidSupporting
  ) {
    assessmentStatus = CLAIM_AI_STATUSES.UNVERIFIED;
    limitations = [
      limitations,
      "Downgraded to unverified: no valid retrieved supporting evidence references were provided.",
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 600);
  } else if (
    assessmentStatus === CLAIM_AI_STATUSES.CONTRADICTED &&
    !hasValidContradicting
  ) {
    assessmentStatus = CLAIM_AI_STATUSES.UNVERIFIED;
    limitations = [
      limitations,
      "Downgraded to unverified: no valid retrieved contradicting evidence references were provided.",
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 600);
  }

  const hasGroundedEvidence = hasValidSupporting || hasValidContradicting;
  let confidenceScore = null;
  if (
    hasGroundedEvidence &&
    assessmentStatus !== CLAIM_AI_STATUSES.UNVERIFIED &&
    assessmentStatus !== CLAIM_AI_STATUSES.NOT_EVALUATED &&
    rawItem.confidenceScore !== null &&
    rawItem.confidenceScore !== undefined &&
    typeof rawItem.confidenceScore === "number" &&
    Number.isFinite(rawItem.confidenceScore)
  ) {
    confidenceScore = Math.max(
      0,
      Math.min(100, Math.round(rawItem.confidenceScore))
    );
  }

  if (rejectedInvalidRefs.length > 0 || fabricatedUrlsDetected.length > 0) {
    limitations = [
      limitations,
      "Invalid or ungrounded external references were rejected.",
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 600);
  }

  return {
    claimId,
    assessmentStatus,
    conciseExplanation: explanationClean.cleaned.slice(0, 1000),
    supportingEvidenceReferences: supportingCheck.valid,
    contradictingEvidenceReferences: contradictingCheck.valid,
    missingInformation,
    limitations,
    confidenceScore,
    rejectedInvalidRefs,
    fabricatedUrlsDetected,
  };
};

const AFFIRMATIVE_HUMAN_STATUSES = new Set([
  CLAIM_HUMAN_STATUSES.VERIFIED,
  CLAIM_HUMAN_STATUSES.PARTIALLY_VERIFIED,
  CLAIM_HUMAN_STATUSES.PARTIALLY_SUPPORTED,
]);

const NEGATIVE_OR_DISPUTED_HUMAN_STATUSES = new Set([
  CLAIM_HUMAN_STATUSES.FALSE,
  CLAIM_HUMAN_STATUSES.CONTRADICTED,
  CLAIM_HUMAN_STATUSES.DISPUTED,
]);

/**
 * Computes whether an authoritative human verification decision conflicts
 * with the advisory AI assessment status without mutating the human decision.
 */
export const doesHumanDisagreeWithAi = (humanStatus, aiStatus) => {
  if (!humanStatus || humanStatus === CLAIM_HUMAN_STATUSES.PENDING) return false;
  if (
    AFFIRMATIVE_HUMAN_STATUSES.has(humanStatus) &&
    aiStatus === CLAIM_AI_STATUSES.CONTRADICTED
  ) {
    return true;
  }
  if (
    NEGATIVE_OR_DISPUTED_HUMAN_STATUSES.has(humanStatus) &&
    [CLAIM_AI_STATUSES.SUPPORTED, CLAIM_AI_STATUSES.PARTIALLY_SUPPORTED].includes(
      aiStatus
    )
  ) {
    return true;
  }
  if (
    humanStatus === CLAIM_HUMAN_STATUSES.UNABLE_TO_VERIFY &&
    aiStatus === CLAIM_AI_STATUSES.SUPPORTED
  ) {
    return true;
  }
  return false;
};

/**
 * Runs grounded AI advisory fact-checking assessments over extracted claims using
 * ONLY evidence already retrieved for the report. Preserves all human-reviewed statuses.
 */
export const assessClaimsAgainstEvidence = async ({
  organizationId,
  reportId,
  claims = [],
  evidenceList = [],
  assertLeaseValid = null,
}) => {
  if (!Array.isArray(claims) || claims.length === 0) {
    return {
      status: "completed",
      aiAvailable: true,
      assessments: [],
      preservedHumanDecisions: [],
      rejectedReferenceCount: 0,
      fabricatedUrlCount: 0,
      provider: "",
      model: "",
      advisoryAverageConfidence: null,
    };
  }

  const validClaimIds = new Set(claims.map((c) => c._id.toString()));
  const validEvidenceIds = new Set(evidenceList.map((e) => e._id.toString()));
  const validEvidenceUrls = new Set(
    evidenceList.map((e) => normalizeEvidenceUrl(e.url)).filter(Boolean)
  );

  const systemPrompt = `You are a conservative journalistic fact-checking assistant for PRESSORA.
Evaluate each factual claim strictly against the retrieved evidence records supplied below.

STRICT RULES:
1. Reference ONLY evidence IDs present in the Retrieved Evidence list.
2. NEVER invent URLs, citations, quotes, documents, or external facts.
3. Source credibility tier is advisory context ONLY—NEVER treat source credibility tier alone as proof that a claim is true or false.
4. Lack of contradiction does NOT mean a claim is verified. If evidence is missing or insufficient, mark status as "unverified" or "inconclusive" and list missingInformation.
5. Allowed assessmentStatus values: supported, partially_supported, contradicted, unverified, inconclusive, not_evaluated.
6. Return ONLY valid JSON matching the exact schema.`;

  const claimsContext = claims
    .map(
      (c) =>
        `- claimId: "${c._id.toString()}" | category: ${c.claimCategory} | claimText: "${c.claimText}"`
    )
    .join("\n");

  const evidenceContext =
    evidenceList.length > 0
      ? evidenceList
          .map(
            (ev) =>
              `- evidenceId: "${ev._id.toString()}" | type: ${ev.evidenceType} | domain: ${ev.domain || "internal"} | advisorySourceTier: ${ev.credibilitySnapshot?.tier || "pending"} | title: "${ev.title}" | excerpt: "${(ev.excerpt || "").slice(0, 500)}"`
          )
          .join("\n")
      : "No retrieved evidence records are available for this article.";

  const userPrompt = `Assess the following extracted claims strictly using the retrieved evidence records below.

Claims:
${claimsContext}

Retrieved Evidence (ONLY ground references allowed):
${evidenceContext}

Return strict JSON:
{
  "assessments": [
    {
      "claimId": "exact claimId string",
      "assessmentStatus": "supported | partially_supported | contradicted | unverified | inconclusive | not_evaluated",
      "conciseExplanation": "Conservative explanation referencing only retrieved evidence",
      "supportingEvidenceReferences": ["valid evidenceId"],
      "contradictingEvidenceReferences": ["valid evidenceId"],
      "missingInformation": ["what additional primary evidence is needed"],
      "limitations": "Advisory limitations such as single-source or absence of primary confirmation",
      "confidenceScore": 0
    }
  ]
}`;

  try {
    const aiResult = await invokeStructuredAi({
      operationType: "fact_checking",
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      validateOutput: (raw) => {
        if (!raw || typeof raw !== "object" || !Array.isArray(raw.assessments)) {
          throw new ApiError(
            502,
            "AI fact-checking returned malformed structured output."
          );
        }
        return raw.assessments.map((item) =>
          validateGroundedAssessment(item, {
            validClaimIds,
            validEvidenceIds,
            validEvidenceUrls,
          })
        );
      },
    });

    const assessmentByClaimId = new Map();
    let rejectedReferenceCount = 0;
    let fabricatedUrlCount = 0;

    for (const assessed of aiResult.data) {
      assessmentByClaimId.set(assessed.claimId, assessed);
      rejectedReferenceCount += assessed.rejectedInvalidRefs.length;
      fabricatedUrlCount += assessed.fabricatedUrlsDetected.length;
    }

    const preservedHumanDecisions = [];
    const confidenceScores = [];

    for (const claim of claims) {
      if (typeof assertLeaseValid === "function") {
        await assertLeaseValid();
      }
      const assessed = assessmentByClaimId.get(claim._id.toString());
      if (!assessed) continue;

      const mergedEvidenceRefs = Array.from(
        new Set([
          ...(claim.evidenceRefs || []).map((id) => id.toString()),
          ...assessed.supportingEvidenceReferences,
          ...assessed.contradictingEvidenceReferences,
        ])
      );

      const isHumanReviewed =
        (claim.humanStatus && claim.humanStatus !== CLAIM_HUMAN_STATUSES.PENDING) ||
        Boolean(claim.verifiedBy && claim.verifiedAt);

      const hasDisagreement =
        isHumanReviewed &&
        doesHumanDisagreeWithAi(claim.humanStatus, assessed.assessmentStatus);

      if (isHumanReviewed) {
        preservedHumanDecisions.push({
          claimId: claim._id.toString(),
          humanStatus: claim.humanStatus,
          aiStatus: assessed.assessmentStatus,
          disagreement: hasDisagreement,
        });
      }

      // Explicitly update ONLY AI advisory fields + grounded evidence refs; human fields are never modified.
      await ArticleClaim.updateOne(
        {
          _id: claim._id,
          organization: organizationId,
          report: reportId,
        },
        {
          $set: {
            aiStatus: assessed.assessmentStatus,
            aiConfidence: assessed.confidenceScore,
            aiRationale: assessed.conciseExplanation,
            supportingEvidenceRefs: assessed.supportingEvidenceReferences,
            contradictingEvidenceRefs: assessed.contradictingEvidenceReferences,
            evidenceRefs: mergedEvidenceRefs,
            missingInformation: assessed.missingInformation,
            limitations: assessed.limitations,
            assessmentConflictWithHuman: hasDisagreement,
          },
        }
      );

      if (typeof assessed.confidenceScore === "number") {
        confidenceScores.push(assessed.confidenceScore);
      }
    }

    const advisoryAverageConfidence =
      confidenceScores.length > 0
        ? Math.round(
            confidenceScores.reduce((sum, score) => sum + score, 0) /
              confidenceScores.length
          )
        : null;

    return {
      status: "completed",
      aiAvailable: true,
      assessments: aiResult.data,
      preservedHumanDecisions,
      rejectedReferenceCount,
      fabricatedUrlCount,
      provider: aiResult.provider,
      model: aiResult.model,
      advisoryAverageConfidence,
    };
  } catch (err) {
    if (err?.statusCode === 503) {
      const publicStatus = getPublicAiStatus(false);
      return {
        status: "unavailable",
        aiAvailable: false,
        assessments: [],
        preservedHumanDecisions: [],
        rejectedReferenceCount: 0,
        fabricatedUrlCount: 0,
        provider: publicStatus.provider || "",
        model: publicStatus.model || "",
        advisoryAverageConfidence: null,
        errorMessage: err.message,
      };
    }
    throw err;
  }
};
