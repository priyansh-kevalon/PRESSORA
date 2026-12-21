import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import {
  ASSIGNABLE_ORG_ROLES,
  ORG_ROLE_KEYS,
  USER_ROLES,
} from "../config/roles.js";
import {
  SCOPE_TYPES,
  getScopeTypeDef,
  isValidScopeType,
  normalizeScopeKey,
} from "../config/scopeTypes.js";
import Organization from "../models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import ScopedAssignment, {
  SCOPED_ASSIGNMENT_STATUSES,
} from "../models/ScopedAssignment.js";
import Newspaper from "../models/Newspaper.js";
import Edition from "../models/Edition.js";
import CollectionCenter from "../models/CollectionCenter.js";
import { validateOrganizationAccess } from "./organizationService.js";

const ensureObjectId = (value, label) => {
  if (!mongoose.Types.ObjectId.isValid(String(value || ""))) {
    throw new ApiError(400, `Invalid ${label}`);
  }
  return String(value);
};

const toId = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value._id) return value._id.toString();
  return value.toString();
};

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const uniqueStrings = (values) =>
  Array.from(new Set(values.map((v) => String(v)).filter(Boolean)));

// Explicit role/scope compatibility for scoped organization workspaces.
const ROLE_SCOPE_TYPES = Object.freeze({
  [ORG_ROLE_KEYS.STATE_MANAGER]: Object.freeze([
    SCOPE_TYPES.STATE,
    SCOPE_TYPES.PUBLICATION,
  ]),
  [ORG_ROLE_KEYS.EDITION_MANAGER]: Object.freeze([SCOPE_TYPES.EDITION]),
  [ORG_ROLE_KEYS.DESIGNER]: Object.freeze([
    SCOPE_TYPES.STATE,
    SCOPE_TYPES.PUBLICATION,
    SCOPE_TYPES.EDITION,
  ]),
  [ORG_ROLE_KEYS.PREPRESS_OPERATOR]: Object.freeze([
    SCOPE_TYPES.STATE,
    SCOPE_TYPES.PUBLICATION,
    SCOPE_TYPES.EDITION,
  ]),
  [ORG_ROLE_KEYS.COLLECTION_MANAGER]: Object.freeze([
    SCOPE_TYPES.COLLECTION_CENTER,
  ]),
  [ORG_ROLE_KEYS.COLLECTION_OPERATOR]: Object.freeze([
    SCOPE_TYPES.COLLECTION_CENTER,
  ]),
});

export const isScopedPanelRole = (role) =>
  Boolean(ROLE_SCOPE_TYPES[role]);

const assertRoleScopeCompatible = (role, scopeType) => {
  const allowed = ROLE_SCOPE_TYPES[role];
  if (allowed && !allowed.includes(scopeType)) {
    throw new ApiError(
      400,
      `${role} assignments are only valid for: ${allowed.join(", ")}`
    );
  }
};

const SCOPE_REF_RESOLVERS = Object.freeze({
  [SCOPE_TYPES.PUBLICATION]: async ({ scopeRef, organizationId }) => {
    const newspaper = await Newspaper.findById(scopeRef)
      .select("_id organization name slug distribution")
      .lean();
    if (!newspaper) {
      throw new ApiError(404, "Publication scope target was not found");
    }
    if (toId(newspaper.organization) !== String(organizationId)) {
      throw new ApiError(403, "Publication scope target does not belong to this organization");
    }
    return {
      scopeType: SCOPE_TYPES.PUBLICATION,
      scopeRef: toId(newspaper._id),
      scopeKey: "",
      resource: {
        id: toId(newspaper._id),
        name: newspaper.name || "",
        slug: newspaper.slug || "",
        state: newspaper.distribution?.state || "",
        stateCode: newspaper.distribution?.stateCode || "",
      },
    };
  },
  [SCOPE_TYPES.EDITION]: async ({ scopeRef, organizationId }) => {
    const edition = await Edition.findById(scopeRef)
      .select("_id organization newspaper name editionCode publicationDate")
      .lean();
    if (!edition) {
      throw new ApiError(404, "Edition scope target was not found");
    }
    if (toId(edition.organization) !== String(organizationId)) {
      throw new ApiError(403, "Edition scope target does not belong to this organization");
    }
    return {
      scopeType: SCOPE_TYPES.EDITION,
      scopeRef: toId(edition._id),
      scopeKey: "",
      resource: {
        id: toId(edition._id),
        name: edition.name || "",
        editionCode: edition.editionCode || "",
        newspaper: toId(edition.newspaper),
      },
    };
  },
  [SCOPE_TYPES.COLLECTION_CENTER]: async ({ scopeRef, organizationId }) => {
    const center = await CollectionCenter.findById(scopeRef)
      .select("_id organization name code")
      .lean();
    if (!center) {
      throw new ApiError(404, "Collection center scope target was not found");
    }
    if (toId(center.organization) !== String(organizationId)) {
      throw new ApiError(403, "Collection center scope target does not belong to this organization");
    }
    return {
      scopeType: SCOPE_TYPES.COLLECTION_CENTER,
      scopeRef: toId(center._id),
      scopeKey: "",
      resource: {
        id: toId(center._id),
        name: center.name || "",
        label: center.name || "",
        code: center.code || "",
      },
    };
  },
});

