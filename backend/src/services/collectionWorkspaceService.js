import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import { ORG_ROLE_KEYS, USER_ROLES } from "../config/roles.js";
import { SCOPE_TYPES } from "../config/scopeTypes.js";
import CollectionCenter from "../models/CollectionCenter.js";
import CollectedNews, {
  COLLECTED_IMPORT_METHODS,
  COLLECTED_IMPORT_STATUSES,
  COLLECTED_VERIFICATION_STATUSES,
  COLLECTION_WORK_STATUSES,
} from "../models/CollectedNews.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import ScopedAssignment, {
  SCOPED_ASSIGNMENT_STATUSES,
} from "../models/ScopedAssignment.js";
import EditorialActivity from "../models/EditorialActivity.js";
import { assertResourceScopeAccess } from "./scopeService.js";
import { evaluateCollectedItemDuplicates } from "./news/newsCollectionService.js";

const requirePermission = (role, permission) => {
  if (!roleHasPermission(role, permission)) {
    throw new ApiError(403, "You do not have permission to access collection work.");
  }
};

const ensureId = (value, label) => {
  if (!mongoose.Types.ObjectId.isValid(String(value || ""))) {
    throw new ApiError(400, `${label} ID is invalid.`);
  }
  return String(value);
};

const validateCenterAccess = async ({
  organizationId,
  actorUser,
  membershipRole,
  center,
}) => {
  await assertResourceScopeAccess({
    organizationId,
    actorUser,
    scopeType: SCOPE_TYPES.COLLECTION_CENTER,
    resource: center,
    roles: [membershipRole],
  });
};

const listAssignedCenters = async ({ organizationId, userId, role }) => {
  const assignments = await ScopedAssignment.find({
    organization: organizationId,
    user: userId,
    role,
    scopeType: SCOPE_TYPES.COLLECTION_CENTER,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  }).select("scopeRef");
  const centerIds = assignments.map((assignment) => assignment.scopeRef);
  if (!centerIds.length) return [];
  return CollectionCenter.find({
    _id: { $in: centerIds },
    organization: organizationId,
    isActive: true,
  }).sort({ name: 1 }).lean();
};

const loadCenter = async (organizationId, centerId) => {
  ensureId(centerId, "Collection center");
  const center = await CollectionCenter.findOne({
    _id: centerId,
    organization: organizationId,
    isActive: true,
  });
  if (!center) throw new ApiError(404, "Active collection center not found.");
  return center;
};

const loadSubmission = async ({
  organizationId,
  submissionId,
  actorUser,
  membershipRole,
  allowOperatorOwn = true,
}) => {
  ensureId(submissionId, "Submission");
  const item = await CollectedNews.findOne({
    _id: submissionId,
    organization: organizationId,
    collectionCenter: { $ne: null },
  });
  if (!item) throw new ApiError(404, "Collection submission not found.");
  const center = await loadCenter(organizationId, item.collectionCenter);
  await validateCenterAccess({
    organizationId,
    actorUser,
    membershipRole,
    center,
  });
  if (
    membershipRole === ORG_ROLE_KEYS.COLLECTION_OPERATOR &&
    allowOperatorOwn &&
    String(item.createdBy || "") !== String(actorUser._id) &&
    String(item.collectionAssignedTo || "") !== String(actorUser._id)
  ) {
    throw new ApiError(403, "This submission is not assigned to you.");
  }
  return { item, center };
};

export const listCollectionCenters = async ({
  organizationId,
  userId,
  role,
}) => {
  requirePermission(role, PERMISSIONS.COLLECTION_CENTERS_VIEW);
  if ([USER_ROLES.ADMIN, USER_ROLES.EDITOR].includes(role)) {
    return CollectionCenter.find({ organization: organizationId })
      .sort({ name: 1 })
      .lean();
  }
  return listAssignedCenters({ organizationId, userId, role });
};

export const listCollectionCenterOperators = async ({
  organizationId,
  actorUser,
  role,
  centerId,
}) => {
  requirePermission(role, PERMISSIONS.COLLECTION_SUBMISSIONS_ASSIGN);
  const center = await loadCenter(organizationId, centerId);
  await validateCenterAccess({
    organizationId,
    actorUser,
    membershipRole: role,
    center,
  });
  const assignments = await ScopedAssignment.find({
    organization: organizationId,
    role: ORG_ROLE_KEYS.COLLECTION_OPERATOR,
    scopeType: SCOPE_TYPES.COLLECTION_CENTER,
    scopeRef: center._id,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  }).select("membership user");
  const operatorIds = assignments.map((item) => item.user);
  if (!operatorIds.length) return [];
  const memberships = await OrganizationMembership.find({
    organization: organizationId,
    user: { $in: operatorIds },
    role: ORG_ROLE_KEYS.COLLECTION_OPERATOR,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  }).populate("user", "fullName email").lean();
  return memberships.map((membership) => ({
    id: String(membership.user?._id || membership.user),
    fullName: membership.user?.fullName || "",
  }));
};

