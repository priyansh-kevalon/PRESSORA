import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  addArticleCommentController,
  approveArticleController,
  assignReviewerController,
  createArticleController,
  getArticleDetailController,
  listArticleCommentsController,
  listArticleHistoryController,
  listArticlesController,
  publishArticleController,
  rejectArticleController,
  reopenDraftArticleController,
  requestChangesController,
  startReviewController,
  submitArticleController,
  updateArticleController,
  withdrawArticleController,
} from "../controllers/articleWorkflowController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateAddArticleComment,
  validateApproveArticle,
  validateArticleIdParam,
  validateAssignReviewer,
  validateCreateWorkflowArticle,
  validateListArticlesQuery,
  validatePublishArticle,
  validateRejectArticle,
  validateReopenDraft,
  validateRequestChanges,
  validateSubmitArticle,
  validateUpdateWorkflowArticle,
  validateWorkflowVersionAction,
} from "../middlewares/articleWorkflowValidation.js";

const router = Router();

router.use(protect, requireOrganization());

router.get("/", validateListArticlesQuery, listArticlesController);
router.post(
  "/",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_CREATE),
  validateCreateWorkflowArticle,
  createArticleController
);

router.get("/:articleId", validateArticleIdParam, getArticleDetailController);
router.patch(
  "/:articleId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_EDIT_OWN),
  validateUpdateWorkflowArticle,
  updateArticleController
);

router.post(
  "/:articleId/submit",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_SUBMIT),
  validateSubmitArticle,
  submitArticleController
);
router.post(
  "/:articleId/withdraw",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_EDIT_OWN),
  validateWorkflowVersionAction,
  withdrawArticleController
);
router.post(
  "/:articleId/reopen-draft",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_EDIT_OWN),
  validateReopenDraft,
  reopenDraftArticleController
);

router.patch(
  "/:articleId/assign",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_ASSIGN),
  validateAssignReviewer,
  assignReviewerController
);
router.post(
  "/:articleId/start-review",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_REVIEW),
  validateWorkflowVersionAction,
  startReviewController
);
router.post(
  "/:articleId/request-changes",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_REVIEW),
  validateRequestChanges,
  requestChangesController
);
router.post(
  "/:articleId/approve",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_APPROVE),
  validateApproveArticle,
  approveArticleController
);
router.post(
  "/:articleId/reject",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_APPROVE),
  validateRejectArticle,
  rejectArticleController
);
router.post(
  "/:articleId/publish",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_PUBLISH),
  validatePublishArticle,
  publishArticleController
);

router.get(
  "/:articleId/comments",
  validateArticleIdParam,
  listArticleCommentsController
);
router.post(
  "/:articleId/comments",
  verifyCsrf,
  validateAddArticleComment,
  addArticleCommentController
);
router.get(
  "/:articleId/history",
  validateArticleIdParam,
  listArticleHistoryController
);

export default router;
