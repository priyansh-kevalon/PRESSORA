export const JOB_STATUSES = Object.freeze({
  QUEUED: "queued",
  RUNNING: "running",
  COMPLETED: "completed",
  PARTIAL: "partial",
  UNAVAILABLE: "unavailable",
  FAILED: "failed",
});

export const REVIEW_STATUSES = Object.freeze({
  NOT_STARTED: "not_started",
  IN_REVIEW: "in_review",
  ADDITIONAL_EVIDENCE_REQUESTED: "additional_evidence_requested",
  READY_FOR_SIGNOFF: "ready_for_signoff",
  SIGNED_OFF: "signed_off",
  SIGNOFF_INVALIDATED: "signoff_invalidated",
});

export const CLAIM_DECISIONS = Object.freeze([
  {
    value: "verified",
    label: "Verified",
    shortLabel: "Verified",
    tone: "emerald",
    description: "Claim corroborated by reviewed primary or authoritative evidence.",
  },
  {
    value: "partially_verified",
    label: "Partially Verified",
    shortLabel: "Partial",
    tone: "blue",
    description: "Core assertion holds, but details, timeframe, or scope need nuance.",
  },
  {
    value: "false",
    label: "False",
    shortLabel: "False",
    tone: "rose",
    description: "Contradicted directly by reliable evidence.",
  },
  {
    value: "disputed",
    label: "Disputed",
    shortLabel: "Disputed",
    tone: "amber",
    description: "Credible sources present conflicting material facts.",
  },
  {
    value: "unable_to_verify",
    label: "Unable to Verify",
    shortLabel: "Unverifiable",
    tone: "slate",
    description: "Insufficient reliable public or desk evidence to confirm or refute.",
  },
]);

export const JOB_STATUS_META = Object.freeze({
  queued: { label: "Queued", tone: "slate" },
  running: { label: "Running", tone: "blue" },
  completed: { label: "Completed", tone: "emerald" },
  partial: { label: "Partial", tone: "amber" },
  unavailable: { label: "Unavailable", tone: "slate" },
  failed: { label: "Failed", tone: "rose" },
});

export const REVIEW_STATUS_META = Object.freeze({
  not_started: { label: "Not Started", tone: "slate" },
  in_review: { label: "In Review", tone: "blue" },
  additional_evidence_requested: {
    label: "Evidence Requested",
    tone: "amber",
  },
  ready_for_signoff: { label: "Ready for Sign-off", tone: "indigo" },
  signed_off: { label: "Signed Off", tone: "emerald" },
  signoff_invalidated: { label: "Sign-off Invalidated", tone: "rose" },
});

export const AI_STATUS_META = Object.freeze({
  not_run: { label: "Not Run", tone: "slate" },
  completed: { label: "AI Advisory Complete", tone: "blue" },
  unavailable: { label: "AI Unavailable", tone: "amber" },
  failed: { label: "AI Failed", tone: "rose" },
});

export const RISK_LEVEL_META = Object.freeze({
  low: { label: "Low Risk", tone: "emerald" },
  medium: { label: "Medium Risk", tone: "amber" },
  high: { label: "High Risk", tone: "orange" },
  critical: { label: "Critical Risk", tone: "rose" },
  unknown: { label: "Unknown", tone: "slate" },
});

export const CLAIM_HUMAN_STATUS_META = Object.freeze({
  pending: { label: "Pending Review", tone: "amber" },
  verified: { label: "Verified", tone: "emerald" },
  partially_verified: { label: "Partially Verified", tone: "blue" },
  partially_supported: { label: "Partially Supported", tone: "blue" },
  false: { label: "False", tone: "rose" },
  contradicted: { label: "Contradicted", tone: "rose" },
  disputed: { label: "Disputed", tone: "orange" },
  unable_to_verify: { label: "Unable to Verify", tone: "slate" },
  unverified: { label: "Unverified", tone: "slate" },
  inconclusive: { label: "Inconclusive", tone: "slate" },
});

