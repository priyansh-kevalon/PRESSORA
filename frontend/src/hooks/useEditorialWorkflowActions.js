import { useCallback, useState } from "react";
import {
  approveWorkflowArticle,
  assignArticleReviewer,
  publishWorkflowArticle,
  rejectWorkflowArticle,
  reopenDraftWorkflowArticle,
  requestArticleChanges,
  startArticleReview,
  submitWorkflowArticle,
  withdrawWorkflowArticle,
} from "../services/articleWorkflowService.js";
import {
  formatConflictRecoveryMessage,
  isWorkflowConflictError,
} from "../utils/articleWorkflowHelpers.js";

/**
 * Shared Phase 11 workflow action orchestrator with optimistic concurrency
 * (`expectedVersion`), 409 conflict auto-refresh, and modal state management.
 */
export const useEditorialWorkflowActions = ({ onRefresh, members = [] } = {}) => {
  const [modalState, setModalState] = useState({
    open: false,
    mode: "request-changes",
    article: null,
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittingArticleId, setSubmittingArticleId] = useState("");
  const [modalError, setModalError] = useState("");
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  const clearFeedbackBanner = useCallback(() => {
    setFeedbackBanner(null);
  }, []);

  const closeModal = useCallback(() => {
    if (submitting) return;
    setModalError("");
    setModalState({ open: false, mode: "request-changes", article: null });
  }, [submitting]);

  const handleActionError = useCallback(
    async (err, { fromModal = false } = {}) => {
      if (isWorkflowConflictError(err)) {
        const msg = formatConflictRecoveryMessage(err);
        setFeedbackBanner({
          tone: "warning",
          text: msg,
        });
        if (fromModal) {
          setModalError("");
          setModalState({ open: false, mode: "request-changes", article: null });
        }
        if (onRefresh) {
          await Promise.resolve(onRefresh());
        }
        return;
      }

      const msg = err?.message || "Editorial workflow action failed.";
      if (fromModal) {
        setModalError(msg);
      } else {
        setFeedbackBanner({ tone: "error", text: msg });
      }
    },
    [onRefresh]
  );

  const executeTransition = useCallback(
    async (mode, article, { reviewerId = "", text = "" } = {}, fromModal = true) => {
      if (!article?.id || submitting) return false;

      const expectedVersion =
        typeof article.workflowVersion === "number"
          ? article.workflowVersion
          : undefined;

      setSubmitting(true);
      setSubmittingArticleId(article.id);
      if (fromModal) setModalError("");

      try {
        let res;
        switch (mode) {
          case "start-review":
            res = await startArticleReview(article.id, { expectedVersion });
            break;
          case "request-changes":
            res = await requestArticleChanges(article.id, {
              comment: text,
              expectedVersion,
            });
            break;
          case "assign":
            res = await assignArticleReviewer(article.id, {
              reviewerId,
              note: text,
              expectedVersion,
            });
            break;
          case "approve":
            res = await approveWorkflowArticle(article.id, {
              comment: text,
              expectedVersion,
            });
            break;
          case "reject":
            res = await rejectWorkflowArticle(article.id, {
              reason: text,
              expectedVersion,
            });
            break;
          case "publish":
            res = await publishWorkflowArticle(article.id, {
              note: text,
              expectedVersion,
            });
            break;
          case "submit":
            res = await submitWorkflowArticle(article.id, {
              note: text,
              expectedVersion,
            });
            break;
          case "reopen-draft":
            res = await reopenDraftWorkflowArticle(article.id, {
              note: text,
              expectedVersion,
            });
            break;
          case "withdraw":
            res = await withdrawWorkflowArticle(article.id, { expectedVersion });
            break;
          default:
            throw new Error(`Unsupported workflow action: ${mode}`);
        }

        setFeedbackBanner({
          tone: "success",
          text: res?.message || "Editorial workflow updated.",
        });
        setModalState({ open: false, mode: "request-changes", article: null });
        if (onRefresh) {
          await Promise.resolve(onRefresh(res?.data?.article));
        }
        return true;
      } catch (err) {
        await handleActionError(err, { fromModal });
        return false;
      } finally {
        setSubmitting(false);
        setSubmittingArticleId("");
      }
    },
    [handleActionError, onRefresh, submitting]
  );

  const triggerWorkflowAction = useCallback(
    (actionKey, article) => {
      if (!article || submitting) return;
      setFeedbackBanner(null);
      setModalError("");

      if (actionKey === "start-review") {
        executeTransition("start-review", article, {}, false);
        return;
      }

      setModalState({
        open: true,
        mode: actionKey,
        article,
      });
    },
    [executeTransition, submitting]
  );

  const handleModalConfirm = useCallback(
    async (payload) => {
      if (!modalState.article) return;
      await executeTransition(modalState.mode, modalState.article, payload, true);
    },
    [executeTransition, modalState.article, modalState.mode]
  );

  return {
    submitting,
    submittingArticleId,
    feedbackBanner,
    setFeedbackBanner,
    clearFeedbackBanner,
    triggerWorkflowAction,
    modalProps: {
      open: modalState.open,
      mode: modalState.mode,
      article: modalState.article,
      members,
      submitting,
      serverError: modalError,
      onConfirm: handleModalConfirm,
      onClose: closeModal,
    },
  };
};