export const validateScope = async ({ organizationId, scopeType, scopeRef, scopeKey }) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  if (!isValidScopeType(scopeType)) {
    throw new ApiError(400, "Invalid scope type");
  }

  const def = getScopeTypeDef(scopeType);
  if (!def) {
    throw new ApiError(400, "Unsupported scope type");
  }

  if (def.mode === "key") {
    const normalizedKey = normalizeScopeKey(scopeKey);
    if (!normalizedKey) {
      throw new ApiError(400, `${def.label} scope key is required`);
    }
    if (scopeRef) {
      throw new ApiError(400, `${def.label} scope does not accept a scope reference`);
    }
    return {
      organization: orgId,
      scopeType,
      scopeRef: null,
      scopeKey: normalizedKey,
      resource: { key: normalizedKey },
    };
  }

  // mode === "ref"
  const refId = ensureObjectId(scopeRef, `${def.label.toLowerCase()} scope reference`);
  if (scopeKey) {
    throw new ApiError(400, `${def.label} scope does not accept a scope key`);
  }

  const resolver = SCOPE_REF_RESOLVERS[scopeType];
  if (!resolver) {
    // Fail closed: recognized scope type without a configured resolver/model.
    throw new ApiError(400, `${def.label} scope target is not supported for assignment yet`);
  }

  const resolved = await resolver({ scopeRef: refId, organizationId: orgId });
  return {
    organization: orgId,
    scopeType,
    scopeRef: resolved.scopeRef,
    scopeKey: "",
    resource: resolved.resource,
  };
};

const assertCanManageAssignments = ({ actor, membership, assignRole }) => {
  if (!membership || membership.status !== MEMBERSHIP_STATUSES.ACTIVE) {
    throw new ApiError(403, "You do not have access to this organization");
  }

  const canManage = roleHasPermission(membership.role, PERMISSIONS.ORG_MEMBERS_MANAGE);
  if (!canManage) {
    throw new ApiError(403, "You do not have permission to manage scoped assignments");
  }

  // Privilege escalation guard: assigning Admin role requires explicit admin-assignment permission.
  if (assignRole === USER_ROLES.ADMIN && !roleHasPermission(membership.role, PERMISSIONS.ORG_ASSIGN_ADMIN)) {
    throw new ApiError(403, "You do not have permission to assign the Admin role");
  }

  // Actor must be a real authenticated user.
  if (!actor?._id) {
    throw new ApiError(401, "Authentication is required");
  }
};

export const createScopedAssignment = async ({
  organizationId,
  membershipId,
  role,
  scopeType,
  scopeRef = null,
  scopeKey = "",
  notes = "",
  actorUser,
}) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  const memberId = ensureObjectId(membershipId, "membership ID");

  if (!ASSIGNABLE_ORG_ROLES.includes(role)) {
    throw new ApiError(400, "Invalid assignment role");
  }
  assertRoleScopeCompatible(role, scopeType);

  const { membership: actorMembership } = await validateOrganizationAccess(actorUser?._id, orgId);
  assertCanManageAssignments({ actor: actorUser, membership: actorMembership, assignRole: role });

  const targetMembership = await OrganizationMembership.findById(memberId).lean();
  if (!targetMembership) {
    throw new ApiError(404, "Target membership was not found");
  }
  if (toId(targetMembership.organization) !== orgId) {
    throw new ApiError(403, "Target membership does not belong to this organization");
  }
  if (targetMembership.status !== MEMBERSHIP_STATUSES.ACTIVE) {
    throw new ApiError(400, "Scoped assignments can only be created for active memberships");
  }

  // Prevent unauthorized self-assignment.
  if (toId(targetMembership.user) === toId(actorUser._id)) {
    throw new ApiError(403, "You cannot create a scoped assignment for yourself");
  }

  // Ensure organization exists (defensive; validateOrganizationAccess already checked).
  const orgExists = await Organization.exists({ _id: orgId });
  if (!orgExists) {
    throw new ApiError(404, "Organization was not found");
  }

  const scope = await validateScope({ organizationId: orgId, scopeType, scopeRef, scopeKey });

  // Prevent duplicate active assignment.
  const existing = await ScopedAssignment.findOne({
    organization: orgId,
    membership: memberId,
    role,
    scopeType: scope.scopeType,
    scopeRef: scope.scopeRef,
    scopeKey: scope.scopeKey,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  }).lean();
  if (existing) {
    throw new ApiError(409, "An active scoped assignment already exists for this target and scope");
  }

  const assignment = await ScopedAssignment.create({
    organization: orgId,
    membership: memberId,
    user: targetMembership.user,
    role,
    scopeType: scope.scopeType,
    scopeRef: scope.scopeRef,
    scopeKey: scope.scopeKey,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
    assignedBy: actorUser._id,
    notes: typeof notes === "string" ? notes.trim().slice(0, 500) : "",
  });

  return {
    assignment: assignment.toObject(),
    scope,
  };
};

