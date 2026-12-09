import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  addArticleComment,
  approveWorkflowArticle,
  assignArticleReviewer,
  createWorkflowArticle,
  getWorkflowArticleDetail,
  listArticleComments,
  listArticleWorkflowHistory,
  listWorkflowArticles,
  publishWorkflowArticle,
  rejectWorkflowArticle,
  reopenWorkflowArticleAsDraft,
  requestArticleChanges,
  startArticleReview,
  submitWorkflowArticle,
  updateWorkflowArticleContent,
  withdrawWorkflowArticle,
} from "../services/articleWorkflowService.js";

export const listArticlesController = asyncHandler(async (req, res) => {
  const data = await listWorkflowArticles({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    status: req.query.status || "",
    authorId: req.query.authorId || "",
    assignedReviewer: req.query.assignedReviewer || "",
    unassignedOnly:
      req.query.unassignedOnly === "true" || req.query.unassignedOnly === "1",
    newspaperId: req.query.newspaperId || "",
    categoryId: req.query.categoryId || "",
    search: req.query.search || "",
    mine: req.query.mine === "true" || req.query.mine === "1",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Articles retrieved successfully."));
});

export const createArticleController = asyncHandler(async (req, res) => {
  const article = await createWorkflowArticle({
    organization: req.organization,
    user: req.user,
    title: req.body.title,
    section: req.body.section,
    summary: req.body.summary,
    content: req.body.content,
    status: req.body.status,
    newspaperId: req.body.newspaperId || null,
    categoryId: req.body.categoryId || null,
    language: req.body.language,
    languageCode: req.body.languageCode,
    sourceInfo: req.body.sourceInfo,
    featuredImage: req.body.featuredImage,
  });

  res
    .status(201)
    .json(new ApiResponse(201, { article }, "Article created successfully."));
});

export const getArticleDetailController = asyncHandler(async (req, res) => {
  const data = await getWorkflowArticleDetail({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, data, "Article dossier retrieved."));
});

export const updateArticleController = asyncHandler(async (req, res) => {
  const article = await updateWorkflowArticleContent({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    updates: req.body,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article updated successfully."));
});

export const submitArticleController = asyncHandler(async (req, res) => {
  const article = await submitWorkflowArticle({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    expectedVersion: req.body.expectedVersion,
    note: req.body.note || "",
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { article }, "Article submitted for editorial review.")
    );
});

export const withdrawArticleController = asyncHandler(async (req, res) => {
  const article = await withdrawWorkflowArticle({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article withdrawn to Draft."));
});

export const reopenDraftArticleController = asyncHandler(async (req, res) => {
  const article = await reopenWorkflowArticleAsDraft({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    expectedVersion: req.body.expectedVersion,
    note: req.body.note || "",
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { article }, "Rejected article reopened as Draft.")
    );
});

export const assignReviewerController = asyncHandler(async (req, res) => {
  const article = await assignArticleReviewer({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    reviewerId: req.body.reviewerId,
    expectedVersion: req.body.expectedVersion,
    note: req.body.note || "",
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { article }, "Editorial reviewer assigned cleanly.")
    );
});

export const startReviewController = asyncHandler(async (req, res) => {
  const article = await startArticleReview({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article moved to Under Review."));
});

export const requestChangesController = asyncHandler(async (req, res) => {
  const article = await requestArticleChanges({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    comment: req.body.comment,
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { article },
        "Editorial change request sent to author."
      )
    );
});

export const approveArticleController = asyncHandler(async (req, res) => {
  const article = await approveWorkflowArticle({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    comment: req.body.comment || "",
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { article },
        "Article approved and ready for edition planning."
      )
    );
});

export const rejectArticleController = asyncHandler(async (req, res) => {
  const article = await rejectWorkflowArticle({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    reason: req.body.reason ?? req.body.comment ?? "",
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article marked as Rejected."));
});

export const publishArticleController = asyncHandler(async (req, res) => {
  const article = await publishWorkflowArticle({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    note: req.body.note || "",
    expectedVersion: req.body.expectedVersion,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { article }, "Article published cleanly."));
});

export const listArticleCommentsController = asyncHandler(async (req, res) => {
  const comments = await listArticleComments({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { comments }, "Editorial comments retrieved.")
    );
});

export const addArticleCommentController = asyncHandler(async (req, res) => {
  const comment = await addArticleComment({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    comment: req.body.comment,
    type: req.body.type,
  });

  res
    .status(201)
    .json(
      new ApiResponse(201, { comment }, "Editorial comment added cleanly.")
    );
});

export const listArticleHistoryController = asyncHandler(async (req, res) => {
  const history = await listArticleWorkflowHistory({
    organization: req.organization,
    membership: req.membership,
    user: req.user,
    articleId: req.params.articleId,
    limit: req.query.limit || 50,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { history }, "Editorial audit history retrieved."));
});
