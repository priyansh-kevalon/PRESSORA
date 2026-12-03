import { VERIFICATION_RISK_LEVELS } from "../../models/VerificationReport.js";
import { CLAIM_AI_STATUSES } from "../../models/ArticleClaim.js";
import { EVIDENCE_STANCES } from "../../models/VerificationEvidence.js";
import { computeTextSimilarity, normalizeWords } from "../ai/aiDuplicateService.js";

const YEAR_REGEX = /\b(19\d{2}|20\d{2})\b/g;
const CURRENCY_OR_STAT_REGEX =
  /(?:[$₹€£]\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:million|billion|trillion|crore|lakh))?|\b\d[\d,]*(?:\.\d+)?\s*(?:million|billion|crore|lakh|km|%|percent|fatalities|injured|casualties)\b)/gi;

const SPECULATIVE_RUMOUR_PATTERNS = [
  /\bunconfirmed reports?\b/i,
  /\brumou?rs?\b/i,
  /\ballegedly\b/i,
  /\bviral social\b/i,
  /\bunverified social\b/i,
  /\banonymous sources?\b/i,
];

const extractUniqueTokens = (regex, text = "") => {
  const matches = String(text || "").match(regex) || [];
  return [...new Set(matches.map((m) => m.trim().toLowerCase()))];
};

/**
 * Compares retrieved evidence records and claim statuses to surface potential
 * contradictions and advisory rumour signals for editorial human review.
 * Never accuses any person or outlet of misinformation and never proves falsity.
 */
