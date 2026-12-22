import { PERMISSIONS, hasRolePermission } from "./permissions.js";

export const WORKFLOW_STATUSES = Object.freeze([
  "Draft",
  "Submitted",
  "Under Review",
  "Changes Requested",
  "Approved",
  "Rejected",
  "Published",
]);

export const REVIEW_QUEUE_TABS = Object.freeze([
  "Submitted",
  "Under Review",
  "Changes Requested",
  "Approved",
  "Rejected",
  "Published",
]);

export const ARTICLE_STATUS_FILTERS = Object.freeze(["", ...WORKFLOW_STATUSES]);

export const EDITORIAL_REVIEWER_ROLES = new Set(["Admin", "Editor", "ChiefEditor"]);

export const getWorkflowEntityId = (ref) => {
  if (!ref) return "";
  if (typeof ref === "string") return ref;
  return ref.id || ref._id || "";
};

export const isArticleOwnedByUser = (article, currentUserId) => {
  const authorId = getWorkflowEntityId(article?.author);
  const userId = currentUserId ? String(currentUserId) : "";
  return Boolean(authorId && userId && authorId === userId);
};

/**
 * Computes valid UI editorial actions from article state, role permissions,
 * ownership, reviewer assignment, and optional authoritative backend flags.
 */
export const computeAvailableWorkflowActions = ({
  article,
  role,
  currentUserId = "",
  backendAvailableActions = null,
}) => {
  if (!article) {
    return {
      canEdit: false,
      canSubmit: false,
      canWithdraw: false,
      canReopenDraft: false,
      canAssignReviewer: false,
      canStartReview: false,
      canRequestChanges: false,
      canApprove: false,
      canReject: false,
      canPublish: false,
      isSelfAuthored: false,
      assignedToOtherEditor: false,
    };
  }

  const status = article.status || "Draft";
  const isPrivileged = EDITORIAL_REVIEWER_ROLES.has(role);
  const isAuthor = isArticleOwnedByUser(article, currentUserId);
  const assignedReviewerId = getWorkflowEntityId(article.assignedReviewer);
  const uid = currentUserId ? String(currentUserId) : "";
  const assignedToOtherEditor = Boolean(
    assignedReviewerId && uid && assignedReviewerId !== uid && role !== "Admin"
  );

  const canCreateOrEditOwn = hasRolePermission(role, PERMISSIONS.ARTICLES_EDIT_OWN);
  const canSubmitPerm = hasRolePermission(role, PERMISSIONS.ARTICLES_SUBMIT);
  const canAssignPerm = hasRolePermission(role, PERMISSIONS.ARTICLES_ASSIGN);
  const canReviewPerm = hasRolePermission(role, PERMISSIONS.ARTICLES_REVIEW);
  const canApprovePerm = hasRolePermission(role, PERMISSIONS.ARTICLES_APPROVE);
  const canPublishPerm = hasRolePermission(role, PERMISSIONS.ARTICLES_PUBLISH);

  const localFlags = {
    canEdit:
      canCreateOrEditOwn &&
      (isPrivileged
        ? ["Draft", "Submitted", "Under Review", "Changes Requested"].includes(status)
        : isAuthor && ["Draft", "Changes Requested"].includes(status)),
    canSubmit:
      canSubmitPerm &&
      (isAuthor || isPrivileged) &&
      ["Draft", "Changes Requested"].includes(status),
    canWithdraw: (isAuthor || canReviewPerm) && status === "Submitted",
    canReopenDraft: (isAuthor || isPrivileged) && status === "Rejected",
    canAssignReviewer:
      canAssignPerm &&
      ["Submitted", "Under Review", "Changes Requested"].includes(status),
    canStartReview:
      canReviewPerm &&
      !isAuthor &&
      !assignedToOtherEditor &&
      status === "Submitted",
    canRequestChanges:
      canReviewPerm &&
      !isAuthor &&
      !assignedToOtherEditor &&
      ["Submitted", "Under Review"].includes(status),
    canApprove:
      canApprovePerm &&
      !isAuthor &&
      !assignedToOtherEditor &&
      ["Submitted", "Under Review"].includes(status),
    canReject:
      canApprovePerm &&
      !isAuthor &&
      !assignedToOtherEditor &&
      ["Submitted", "Under Review"].includes(status),
    canPublish:
      canPublishPerm &&
      !isAuthor &&
      status === "Approved",
  };

  if (backendAvailableActions && typeof backendAvailableActions === "object") {
    return {
      canEdit: Boolean(backendAvailableActions.canEdit && localFlags.canEdit),
      canSubmit: Boolean(backendAvailableActions.canSubmit && localFlags.canSubmit),
      canWithdraw: Boolean(
        backendAvailableActions.canWithdraw && localFlags.canWithdraw
      ),
      canReopenDraft: Boolean(
        backendAvailableActions.canReopenDraft && localFlags.canReopenDraft
      ),
      canAssignReviewer: Boolean(
        backendAvailableActions.canAssignReviewer && localFlags.canAssignReviewer
      ),
      canStartReview: Boolean(
        backendAvailableActions.canStartReview && localFlags.canStartReview
      ),
      canRequestChanges: Boolean(
        backendAvailableActions.canRequestChanges && localFlags.canRequestChanges
      ),
      canApprove: Boolean(
        backendAvailableActions.canApprove && localFlags.canApprove
      ),
      canReject: Boolean(backendAvailableActions.canReject && localFlags.canReject),
      canPublish: Boolean(
        backendAvailableActions.canPublish && localFlags.canPublish
      ),
      isSelfAuthored: Boolean(
        backendAvailableActions.isSelfAuthored ?? isAuthor
      ),
      assignedToOtherEditor,
    };
  }

  return {
    ...localFlags,
    isSelfAuthored: isAuthor,
    assignedToOtherEditor,
  };
};