export const CLAIM_AI_STATUS_META = Object.freeze({
  not_evaluated: { label: "Not Evaluated", tone: "slate" },
  supported: { label: "AI: Supported", tone: "emerald" },
  partially_supported: { label: "AI: Partially Supported", tone: "blue" },
  contradicted: { label: "AI: Contradicted", tone: "rose" },
  unverified: { label: "AI: Unverified", tone: "amber" },
  inconclusive: { label: "AI: Inconclusive", tone: "slate" },
});

export const EVIDENCE_REVIEW_META = Object.freeze({
  pending: { label: "Pending Review", tone: "amber" },
  accepted: { label: "Accepted", tone: "emerald" },
  rejected: { label: "Rejected", tone: "rose" },
  needs_more_review: { label: "Needs More Review", tone: "orange" },
});

export const EVIDENCE_STANCE_META = Object.freeze({
  supporting: { label: "Supporting", tone: "emerald" },
  contradicting: { label: "Contradicting", tone: "rose" },
  neutral_context: { label: "Neutral Context", tone: "slate" },
});

export const ACTIVITY_ACTION_LABELS = Object.freeze({
  "report.requested": "Verification Requested",
  "report.started": "Job Started",
  "report.completed": "Verification Completed",
  "report.partial": "Partial Verification",
  "report.unavailable": "AI Unavailable",
  "report.failed": "Verification Failed",
  "report.retried": "Verification Retried",
  "claims.extracted": "Claims Extracted",
  "claims.ai_assessed": "AI Advisory Assessed",
  "conflicts.detected": "Conflicts Detected",
  "human.decision_preserved": "Human Decision Preserved",
  "claim.reviewed": "Claim Reviewed",
  "claim.review_updated": "Claim Decision Updated",
  "evidence.attached": "Evidence Attached",
  "evidence.accepted": "Evidence Accepted",
  "evidence.rejected": "Evidence Rejected",
  "evidence.review_requested": "Evidence Needs More Review",
  "report.review_note_added": "Editorial Note Added",
  "report.additional_evidence_requested": "Additional Evidence Requested",
  "report.additional_evidence_resolved": "Additional Evidence Resolved",
  "report.ready_for_signoff": "Ready for Sign-off",
  "report.signed_off": "Report Signed Off",
  "report.signoff_invalidated": "Sign-off Invalidated",
  "credibility.updated": "Source Credibility Updated",
  "media.checked": "Media Checked",
});

export const EVALUABLE_JOB_STATUSES = new Set([
  JOB_STATUSES.COMPLETED,
  JOB_STATUSES.PARTIAL,
  JOB_STATUSES.UNAVAILABLE,
]);

