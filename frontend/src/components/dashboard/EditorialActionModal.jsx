import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquareWarning,
  RotateCcw,
  Send,
  ShieldAlert,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import {
  filterEligibleReviewers,
  getWorkflowEntityId,
  validateRejectReason,
  validateRequestChangesComment,
  validateReviewerSelection,
  validateWorkflowNote,
} from "../../utils/articleWorkflowHelpers.js";

const MODAL_CONFIG = {
  "request-changes": {
    title: "Request Editorial Changes",
    subtitle:
      "Return this submission to the author with actionable editorial revision guidance.",
    confirmLabel: "Send Change Request",
    tone: "warning",
    icon: MessageSquareWarning,
    textLabel: "Required Revision Feedback *",
    textPlaceholder:
      "Specify sections needing stronger sourcing, clarity improvements, or factual verification...",
    requiresText: true,
    validator: validateRequestChangesComment,
  },
  reject: {
    title: "Reject Article",
    subtitle:
      "Record a mandatory editorial rejection reason. The author can later reopen the story as a draft if appropriate.",
    confirmLabel: "Confirm Rejection",
    tone: "danger",
    icon: XCircle,
    textLabel: "Mandatory Rejection Reason *",
    textPlaceholder:
      "Explain why this submission is being rejected (at least 3 characters)...",
    requiresText: true,
    validator: validateRejectReason,
  },
  assign: {
    title: "Assign Editorial Reviewer",
    subtitle:
      "Route this submission to an active Editor or Chief Admin in your organization.",
    confirmLabel: "Assign Reviewer",
    tone: "primary",
    icon: UserCheck,
    textLabel: "Assignment Note (Optional)",
    textPlaceholder: "Optional desk instructions for the assigned reviewer...",
    requiresText: false,
    validator: validateWorkflowNote,
  },
  "reopen-draft": {
    title: "Reopen Rejected Article as Draft",
    subtitle:
      "Move this rejected story back to Draft so revisions can be completed before resubmission.",
    confirmLabel: "Reopen as Draft",
    tone: "primary",
    icon: RotateCcw,
    textLabel: "Reopen Note (Optional)",
    textPlaceholder: "Optional note explaining the revision plan...",
    requiresText: false,
    validator: validateWorkflowNote,
  },
  submit: {
    title: "Submit Article for Editorial Review",
    subtitle:
      "Send this story to the desk queue. Editors and Admins will be notified to begin review.",
    confirmLabel: "Submit Article",
    tone: "primary",
    icon: Send,
    textLabel: "Submission / Revision Note (Optional)",
    textPlaceholder:
      "Summarize changes made or context for the reviewing editor...",
    requiresText: false,
    validator: validateWorkflowNote,
  },
  approve: {
    title: "Approve Article for Edition Planning",
    subtitle:
      "Confirm editorial approval. Any active organization verification sign-off policy is checked by the backend.",
    confirmLabel: "Approve Article",
    tone: "success",
    icon: CheckCircle2,
    textLabel: "Approval Note (Optional)",
    textPlaceholder: "Optional sign-off or desk clearance note...",
    requiresText: false,
    validator: validateWorkflowNote,
  },
  publish: {
    title: "Publish Approved Article",
    subtitle:
      "Publish this approved story to finalize its editorial release state.",
    confirmLabel: "Publish Article",
    tone: "success",
    icon: CheckCircle2,
    textLabel: "Publication Note (Optional)",
    textPlaceholder: "Optional release or edition placement note...",
    requiresText: false,
    validator: validateWorkflowNote,
  },
  withdraw: {
    title: "Withdraw Submission to Draft",
    subtitle:
      "Pull this article back from the review queue into Draft so you can keep editing.",
    confirmLabel: "Withdraw to Draft",
    tone: "warning",
    icon: ShieldAlert,
    textLabel: "",
    textPlaceholder: "",
    requiresText: false,
    validator: () => ({ valid: true, error: "", value: "" }),
  },
};