export const filterEligibleReviewers = (members = [], articleAuthorId = "") => {
  const excludedAuthorId = articleAuthorId ? String(articleAuthorId) : "";
  return (members || []).filter((member) => {
    const memberStatus = String(member?.status || "active").toLowerCase();
    const userId = getWorkflowEntityId(member?.user);
    return (
      memberStatus === "active" &&
      EDITORIAL_REVIEWER_ROLES.has(member?.role) &&
      userId &&
      userId !== excludedAuthorId
    );
  });
};

export const validateRequestChangesComment = (raw) => {
  const value = String(raw || "").trim();
  if (!value) {
    return {
      valid: false,
      error: "Editorial feedback comment is required before requesting changes.",
      value,
    };
  }
  if (value.length < 3) {
    return {
      valid: false,
      error: "Feedback must be at least 3 characters.",
      value,
    };
  }
  if (value.length > 2000) {
    return {
      valid: false,
      error: "Feedback cannot exceed 2000 characters.",
      value,
    };
  }
  return { valid: true, error: "", value };
};

export const validateRejectReason = (raw) => {
  const value = String(raw || "").trim();
  if (!value) {
    return {
      valid: false,
      error: "A clear rejection reason is required before rejecting an article.",
      value,
    };
  }
  if (value.length < 3) {
    return {
      valid: false,
      error: "Rejection reason must be at least 3 characters.",
      value,
    };
  }
  if (value.length > 2000) {
    return {
      valid: false,
      error: "Rejection reason cannot exceed 2000 characters.",
      value,
    };
  }
  return { valid: true, error: "", value };
};

export const validateReviewerSelection = (reviewerId) => {
  const value = String(reviewerId || "").trim();
  if (!value) {
    return {
      valid: false,
      error: "Select an eligible Editor or Chief Admin reviewer.",
      value,
    };
  }
  return { valid: true, error: "", value };
};

export const validateWorkflowNote = (raw) => {
  const value = String(raw || "").trim();
  if (value.length > 2000) {
    return {
      valid: false,
      error: "Note cannot exceed 2000 characters.",
      value,
    };
  }
  return { valid: true, error: "", value };
};

export const isWorkflowConflictError = (err) =>
  Number(err?.statusCode ?? err?.status) === 409;

export const formatConflictRecoveryMessage = (err) =>
  `${err?.message ? `${err.message} ` : "Conflict detected: article was updated concurrently. "}Latest workflow state has been refreshed.`;

export const resolveNotificationTargetUrl = (notification) => {
  const rawActionUrl = String(notification?.actionUrl || "").trim();
  if (rawActionUrl.startsWith("/dashboard/")) {
    return rawActionUrl;
  }
  const articleId = getWorkflowEntityId(notification?.article);
  if (articleId) {
    return `/dashboard/articles/${articleId}`;
  }
  return "/dashboard/articles";
};

export const isWorkspaceArticleCurrent = (article, routeArticleId) => {
  const loadedId = getWorkflowEntityId(article);
  const targetId = routeArticleId ? String(routeArticleId) : "";
  return Boolean(loadedId && targetId && loadedId === targetId);
};