export const isSafeHttpUrl = (value) => {
  if (!value || typeof value !== "string") return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const formatDateTime = (value, fallback = "—") => {
  if (!value) return fallback;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const getIdString = (entity) => {
  if (!entity) return "";
  if (typeof entity === "string") return entity;
  return String(entity._id || entity.id || "");
};

export const groupEvidenceByStance = (evidenceList = []) => {
  const groups = {
    supporting: [],
    contradicting: [],
    neutral_context: [],
  };
  for (const item of evidenceList) {
    if (item?.stance === "supporting") {
      groups.supporting.push(item);
    } else if (item?.stance === "contradicting") {
      groups.contradicting.push(item);
    } else {
      groups.neutral_context.push(item);
    }
  }
  return groups;
};

export const filterReportClaims = (
  claims = [],
  { humanStatus = "", disagreementsOnly = false, search = "" } = {}
) => {
  const query = String(search || "").trim().toLowerCase();
  return claims.filter((claim) => {
    if (humanStatus && claim.humanStatus !== humanStatus) {
      return false;
    }
    if (disagreementsOnly && !claim.assessmentConflictWithHuman) {
      return false;
    }
    if (query) {
      const hay = `${claim.claimText || ""} ${claim.sourceSentence || ""} ${claim.claimCategory || ""}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
};

export const buildDecisionPayload = ({
  claim,
  decision,
  notes = "",
  reason = "",
}) => {
  const isUpdate = Boolean(claim?.humanStatus && claim.humanStatus !== "pending");
  const trimmedNotes = String(notes || "").trim();
  const trimmedReason = String(reason || "").trim();

  if (!decision) {
    return { valid: false, error: "Select a human verification decision." };
  }
  if (isUpdate && trimmedReason.length < 3) {
    return {
      valid: false,
      isUpdate,
      error: "Changing an existing human decision requires an explicit reason (at least 3 characters).",
    };
  }
  return {
    valid: true,
    isUpdate,
    payload: {
      decision,
      notes: trimmedNotes,
      reason: trimmedReason,
      expectedVersion: claim?.reviewVersion ?? 0,
    },
  };
};

export const buildEvidenceReviewPayload = ({
  evidence,
  status,
  reason = "",
}) => {
  const trimmedReason = String(reason || "").trim();
  if (!["accepted", "rejected", "needs_more_review"].includes(status)) {
    return { valid: false, error: "Select a valid evidence review decision." };
  }
  if (status === "rejected" && trimmedReason.length < 3) {
    return {
      valid: false,
      error: "Rejecting an evidence item requires an explicit reason (at least 3 characters).",
    };
  }
  const hasPriorReview =
    Boolean(evidence?.humanReviewStatus) && evidence.humanReviewStatus !== "pending";
  return {
    valid: true,
    payload: {
      status,
      reason: trimmedReason,
      ...(hasPriorReview || evidence?.humanReviewVersion !== undefined
        ? { expectedVersion: evidence?.humanReviewVersion ?? 0 }
        : {}),
    },
  };
};

export const extractConflictRefreshState = (err, fallbackLabel = "item") => {
  if (err?.statusCode === 409) {
    return {
      isConflict: true,
      message:
        err.message ||
        `Another reviewer modified this ${fallbackLabel} concurrently. The latest state has been refreshed—review it before resubmitting.`,
    };
  }
  return {
    isConflict: false,
    message: err?.message || `Unable to update ${fallbackLabel}.`,
  };
};

/**
 * Computes honest overview metrics strictly from actual backend data.
 * Missing or partial claim-level telemetry is explicitly flagged via `claimScopeCoveredReports`.
 */
export const buildOverviewMetrics = ({
  reports = [],
  totalReportsFromPagination = null,
  sampledClaimsByReportId = null,
}) => {
  const totalReports =
    totalReportsFromPagination !== null
      ? totalReportsFromPagination
      : reports.length;

  const jobStatusCounts = {
    queued: 0,
    running: 0,
    completed: 0,
    partial: 0,
    unavailable: 0,
    failed: 0,
  };

  const reviewStatusCounts = {
    not_started: 0,
    in_review: 0,
    additional_evidence_requested: 0,
    ready_for_signoff: 0,
    signed_off: 0,
    signoff_invalidated: 0,
  };

  const riskLevelCounts = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  for (const report of reports) {
    if (report.jobStatus && jobStatusCounts[report.jobStatus] !== undefined) {
      jobStatusCounts[report.jobStatus] += 1;
    }
    const rStatus = report.reviewStatus || "not_started";
    if (reviewStatusCounts[rStatus] !== undefined) {
      reviewStatusCounts[rStatus] += 1;
    }
    if (report.riskLevel && riskLevelCounts[report.riskLevel] !== undefined) {
      riskLevelCounts[report.riskLevel] += 1;
    }
  }

  let claimBreakdownAvailable = false;
  let inspectedReportsCount = 0;
  const claimStats = {
    total: 0,
    pending: 0,
    verified: 0,
    partially_verified: 0,
    false: 0,
    disputed: 0,
    unable_to_verify: 0,
    disagreements: 0,
  };

  if (sampledClaimsByReportId instanceof Map) {
    claimBreakdownAvailable = true;
    inspectedReportsCount = sampledClaimsByReportId.size;
    for (const claims of sampledClaimsByReportId.values()) {
      for (const claim of claims || []) {
        claimStats.total += 1;
        if (claim.assessmentConflictWithHuman) {
          claimStats.disagreements += 1;
        }
        const status = claim.humanStatus || "pending";
        if (status === "pending") claimStats.pending += 1;
        else if (status === "verified") claimStats.verified += 1;
        else if (status === "partially_verified" || status === "partially_supported") {
          claimStats.partially_verified += 1;
        } else if (status === "false" || status === "contradicted") {
          claimStats.false += 1;
        } else if (status === "disputed") {
          claimStats.disputed += 1;
        } else if (status === "unable_to_verify" || status === "unverified" || status === "inconclusive") {
          claimStats.unable_to_verify += 1;
        }
      }
    }
  }

  const pendingHumanReviews =
    reviewStatusCounts.not_started +
    reviewStatusCounts.in_review +
    reviewStatusCounts.additional_evidence_requested;

  const highRiskAlerts = reports.filter(
    (r) =>
      r.riskLevel === "high" ||
      r.riskLevel === "critical" ||
      (r.conflictAlerts || []).some((c) => c.severity === "high") ||
      r.reviewStatus === "signoff_invalidated"
  );

  const pendingReviewTasks = reports.filter((r) =>
    [
      "not_started",
      "in_review",
      "additional_evidence_requested",
      "ready_for_signoff",
      "signoff_invalidated",
    ].includes(r.reviewStatus || "not_started")
  );

  return {
    totalReports,
    loadedReportsCount: reports.length,
    isPartialReportWindow: totalReports > reports.length,
    completedVerifications: jobStatusCounts.completed,
    pendingHumanReviews,
    awaitingSignOff: reviewStatusCounts.ready_for_signoff,
    signedOffReports: reviewStatusCounts.signed_off,
    invalidatedSignOffs: reviewStatusCounts.signoff_invalidated,
    jobStatusCounts,
    reviewStatusCounts,
    riskLevelCounts,
    claimBreakdownAvailable,
    inspectedReportsCount,
    claimBreakdownComplete: inspectedReportsCount === totalReports,
    claimStats,
    highRiskAlerts,
    pendingReviewTasks,
  };
};

/**
 * Resolves a human-readable reviewer name from a populated user object or
 * matching populated VerificationActivity entry without fabricating names.
 */
export const resolveReviewerDisplayName = (
  actorField,
  activities = [],
  fallbackAction = "",
  fallbackLabel = "Authorized Reviewer"
) => {
  if (actorField && typeof actorField === "object" && actorField.fullName) {
    return actorField.fullName;
  }

  const targetId = getIdString(actorField);
  if (targetId && Array.isArray(activities)) {
    const matchedById = activities.find(
      (act) => getIdString(act?.actor) === targetId && act?.actor?.fullName
    );
    if (matchedById) {
      return matchedById.actor.fullName;
    }
  }

  if (fallbackAction && Array.isArray(activities)) {
    const matchedByAction = activities.find(
      (act) =>
        act?.action === fallbackAction &&
        (!targetId || getIdString(act?.actor) === targetId) &&
        act?.actor?.fullName
    );
    if (matchedByAction) {
      return matchedByAction.actor.fullName;
    }
  }

  return fallbackLabel;
};

/**
 * Selects the active claim from the visible filtered list so the detail view
 * remains strictly consistent with active filters and URL deep links.
 */
export const resolveFilteredClaimSelection = (
  filteredClaims = [],
  selectedClaimId = "",
  initialClaimParam = ""
) => {
  if (!Array.isArray(filteredClaims) || filteredClaims.length === 0) {
    return null;
  }
  if (selectedClaimId) {
    const selectedMatch = filteredClaims.find(
      (c) => getIdString(c) === selectedClaimId
    );
    if (selectedMatch) return selectedMatch;
  }
  if (initialClaimParam) {
    const paramMatch = filteredClaims.find(
      (c) => getIdString(c) === initialClaimParam
    );
    if (paramMatch) return paramMatch;
  }
  return filteredClaims[0];
};

/**
 * Determines whether loaded report workspace data belongs to the active route.
 */
export const isWorkspaceReportCurrent = ({ summaryData, routeReportId }) =>
  Boolean(
    summaryData?.report &&
      routeReportId &&
      getIdString(summaryData.report) === String(routeReportId)
  );