export const detectVerificationConflictsAndRumours = ({
  article = {},
  claims = [],
  evidenceList = [],
}) => {
  const conflictAlerts = [];
  const rumourSignals = [];
  let conflictScore = 0;
  let rumourRiskScore = 0;

  // 1. Per-claim conflicts (simultaneous supporting & contradicting evidence, or AI vs human disagreement).
  for (const claim of claims) {
    const supportingCount = claim.supportingEvidenceRefs?.length || 0;
    const contradictingCount = claim.contradictingEvidenceRefs?.length || 0;

    if (supportingCount > 0 && contradictingCount > 0) {
      conflictScore += 25;
      conflictAlerts.push({
        severity: "high",
        description:
          "Potential conflict detected: retrieved evidence contains both supporting and contradicting references for this claim.",
        claimIds: [claim._id],
        evidenceIds: [
          ...(claim.supportingEvidenceRefs || []),
          ...(claim.contradictingEvidenceRefs || []),
        ],
      });
    } else if (claim.aiStatus === CLAIM_AI_STATUSES.CONTRADICTED) {
      conflictScore += 20;
      conflictAlerts.push({
        severity: "high",
        description:
          "Potential conflict detected: available evidence contradicts this claim; human verification recommended.",
        claimIds: [claim._id],
        evidenceIds: claim.contradictingEvidenceRefs || [],
      });
    }

    if (claim.assessmentConflictWithHuman) {
      conflictScore += 15;
      conflictAlerts.push({
        severity: "medium",
        description:
          "Human verification decision differs from automated advisory assessment; existing human review was preserved.",
        claimIds: [claim._id],
        evidenceIds: claim.evidenceRefs || [],
      });
    }
  }

  // 2. Cross-evidence numeric/date comparisons across related retrieved evidence.
  for (let i = 0; i < evidenceList.length; i += 1) {
    for (let j = i + 1; j < evidenceList.length; j += 1) {
      const evA = evidenceList[i];
      const evB = evidenceList[j];

      // Explicit opposing stances for the same claim
      if (
        evA.claim &&
        evB.claim &&
        evA.claim.toString() === evB.claim.toString() &&
        ((evA.stance === EVIDENCE_STANCES.SUPPORTING &&
          evB.stance === EVIDENCE_STANCES.CONTRADICTING) ||
          (evA.stance === EVIDENCE_STANCES.CONTRADICTING &&
            evB.stance === EVIDENCE_STANCES.SUPPORTING))
      ) {
        const alreadyLogged = conflictAlerts.some((alert) =>
          alert.claimIds?.some((cid) => cid.toString() === evA.claim.toString())
        );
        if (!alreadyLogged) {
          conflictScore += 20;
          conflictAlerts.push({
            severity: "high",
            description:
              "Potential conflict detected between supporting and contradicting evidence attached to the same claim.",
            claimIds: [evA.claim],
            evidenceIds: [evA._id, evB._id],
          });
        }
      }

      // Compare dates or quantitative figures across evidence sharing topic terms
      const textA = `${evA.title || ""} ${evA.excerpt || ""}`;
      const textB = `${evB.title || ""} ${evB.excerpt || ""}`;
      const sim = computeTextSimilarity({
        titleA: evA.title || "",
        bodyA: evA.excerpt || "",
        titleB: evB.title || "",
        bodyB: evB.excerpt || "",
      });
      const sharedWords = normalizeWords(textA).filter((w) =>
        new Set(normalizeWords(textB)).has(w)
      );

      if (sim.similarityScore >= 20 || sharedWords.length >= 3) {
        const yearsA = extractUniqueTokens(YEAR_REGEX, textA);
        const yearsB = extractUniqueTokens(YEAR_REGEX, textB);
        if (
          yearsA.length > 0 &&
          yearsB.length > 0 &&
          !yearsA.some((y) => yearsB.includes(y))
        ) {
          conflictScore += 15;
          conflictAlerts.push({
            severity: "medium",
            description: `Potential conflict detected: related evidence records cite differing years (${yearsA.join(", ")} vs ${yearsB.join(", ")}).`,
            claimIds: [evA.claim, evB.claim].filter(Boolean),
            evidenceIds: [evA._id, evB._id],
          });
        }

        const statsA = extractUniqueTokens(CURRENCY_OR_STAT_REGEX, textA);
        const statsB = extractUniqueTokens(CURRENCY_OR_STAT_REGEX, textB);
        if (
          statsA.length > 0 &&
          statsB.length > 0 &&
          !statsA.some((s) => statsB.includes(s))
        ) {
          conflictScore += 15;
          conflictAlerts.push({
            severity: "medium",
            description: `Potential conflict detected: related evidence records report differing figures (${statsA[0]} vs ${statsB[0]}).`,
            claimIds: [evA.claim, evB.claim].filter(Boolean),
            evidenceIds: [evA._id, evB._id],
          });
        }
      }
    }
  }

  // 3. Advisory Rumour Signals (strictly non-accusatory indicators)
  const hasAttribution = Boolean(
    article.sourceInfo?.url?.trim() || article.sourceInfo?.attribution?.trim()
  );
  if (!hasAttribution) {
    rumourRiskScore += 20;
    rumourSignals.push("Source attribution requires review.");
  }

  const uncorroboratedClaims = claims.filter(
    (c) =>
      c.aiStatus === CLAIM_AI_STATUSES.UNVERIFIED ||
      ((c.evidenceRefs?.length || 0) === 0 &&
        (c.supportingEvidenceRefs?.length || 0) === 0)
  );
  if (claims.length > 0 && uncorroboratedClaims.length > 0) {
    rumourRiskScore += Math.min(
      35,
      Math.round((uncorroboratedClaims.length / claims.length) * 35)
    );
    rumourSignals.push(
      "Insufficient independent corroboration for one or more extracted claims; human verification recommended."
    );
  } else if (claims.length === 0 && evidenceList.length === 0) {
    rumourRiskScore += 15;
    rumourSignals.push(
      "Insufficient independent corroboration retrieved; human verification recommended."
    );
  }

  const bodyCombined = `${article.title || ""} ${article.summary || ""} ${article.content || ""}`;
  if (SPECULATIVE_RUMOUR_PATTERNS.some((rx) => rx.test(bodyCombined))) {
    rumourRiskScore += 20;
    rumourSignals.push(
      "Article phrasing indicates unconfirmed or informal reporting cues requiring primary-source confirmation."
    );
  }

  const unverifiedInternalMatches = evidenceList.filter(
    (ev) =>
      ev.evidenceType === "internal_collected_news" &&
      ["pending", "caution", "unreliable"].includes(
        ev.credibilitySnapshot?.tier || "pending"
      )
  );
  if (unverifiedInternalMatches.length > 0 && conflictAlerts.length === 0) {
    rumourRiskScore += 15;
    rumourSignals.push(
      "Related collected wire records come from unverified or caution-rated sources without independent confirmation."
    );
  }

  if (conflictAlerts.length > 0) {
    rumourRiskScore += Math.min(30, conflictAlerts.length * 15);
    rumourSignals.push(
      "Potential conflict detected across available evidence records; editorial resolution recommended."
    );
  }

  const boundedRumourRiskScore = Math.max(0, Math.min(100, rumourRiskScore));
  const combinedRisk = Math.min(100, boundedRumourRiskScore + Math.min(40, conflictScore));

  let riskLevel = VERIFICATION_RISK_LEVELS.LOW;
  if (combinedRisk >= 75 || conflictAlerts.some((a) => a.severity === "high")) {
    riskLevel =
      combinedRisk >= 85
        ? VERIFICATION_RISK_LEVELS.CRITICAL
        : VERIFICATION_RISK_LEVELS.HIGH;
  } else if (combinedRisk >= 35 || conflictAlerts.length > 0) {
    riskLevel = VERIFICATION_RISK_LEVELS.MEDIUM;
  }

  return {
    conflictAlerts,
    rumourSignals: [...new Set(rumourSignals)],
    rumourRiskScore: boundedRumourRiskScore,
    riskLevel,
    advisoryNotice:
      "Conflict and rumour signals are strictly advisory indicators and do not confirm inaccuracy or misconduct.",
  };
};