export const revokeScopedAssignment = async ({ organizationId, assignmentId, actorUser }) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  const asgId = ensureObjectId(assignmentId, "assignment ID");

  const { membership: actorMembership } = await validateOrganizationAccess(actorUser?._id, orgId);
  assertCanManageAssignments({ actor: actorUser, membership: actorMembership, assignRole: USER_ROLES.JOURNALIST });

  const assignment = await ScopedAssignment.findById(asgId);
  if (!assignment) {
    throw new ApiError(404, "Scoped assignment was not found");
  }
  if (toId(assignment.organization) !== orgId) {
    throw new ApiError(403, "Scoped assignment does not belong to this organization");
  }
  if (assignment.status !== SCOPED_ASSIGNMENT_STATUSES.ACTIVE) {
    return { assignment: assignment.toObject(), alreadyInactive: true };
  }

  // If revoking an Admin-role assignment, require assign-admin permission.
  if (assignment.role === USER_ROLES.ADMIN && !roleHasPermission(actorMembership.role, PERMISSIONS.ORG_ASSIGN_ADMIN)) {
    throw new ApiError(403, "You do not have permission to revoke an Admin role assignment");
  }

  assignment.status = SCOPED_ASSIGNMENT_STATUSES.INACTIVE;
  assignment.revokedAt = new Date();
  assignment.revokedBy = actorUser._id;
  await assignment.save();

  return { assignment: assignment.toObject(), alreadyInactive: false };
};

export const listScopedAssignments = async ({
  organizationId,
  actorUser,
  membershipId = null,
  userId = null,
  scopeType = null,
  status = SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
}) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  const { membership } = await validateOrganizationAccess(actorUser?._id, orgId);
  if (!roleHasPermission(membership.role, PERMISSIONS.ORG_MEMBERS_VIEW)) {
    throw new ApiError(403, "You do not have permission to view scoped assignments");
  }

  const query = { organization: orgId };
  if (membershipId) query.membership = ensureObjectId(membershipId, "membership ID");
  if (userId) query.user = ensureObjectId(userId, "user ID");
  if (scopeType) {
    if (!isValidScopeType(scopeType)) throw new ApiError(400, "Invalid scope type");
    query.scopeType = scopeType;
  }
  if (status) {
    if (!Object.values(SCOPED_ASSIGNMENT_STATUSES).includes(status)) {
      throw new ApiError(400, "Invalid assignment status");
    }
    query.status = status;
  }

  return ScopedAssignment.find(query).sort({ createdAt: -1 }).lean();
};

export const getScopedAssignment = async ({ organizationId, assignmentId, actorUser }) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  const asgId = ensureObjectId(assignmentId, "assignment ID");
  const { membership } = await validateOrganizationAccess(actorUser?._id, orgId);
  if (!roleHasPermission(membership.role, PERMISSIONS.ORG_MEMBERS_VIEW)) {
    throw new ApiError(403, "You do not have permission to view scoped assignments");
  }

  const assignment = await ScopedAssignment.findOne({
    _id: asgId,
    organization: orgId,
  }).lean();
  if (!assignment) {
    throw new ApiError(404, "Scoped assignment was not found");
  }
  return assignment;
};