export const createCollectionCenter = async ({
  organizationId,
  actorId,
  role,
  payload,
}) => {
  requirePermission(role, PERMISSIONS.COLLECTION_CENTERS_MANAGE);
  const name = String(payload.name || "").trim();
  const code = String(payload.code || "").trim().toUpperCase();
  const region = String(payload.region || "").trim();
  if (name.length < 2 || name.length > 120) {
    throw new ApiError(400, "Center name must be between 2 and 120 characters.");
  }
  if (!/^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(code)) {
    throw new ApiError(400, "Center code must be 2–32 letters, numbers, dashes, or underscores.");
  }
  if (region.length > 120) throw new ApiError(400, "Center region is too long.");
  return CollectionCenter.create({
    organization: organizationId,
    name,
    code,
    region,
    createdBy: actorId,
  });
};

export const listCollectionSubmissions = async ({
  organizationId,
  userId,
  actorUser,
  role,
  centerId = "",
  status = "",
  search = "",
  page = 1,
  limit = 20,
}) => {
  requirePermission(role, PERMISSIONS.COLLECTION_SUBMISSIONS_VIEW);
  const isOrgManager = [USER_ROLES.ADMIN, USER_ROLES.EDITOR].includes(role);
  let centers;
  if (isOrgManager) {
    centers = await CollectionCenter.find({ organization: organizationId, isActive: true })
      .select("_id")
      .lean();
  } else {
    centers = await listAssignedCenters({ organizationId, userId, role });
  }
  const centerIds = centers.map((center) => String(center._id));
  if (centerId) {
    ensureId(centerId, "Collection center");
    if (!centerIds.includes(String(centerId))) {
      throw new ApiError(403, "Collection center is outside your assigned scope.");
    }
  }
  const query = {
    organization: organizationId,
    collectionCenter: centerId || { $in: centerIds },
  };
  if (!centerId && centerIds.length === 0) {
    return { submissions: [], pagination: { page: 1, limit: 20, total: 0, pages: 1 } };
  }
  if (status) {
    if (!COLLECTION_WORK_STATUSES.includes(status)) {
      throw new ApiError(400, "Collection status is invalid.");
    }
    query.collectionStatus = status;
  }
  if (role === ORG_ROLE_KEYS.COLLECTION_OPERATOR) {
    query.$or = [{ createdBy: userId }, { collectionAssignedTo: userId }];
  }
  const safeSearch = String(search || "").trim().slice(0, 100);
  if (safeSearch) query.headline = new RegExp(
    safeSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    "i"
  );
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const [submissions, total] = await Promise.all([
    CollectedNews.find(query)
      .populate("collectionCenter", "name code region")
      .populate("collectionAssignedTo", "fullName")
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    CollectedNews.countDocuments(query),
  ]);
  return {
    submissions,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

export const createCollectionSubmission = async ({
  organizationId,
  actorUser,
  role,
  payload,
}) => {
  requirePermission(role, PERMISSIONS.COLLECTION_SUBMISSIONS_CREATE);
  const center = await loadCenter(organizationId, payload.centerId);
  await validateCenterAccess({
    organizationId,
    actorUser,
    membershipRole: role,
    center,
  });
  const headline = String(payload.headline || "").trim();
  const excerpt = String(payload.excerpt || "").trim();
  const content = String(payload.content || "").trim();
  const sourceName = String(payload.sourceName || "").trim();
  const originalUrl = String(payload.originalUrl || "").trim();
  if (headline.length < 3 || headline.length > 260) {
    throw new ApiError(400, "Headline must be between 3 and 260 characters.");
  }
  if (excerpt.length > 2500 || content.length > 20000 || sourceName.length > 160) {
    throw new ApiError(400, "Submission content exceeds its allowed length.");
  }
  if (originalUrl) {
    let parsed;
    try {
      parsed = new URL(originalUrl);
    } catch {
      throw new ApiError(400, "Source URL is invalid.");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new ApiError(400, "Source URL must use HTTP or HTTPS.");
    }
  }
  const duplicateEvaluation = await evaluateCollectedItemDuplicates({
    organizationId,
    collectionCenterId: center._id,
    headline,
    excerpt,
    content,
  });
  const item = await CollectedNews.create({
    organization: organizationId,
    collectionCenter: center._id,
    collectionStatus: "submitted",
    headline,
    excerpt,
    content,
    sourceNameSnapshot: sourceName || "Collection center submission",
    sourceTypeSnapshot: "manual",
    originalUrl,
    language: String(payload.language || "English").trim().slice(0, 60) || "English",
    category: String(payload.category || "General").trim().slice(0, 60) || "General",
    location: payload.location && typeof payload.location === "object" ? payload.location : {},
    duplicateStatus: duplicateEvaluation.duplicateStatus,
    duplicateGroupId: duplicateEvaluation.duplicateGroupId,
    duplicateMatches: duplicateEvaluation.duplicateMatches,
    verificationStatus: COLLECTED_VERIFICATION_STATUSES.PENDING,
    importMethod: COLLECTED_IMPORT_METHODS.MANUAL,
    importStatus: COLLECTED_IMPORT_STATUSES.COLLECTED,
    createdBy: actorUser._id,
  });
  await EditorialActivity.create({
    organization: organizationId,
    actor: actorUser._id,
    action: "collection.submission_created",
    summary: `Collected submission "${headline.slice(0, 80)}" at ${center.name}`,
    metadata: {
      collectionCenterId: center._id,
      collectedNewsId: item._id,
      duplicateStatus: item.duplicateStatus,
    },
  });
  return item;
};

export const updateCollectionSubmissionStatus = async ({
  organizationId,
  actorUser,
  role,
  submissionId,
  status,
}) => {
  requirePermission(role, PERMISSIONS.COLLECTION_SUBMISSIONS_MANAGE);
  if (!COLLECTION_WORK_STATUSES.includes(status)) {
    throw new ApiError(400, "Collection status is invalid.");
  }
  const { item, center } = await loadSubmission({
    organizationId,
    submissionId,
    actorUser,
    membershipRole: role,
    allowOperatorOwn: false,
  });
  if (status === "sent_to_newsroom") {
    throw new ApiError(
      409,
      "Newsroom handoff must use the existing editorial import workflow."
    );
  }
  const previousStatus = item.collectionStatus;
  item.collectionStatus = status;
  item.verifiedBy = actorUser._id;
  item.verifiedAt = new Date();
  await item.save();
  await EditorialActivity.create({
    organization: organizationId,
    actor: actorUser._id,
    action: "collection.submission_status_changed",
    summary: `Collection status changed from ${previousStatus || "submitted"} to ${status}`,
    metadata: { collectionCenterId: center._id, collectedNewsId: item._id },
  });
  return item;
};

export const assignCollectionSubmission = async ({
  organizationId,
  actorUser,
  role,
  submissionId,
  operatorId,
}) => {
  requirePermission(role, PERMISSIONS.COLLECTION_SUBMISSIONS_ASSIGN);
  const { item, center } = await loadSubmission({
    organizationId,
    submissionId,
    actorUser,
    membershipRole: role,
    allowOperatorOwn: false,
  });
  if (operatorId === null || operatorId === "") {
    item.collectionAssignedTo = null;
    item.collectionAssignedBy = actorUser._id;
    item.collectionAssignedAt = new Date();
    await item.save();
    return item;
  }
  const targetId = ensureId(operatorId, "Operator");
  const membership = await OrganizationMembership.findOne({
    organization: organizationId,
    user: targetId,
    role: ORG_ROLE_KEYS.COLLECTION_OPERATOR,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  }).select("_id").lean();
  if (!membership) throw new ApiError(404, "Active collection operator membership not found.");
  const assignment = await ScopedAssignment.exists({
    organization: organizationId,
    membership: membership._id,
    user: targetId,
    role: ORG_ROLE_KEYS.COLLECTION_OPERATOR,
    scopeType: SCOPE_TYPES.COLLECTION_CENTER,
    scopeRef: center._id,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  });
  if (!assignment) {
    throw new ApiError(403, "Operator is not assigned to this collection center.");
  }
  item.collectionAssignedTo = targetId;
  item.collectionAssignedBy = actorUser._id;
  item.collectionAssignedAt = new Date();
  await item.save();
  await EditorialActivity.create({
    organization: organizationId,
    actor: actorUser._id,
    targetUser: targetId,
    action: "collection.submission_assigned",
    summary: `Collection submission assigned to an operator at ${center.name}`,
    metadata: { collectionCenterId: center._id, collectedNewsId: item._id },
  });
  return item;
};
