import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  assignCollectionSubmission,
  createCollectionCenter,
  createCollectionSubmission,
  listCollectionCenterOperators,
  listCollectionCenters,
  listCollectionSubmissions,
  updateCollectionSubmissionStatus,
} from "../services/collectionWorkspaceService.js";

export const getCollectionCentersController = asyncHandler(async (req, res) => {
  const centers = await listCollectionCenters({
    organizationId: req.organization._id,
    userId: req.user._id,
    role: req.membership.role,
  });
  res.status(200).json(new ApiResponse(200, { centers }, "Collection centers loaded."));
});

export const createCollectionCenterController = asyncHandler(async (req, res) => {
  const center = await createCollectionCenter({
    organizationId: req.organization._id,
    actorId: req.user._id,
    role: req.membership.role,
    payload: req.body,
  });
  res.status(201).json(new ApiResponse(201, { center }, "Collection center created."));
});

export const getCollectionCenterOperatorsController = asyncHandler(async (req, res) => {
  const operators = await listCollectionCenterOperators({
    organizationId: req.organization._id,
    actorUser: req.user,
    role: req.membership.role,
    centerId: req.params.centerId,
  });
  res.status(200).json(new ApiResponse(200, { operators }, "Assigned operators loaded."));
});

export const getCollectionSubmissionsController = asyncHandler(async (req, res) => {
  const data = await listCollectionSubmissions({
    organizationId: req.organization._id,
    userId: req.user._id,
    actorUser: req.user,
    role: req.membership.role,
    centerId: req.query.centerId || "",
    status: req.query.status || "",
    search: req.query.search || "",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });
  res.status(200).json(new ApiResponse(200, data, "Collection submissions loaded."));
});

export const createCollectionSubmissionController = asyncHandler(async (req, res) => {
  const submission = await createCollectionSubmission({
    organizationId: req.organization._id,
    actorUser: req.user,
    role: req.membership.role,
    payload: req.body,
  });
  res.status(201).json(new ApiResponse(201, { submission }, "Submission recorded."));
});

export const updateCollectionSubmissionStatusController = asyncHandler(async (req, res) => {
  const submission = await updateCollectionSubmissionStatus({
    organizationId: req.organization._id,
    actorUser: req.user,
    role: req.membership.role,
    submissionId: req.params.submissionId,
    status: req.body.status,
  });
  res.status(200).json(new ApiResponse(200, { submission }, "Collection status updated."));
});

export const assignCollectionSubmissionController = asyncHandler(async (req, res) => {
  const submission = await assignCollectionSubmission({
    organizationId: req.organization._id,
    actorUser: req.user,
    role: req.membership.role,
    submissionId: req.params.submissionId,
    operatorId: req.body.operatorId,
  });
  res.status(200).json(new ApiResponse(200, { submission }, "Collection task assigned."));
});