export const updateScopedAssignment = async ({
  organizationId,
  assignmentId,
  role,
  scopeType,
  scopeRef = null,
  scopeKey = "",
  notes,
  actorUser,
}) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  const asgId = ensureObjectId(assignmentId, "assignment ID");

  if (role !== undefined && !ASSIGNABLE_ORG_ROLES.includes(role)) {
    throw new ApiError(400, "Invalid assignment role");
  }
  if (scopeType !== undefined && !isValidScopeType(scopeType)) {
    throw new ApiError(400, "Invalid scope type");
  }

  const { membership: actorMembership } = await validateOrganizationAccess(actorUser?._id, orgId);
  assertCanManageAssignments({
    actor: actorUser,
    membership: actorMembership,
    assignRole: role || USER_ROLES.JOURNALIST,
  });

  const assignment = await ScopedAssignment.findOne({ _id: asgId, organization: orgId });
  if (!assignment) {
    throw new ApiError(404, "Scoped assignment was not found");
  }
  if (assignment.status !== SCOPED_ASSIGNMENT_STATUSES.ACTIVE) {
    throw new ApiError(400, "Inactive assignments cannot be modified");
  }
  if (String(assignment.user) === toId(actorUser._id)) {
    throw new ApiError(403, "You cannot modify a scoped assignment for yourself");
  }

  const nextRole = role === undefined ? assignment.role : role;
  const nextScopeType = scopeType === undefined ? assignment.scopeType : scopeType;
  const nextScopeRef = scopeRef === undefined ? assignment.scopeRef : scopeRef;
  const nextScopeKey = scopeKey === undefined ? assignment.scopeKey : scopeKey;

  assertRoleScopeCompatible(nextRole, nextScopeType);
  if (nextRole === USER_ROLES.ADMIN && !roleHasPermission(actorMembership.role, PERMISSIONS.ORG_ASSIGN_ADMIN)) {
    throw new ApiError(403, "You do not have permission to assign the Admin role");
  }

  const scope = await validateScope({
    organizationId: orgId,
    scopeType: nextScopeType,
    scopeRef: nextScopeRef,
    scopeKey: nextScopeKey,
  });

  const duplicate = await ScopedAssignment.findOne({
    organization: orgId,
    membership: assignment.membership,
    role: nextRole,
    scopeType: scope.scopeType,
    scopeRef: scope.scopeRef,
    scopeKey: scope.scopeKey,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
    _id: { $ne: assignment._id },
  }).lean();
  if (duplicate) {
    throw new ApiError(409, "An active scoped assignment already exists for this target and scope");
  }

  assignment.role = nextRole;
  assignment.scopeType = scope.scopeType;
  assignment.scopeRef = scope.scopeRef;
  assignment.scopeKey = scope.scopeKey;
  if (notes !== undefined) {
    assignment.notes = typeof notes === "string" ? notes.trim().slice(0, 500) : "";
  }
  await assignment.save();

  return { assignment: assignment.toObject(), scope };
};

export const listOwnScopedAssignments = async ({ organizationId, actorUser }) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  if (!actorUser?._id) throw new ApiError(401, "Authentication is required");
  await validateOrganizationAccess(actorUser._id, orgId);

  const assignments = await ScopedAssignment.find({
    organization: orgId,
    user: actorUser._id,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  })
    .sort({ createdAt: -1 })
    .lean();

  return Promise.all(
    assignments.map(async (assignment) => {
      let resource = { key: assignment.scopeKey || "" };
      if (assignment.scopeRef) {
        try {
          const resolved = await validateScope({
            organizationId: orgId,
            scopeType: assignment.scopeType,
            scopeRef: assignment.scopeRef,
            scopeKey: assignment.scopeKey,
          });
          resource = resolved.resource;
        } catch {
          // Keep the stored assignment readable even if its target was removed.
          resource = { id: toId(assignment.scopeRef) };
        }
      }
      return { ...assignment, resource };
    })
  );
};

export const getEffectiveAssignments = async ({
  organizationId,
  userId,
  scopeType = null,
  scopeRef = null,
  scopeKey = null,
}) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  const uid = ensureObjectId(userId, "user ID");
  const query = {
    organization: orgId,
    user: uid,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  };
  if (scopeType) {
    if (!isValidScopeType(scopeType)) throw new ApiError(400, "Invalid scope type");
    query.scopeType = scopeType;
  }
  if (scopeRef) query.scopeRef = ensureObjectId(scopeRef, "scope reference");
  if (scopeKey) query.scopeKey = normalizeScopeKey(scopeKey);

  return ScopedAssignment.find(query).sort({ createdAt: -1 }).lean();
};