const TONE_CLASSES = {
  danger: "bg-rose-700 text-white hover:bg-rose-800",
  warning: "bg-amber-600 text-white hover:bg-amber-700",
  success: "bg-emerald-700 text-white hover:bg-emerald-800",
  primary: "bg-[#0B132B] text-white hover:bg-[#132043]",
};

const EditorialActionModal = ({
  open,
  mode = "request-changes",
  article = null,
  members = [],
  submitting = false,
  serverError = "",
  onConfirm,
  onClose,
}) => {
  const [textValue, setTextValue] = useState("");
  const [selectedReviewerId, setSelectedReviewerId] = useState("");
  const [validationError, setValidationError] = useState("");

  const authorId = getWorkflowEntityId(article?.author);
  const currentReviewerId = getWorkflowEntityId(article?.assignedReviewer);
  const eligibleReviewers = filterEligibleReviewers(members, authorId);

  useEffect(() => {
    if (!open) return;
    setTextValue("");
    setValidationError("");
    if (mode === "assign") {
      setSelectedReviewerId(currentReviewerId || "");
    } else {
      setSelectedReviewerId("");
    }
  }, [open, mode, article?.id, currentReviewerId]);

  if (!open || !article) return null;

  const cfg = MODAL_CONFIG[mode] || MODAL_CONFIG["request-changes"];
  const Icon = cfg.icon;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (submitting) return;
    setValidationError("");

    if (mode === "assign") {
      const reviewerCheck = validateReviewerSelection(selectedReviewerId);
      if (!reviewerCheck.valid) {
        setValidationError(reviewerCheck.error);
        return;
      }
      const noteCheck = cfg.validator(textValue);
      if (!noteCheck.valid) {
        setValidationError(noteCheck.error);
        return;
      }
      onConfirm({
        reviewerId: reviewerCheck.value,
        note: noteCheck.value,
      });
      return;
    }

    const textCheck = cfg.validator(textValue);
    if (!textCheck.valid) {
      setValidationError(textCheck.error);
      return;
    }

    onConfirm({
      text: textCheck.value,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="editorial-action-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0B132B]">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="editorial-action-modal-title"
                className="font-serif text-lg font-semibold text-[#0B132B]"
              >
                {cfg.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{cfg.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <p className="font-semibold text-[#0B132B]">{article.title}</p>
            <p className="mt-0.5 text-slate-500">
              Current Status:{" "}
              <span className="font-semibold text-slate-700">
                {article.status}
              </span>{" "}
              &middot; Revision v{article.revisionNumber ?? 1} (workflow v
              {article.workflowVersion ?? 0})
            </p>
          </div>

          {mode === "assign" && (
            <div>
              <label
                htmlFor="editorial-reviewer-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Select Reviewer *
              </label>
              {eligibleReviewers.length === 0 ? (
                <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  No eligible active Admin or Editor reviewers found outside the
                  article author.
                </p>
              ) : (
                <select
                  id="editorial-reviewer-select"
                  value={selectedReviewerId}
                  onChange={(e) => {
                    setSelectedReviewerId(e.target.value);
                    if (validationError) setValidationError("");
                  }}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0B132B] focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
                >
                  <option value="">Choose an Editor or Admin...</option>
                  {eligibleReviewers.map((member) => {
                    const userId = getWorkflowEntityId(member.user);
                    return (
                      <option key={userId} value={userId}>
                        {member.user?.fullName || member.user?.email} (
                        {member.role})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          )}

          {cfg.textLabel && (
            <div>
              <label
                htmlFor="editorial-action-textarea"
                className="block text-xs font-semibold text-slate-700"
              >
                {cfg.textLabel}
              </label>
              <textarea
                id="editorial-action-textarea"
                rows={4}
                value={textValue}
                onChange={(e) => {
                  setTextValue(e.target.value);
                  if (validationError) setValidationError("");
                }}
                disabled={submitting}
                placeholder={cfg.textPlaceholder}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
              />
            </div>
          )}

          {(validationError || serverError) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{validationError || serverError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                (mode === "assign" && eligibleReviewers.length === 0)
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                TONE_CLASSES[cfg.tone] || TONE_CLASSES.primary
              }`}
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? "Processing..." : cfg.confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditorialActionModal;