export const hasEffectiveScopeAssignment = async ({
  organizationId,
  userId,
  scopeType,
  scopeRef = null,
  scopeKey = null,
  roles = null,
}) => {
  const scope = await validateScope({ organizationId, scopeType, scopeRef, scopeKey });
  const assignments = await getEffectiveAssignments({
    organizationId,
    userId,
    scopeType: scope.scopeType,
    scopeRef: scope.scopeRef,
    scopeKey: scope.scopeKey || null,
  });

  const filtered = Array.isArray(roles) && roles.length > 0
    ? assignments.filter((a) => roles.includes(a.role))
    : assignments;

  return { allowed: filtered.length > 0, assignments: filtered, scope };
};

/**
 * Resource-to-scope authorization helper.
 * Fails closed. `resource` is a pre-fetched domain object.
 */
export const assertResourceScopeAccess = async ({
  organizationId,
  actorUser,
  scopeType,
  resource,
  roles = null,
}) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  if (!actorUser?._id) throw new ApiError(401, "Authentication is required");

  // Admin bypasses scoped assignment checks (legacy/full-org admin behavior preserved).
  const { membership } = await validateOrganizationAccess(actorUser?._id, orgId);
  if (membership.role === USER_ROLES.ADMIN) {
    return { allowed: true, bypass: "admin", membership };
  }

  if (!isValidScopeType(scopeType)) throw new ApiError(400, "Invalid scope type");

  let scopeRef = null;
  let scopeKey = null;
  if (scopeType === SCOPE_TYPES.STATE) {
    scopeKey = normalizeScopeKey(
      resource?.stateCode ||
        resource?.state ||
        resource?.distribution?.stateCode ||
        resource?.distribution?.state ||
        ""
    );
    if (!scopeKey) throw new ApiError(403, "State scope could not be resolved for this resource");
  } else if (scopeType === SCOPE_TYPES.PUBLICATION) {
    scopeRef = toId(resource?._id || resource);
    if (!scopeRef) throw new ApiError(403, "Publication scope could not be resolved for this resource");
  } else if (scopeType === SCOPE_TYPES.EDITION) {
    scopeRef = toId(resource?._id || resource);
    if (!scopeRef) throw new ApiError(403, "Edition scope could not be resolved for this resource");
  } else if (scopeType === SCOPE_TYPES.COLLECTION_CENTER) {
    scopeRef = toId(resource?._id || resource);
    if (!scopeRef) throw new ApiError(403, "Collection center scope could not be resolved for this resource");
  }

  const result = await hasEffectiveScopeAssignment({
    organizationId: orgId,
    userId: actorUser._id,
    scopeType,
    scopeRef,
    scopeKey,
    roles,
  });

  if (!result.allowed) {
    throw new ApiError(403, "You do not have scoped access to this resource");
  }

  return { allowed: true, bypass: null, membership, ...result };
};

export const getScopeResource = async ({ organizationId, scopeType, scopeRef, scopeKey }) => {
  return validateScope({ organizationId, scopeType, scopeRef, scopeKey });
};

/**
 * Builds the effective scope filter for implemented scoped workspace roles.
 * Legacy roles return a bypass so their existing behavior is unchanged.
 */
export const getScopedPanelAccessFilter = async ({
  organizationId,
  actorUser,
  actorRole,
}) => {
  const orgId = ensureObjectId(organizationId, "organization ID");
  if (!actorUser?._id) throw new ApiError(401, "Authentication is required");

  const { membership } = await validateOrganizationAccess(actorUser._id, orgId);
  const base = {
    organization: orgId,
    newspaperIds: [],
    editionIds: [],
    stateKeys: [],
  };

  if (membership.role === USER_ROLES.ADMIN) {
    return { ...base, bypass: "admin", membership };
  }
  if (!isScopedPanelRole(actorRole)) {
    return { ...base, bypass: "legacy", membership };
  }
  if (membership.role !== actorRole) {
    throw new ApiError(403, "Organization role does not match the requested scoped panel");
  }

  const assignments = await ScopedAssignment.find({
    organization: orgId,
    user: actorUser._id,
    role: actorRole,
    status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
  }).lean();

  const publicationIds = uniqueStrings(
    assignments
      .filter((a) => a.scopeType === SCOPE_TYPES.PUBLICATION)
      .map((a) => toId(a.scopeRef))
  );
  const editionIds = uniqueStrings(
    assignments
      .filter((a) => a.scopeType === SCOPE_TYPES.EDITION)
      .map((a) => toId(a.scopeRef))
  );
  const stateKeys = uniqueStrings(
    assignments
      .filter((a) => a.scopeType === SCOPE_TYPES.STATE)
      .map((a) => normalizeScopeKey(a.scopeKey))
  );

  let newspaperIds = publicationIds;
  if (stateKeys.length > 0) {
    const stateClauses = stateKeys.flatMap((key) => [
      { "distribution.stateCode": key },
      { "distribution.state": new RegExp(`^${escapeRegex(key)}$`, "i") },
    ]);
    const stateNewspapers = await Newspaper.find({
      organization: orgId,
      $or: stateClauses,
    })
      .select("_id")
      .lean();
    newspaperIds = uniqueStrings([
      ...publicationIds,
      ...stateNewspapers.map((n) => toId(n._id)),
    ]);
  }

  return {
    ...base,
    bypass: null,
    membership,
    newspaperIds,
    editionIds,
    stateKeys,
  };
};

export const assertScopedPanelNewspaperAccess = async ({
  organizationId,
  actorUser,
  actorRole,
  newspaper,
}) => {
  const filter = await getScopedPanelAccessFilter({
    organizationId,
    actorUser,
    actorRole,
  });
  if (filter.bypass) {
    return { allowed: true, bypass: filter.bypass };
  }
  const newspaperId = toId(newspaper?._id || newspaper);
  if (!newspaperId) {
    throw new ApiError(403, "Publication scope could not be resolved for this resource");
  }

  if (
    actorRole === ORG_ROLE_KEYS.STATE_MANAGER ||
    actorRole === ORG_ROLE_KEYS.DESIGNER ||
    actorRole === ORG_ROLE_KEYS.PREPRESS_OPERATOR
  ) {
    if (!filter.newspaperIds.includes(newspaperId)) {
      throw new ApiError(403, "You do not have scoped access to this publication");
    }
    return { allowed: true, bypass: null, filter };
  }

  if (actorRole === ORG_ROLE_KEYS.EDITION_MANAGER) {
    // Edition managers are scoped by edition; publication access is not granted by default.
    throw new ApiError(403, "You do not have scoped access to newspaper resources");
  }

  throw new ApiError(403, "You do not have scoped access to newspaper resources");
};

export const assertScopedPanelEditionAccess = async ({
  organizationId,
  actorUser,
  actorRole,
  edition,
}) => {
  const filter = await getScopedPanelAccessFilter({
    organizationId,
    actorUser,
    actorRole,
  });
  if (filter.bypass) {
    return { allowed: true, bypass: filter.bypass };
  }

  const editionId = toId(edition?._id || edition);
  if (!editionId) {
    throw new ApiError(403, "Edition scope could not be resolved for this resource");
  }

  if (actorRole === ORG_ROLE_KEYS.EDITION_MANAGER) {
    if (!filter.editionIds.includes(editionId)) {
      throw new ApiError(403, "You do not have scoped access to this edition");
    }
    return { allowed: true, bypass: null, filter };
  }

  if (
    actorRole === ORG_ROLE_KEYS.STATE_MANAGER ||
    actorRole === ORG_ROLE_KEYS.DESIGNER ||
    actorRole === ORG_ROLE_KEYS.PREPRESS_OPERATOR
  ) {
    const newspaperId = toId(edition?.newspaper?._id || edition?.newspaper);
    const editionIdAllowed = filter.editionIds.includes(editionId);
    const newspaperAllowed = newspaperId && filter.newspaperIds.includes(newspaperId);
    if (!editionIdAllowed && !newspaperAllowed) {
      throw new ApiError(403, "You do not have scoped access to this edition");
    }
    return { allowed: true, bypass: null, filter };
  }

  throw new ApiError(403, "You do not have scoped access to edition resources");
};

export const assertScopedPanelStateKeyAccess = async ({
  organizationId,
  actorUser,
  actorRole,
  stateKey,
}) => {
  const filter = await getScopedPanelAccessFilter({
    organizationId,
    actorUser,
    actorRole,
  });
  if (filter.bypass) {
    return { allowed: true, bypass: filter.bypass };
  }
  const normalized = normalizeScopeKey(stateKey);
  if (
    actorRole === ORG_ROLE_KEYS.STATE_MANAGER &&
    normalized &&
    filter.stateKeys.includes(normalized)
  ) {
    return { allowed: true, bypass: null, filter };
  }
  throw new ApiError(403, "You do not have scoped access to this state");
};
