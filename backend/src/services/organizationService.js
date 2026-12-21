import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import Organization, { ORGANIZATION_STATUSES } from "../models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import OrganizationInvitation, {
  INVITATION_STATUSES,
} from "../models/OrganizationInvitation.js";
import User from "../models/User.js";
import { ASSIGNABLE_ORG_ROLES, USER_ROLES } from "../config/roles.js";
import Article from "../models/Article.js";
import EditorialActivity from "../models/EditorialActivity.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import { stripMediaFileSignature } from "../utils/mediaAccessUrl.js";
import { resolveSignedProfileImagesForEntries } from "./mediaService.js";
import { runWithOptionalTransaction } from "../utils/transactionHelper.js";

const slugify = (text) =>
  String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const ensureUniqueSlug = async (baseSlug) => {
  const cleanBase = baseSlug || "newsroom";
  let candidate = cleanBase;
  let counter = 1;

  while (await Organization.exists({ slug: candidate })) {
    counter += 1;
    candidate = `${cleanBase}-${counter}`;
  }

  return candidate;
};

export const createOrganizationForUser = async ({
  name,
  slug,
  logo = "",
  ownerUser,
}) => {
  const desiredSlug = slug ? slugify(slug) : slugify(name);
  if (!desiredSlug) {
    throw new ApiError(400, "A valid organization name or slug is required.");
  }

  if (slug) {
    const existingSlug = await Organization.findOne({ slug: desiredSlug });
    if (existingSlug) {
      throw new ApiError(409, "An organization with this slug already exists.");
    }
  }

  const finalSlug = slug ? desiredSlug : await ensureUniqueSlug(desiredSlug);

  const organization = await Organization.create({
    name: name.trim(),
    slug: finalSlug,
    logo: stripMediaFileSignature(logo || ""),
    owner: ownerUser._id,
    status: ORGANIZATION_STATUSES.ACTIVE,
  });

  const membership = await OrganizationMembership.create({
    user: ownerUser._id,
    organization: organization._id,
    role: USER_ROLES.ADMIN,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    invitedBy: ownerUser._id,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: ownerUser._id,
    action: "organization_created",
    summary: `Created newsroom organization "${organization.name}"`,
  });

  return {
    organization: organization.toSafeObject(),
    membership: {
      id: membership._id.toString(),
      role: membership.role,
      status: membership.status,
      isOwner: true,
    },
  };
};

export const listOrganizationsForUser = async (userId) => {
  const memberships = await OrganizationMembership.find({
    user: userId,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  })
    .populate("organization")
    .sort({ createdAt: 1 });

  return memberships
    .filter(
      (m) =>
        m.organization &&
        m.organization.status !== ORGANIZATION_STATUSES.ARCHIVED
    )
    .map((m) => ({
      ...m.organization.toSafeObject(),
      isOwner: m.organization.owner?.equals?.(userId) ||
        m.organization.owner?.toString() === userId.toString(),
      membershipRole: m.role,
      membershipStatus: m.status,
      membershipId: m._id.toString(),
    }));
};

export const validateOrganizationAccess = async (userId, organizationId) => {
  if (!mongoose.Types.ObjectId.isValid(organizationId)) {
    throw new ApiError(400, "Invalid organization ID format.");
  }

  const organization = await Organization.findById(organizationId);
  if (
    !organization ||
    organization.status === ORGANIZATION_STATUSES.ARCHIVED
  ) {
    throw new ApiError(404, "Organization not found.");
  }

  if (organization.status === ORGANIZATION_STATUSES.SUSPENDED) {
    throw new ApiError(403, "This organization is currently suspended.");
  }

  const membership = await OrganizationMembership.findOne({
    user: userId,
    organization: organization._id,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  });

  if (!membership) {
    throw new ApiError(
      403,
      "Access denied. You do not have an active membership in this organization."
    );
  }

  return { organization, membership };
};

export const resolveDefaultOrganizationForUser = async (userId) => {
  const memberships = await OrganizationMembership.find({
    user: userId,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  })
    .populate("organization")
    .sort({ createdAt: 1 });

  const active = memberships.find(
    (m) =>
      m.organization &&
      m.organization.status === ORGANIZATION_STATUSES.ACTIVE
  );

  if (!active) {
    return null;
  }

  return {
    organization: active.organization,
    membership: active,
  };
};

export const updateOrganizationDetails = async (organization, updates, actorId) => {
  if (updates.name !== undefined) {
    organization.name = updates.name.trim();
  }
  if (updates.logo !== undefined) {
    organization.logo = stripMediaFileSignature(
      updates.logo === null ? "" : String(updates.logo)
    );
  }
  if (
    updates.editorialPolicy &&
    typeof updates.editorialPolicy === "object" &&
    updates.editorialPolicy.requireVerificationSignOffForApproval !== undefined
  ) {
    organization.editorialPolicy = {
      ...(organization.editorialPolicy?.toObject?.() ||
        organization.editorialPolicy ||
        {}),
      requireVerificationSignOffForApproval: Boolean(
        updates.editorialPolicy.requireVerificationSignOffForApproval
      ),
    };
  }

  await organization.save();

  await EditorialActivity.create({
    organization: organization._id,
    actor: actorId,
    action: "organization_updated",
    summary: `Updated organization settings for "${organization.name}"`,
  });

  return organization.toSafeObject();
};

export const updateOrganizationStatus = async ({
  organization,
  status,
  actorId,
}) => {
  if (organization.owner?.toString() !== actorId.toString()) {
    throw new ApiError(403, "Only the organization owner can change its status.");
  }

  if (![ORGANIZATION_STATUSES.ACTIVE, ORGANIZATION_STATUSES.SUSPENDED].includes(status)) {
    throw new ApiError(400, "Organization status must be active or suspended.");
  }

  if (organization.status === ORGANIZATION_STATUSES.ARCHIVED) {
    throw new ApiError(400, "Archived organizations cannot be reactivated here.");
  }

  const previousStatus = organization.status;
  return runWithOptionalTransaction(async (session) => {
    const updatedOrganization = await Organization.findOneAndUpdate(
      {
        _id: organization._id,
        owner: actorId,
        status: previousStatus,
      },
      { $set: { status } },
      { new: true, runValidators: true, session }
    );

    if (!updatedOrganization) {
      throw new ApiError(409, "Organization status changed. Reload and try again.");
    }

    if (previousStatus !== status) {
      await EditorialActivity.create(
        [
          {
            organization: organization._id,
            actor: actorId,
            action: status === ORGANIZATION_STATUSES.SUSPENDED
              ? "organization_suspended"
              : "organization_reactivated",
            fromStatus: previousStatus,
            toStatus: status,
            summary: `${status === ORGANIZATION_STATUSES.SUSPENDED ? "Suspended" : "Reactivated"} organization "${organization.name}"`,
          },
        ],
        session ? { session } : undefined
      );
    }

    return updatedOrganization.toSafeObject();
  });
};

export const transferOrganizationOwnership = async ({
  organization,
  actorId,
  targetMembershipId,
  currentPassword,
  confirmation,
}) => {
  if (organization.owner?.toString() !== actorId.toString()) {
    throw new ApiError(403, "Only the current organization owner can transfer ownership.");
  }

  if (confirmation !== "TRANSFER OWNERSHIP") {
    throw new ApiError(400, "Enter TRANSFER OWNERSHIP to confirm this action.");
  }

  const owner = await User.findById(actorId).select("+passwordHash");
  if (!owner || !(await owner.comparePassword(currentPassword))) {
    throw new ApiError(401, "Current password is incorrect.");
  }

  return runWithOptionalTransaction(async (session) => {
    let targetQuery = OrganizationMembership.findOne({
      _id: targetMembershipId,
      organization: organization._id,
      role: USER_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }).populate("user", "fullName email isActive");
    if (session) targetQuery = targetQuery.session(session);
    const targetMembership = await targetQuery;

    if (!targetMembership?.user || !targetMembership.user.isActive) {
      throw new ApiError(400, "Select an active Admin in this organization.");
    }

    if (targetMembership.user._id.equals(actorId)) {
      throw new ApiError(400, "The current owner is already the organization owner.");
    }

    const updatedOrganization = await Organization.findOneAndUpdate(
      { _id: organization._id, owner: actorId },
      { $set: { owner: targetMembership.user._id } },
      { new: true, runValidators: true, session }
    );

    if (!updatedOrganization) {
      throw new ApiError(409, "Organization ownership changed. Reload and try again.");
    }

    await EditorialActivity.create(
      [
        {
          organization: organization._id,
          actor: actorId,
          targetUser: targetMembership.user._id,
          action: "organization_ownership_transferred",
          summary: `Transferred organization ownership to ${targetMembership.user.fullName} (${targetMembership.user.email})`,
          metadata: {
            previousOwnerId: actorId.toString(),
            newOwnerId: targetMembership.user._id.toString(),
          },
        },
      ],
      session ? { session } : undefined
    );

    return {
      organization: updatedOrganization.toSafeObject(),
      previousOwnerId: actorId.toString(),
      newOwner: {
        id: targetMembership.user._id.toString(),
        fullName: targetMembership.user.fullName,
        email: targetMembership.user.email,
      },
    };
  });
};

const enrichAndFilterMemberships = async ({
  organizationIds,
  search = "",
  role = "",
  status = "",
  sortBy = "joinedAt",
  sortOrder = "asc",
  page = 1,
  limit = 10,
}) => {
  const memberships = await OrganizationMembership.find({
    organization: { $in: organizationIds },
  })
    .populate(
      "user",
      "fullName email profileImage jobTitle isEmailVerified isActive lastLoginAt"
    )
    .populate("organization", "name slug status owner")
    .sort({ createdAt: 1 });

  const validMemberships = memberships.filter(
    (m) =>
      m.user &&
      m.organization &&
      m.organization.status !== ORGANIZATION_STATUSES.ARCHIVED
  );

  const orgIdObjs = organizationIds.map((id) => new mongoose.Types.ObjectId(id));

  const [activityAgg, articleAgg, pendingInvitations] = await Promise.all([
    EditorialActivity.aggregate([
      { $match: { organization: { $in: orgIdObjs } } },
      {
        $group: {
          _id: { org: "$organization", actor: "$actor" },
          lastActivityAt: { $max: "$createdAt" },
        },
      },
    ]),
    Article.aggregate([
      { $match: { organization: { $in: orgIdObjs } } },
      {
        $group: {
          _id: { org: "$organization", author: "$author" },
          count: { $sum: 1 },
        },
      },
    ]),
    OrganizationInvitation.countDocuments({
      organization: { $in: orgIdObjs },
      status: INVITATION_STATUSES.PENDING,
      expiresAt: { $gt: new Date() },
    }),
  ]);

  const activityMap = new Map();
  for (const row of activityAgg) {
    activityMap.set(
      `${row._id.org.toString()}:${row._id.actor.toString()}`,
      row.lastActivityAt
    );
  }

  const articleCountMap = new Map();
  for (const row of articleAgg) {
    articleCountMap.set(
      `${row._id.org.toString()}:${row._id.author.toString()}`,
      row.count
    );
  }

  const signedProfileImages = await resolveSignedProfileImagesForEntries(
    validMemberships.map((m) => ({
      userId: m.user._id.toString(),
      profileImage: m.user.profileImage || "",
    }))
  );

  const allEnriched = validMemberships.map((m, idx) => {
    const key = `${m.organization._id.toString()}:${m.user._id.toString()}`;
    const orgActivity = activityMap.get(key) || null;
    const lastLogin = m.user.lastLoginAt || null;
    let lastActivityAt = orgActivity;
    if (lastLogin && (!lastActivityAt || lastLogin > lastActivityAt)) {
      lastActivityAt = lastLogin;
    }

    return {
      id: m._id.toString(),
      role: m.role,
      status: m.status,
      isOrganizationOwner: m.organization.owner?.equals?.(m.user._id) ||
        m.organization.owner?.toString() === m.user._id.toString(),
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      lastActivityAt,
      articleCount: articleCountMap.get(key) || 0,
      organization: {
        id: m.organization._id.toString(),
        name: m.organization.name,
        slug: m.organization.slug,
        isOwner: m.organization.owner?.equals?.(m.user._id) ||
          m.organization.owner?.toString() === m.user._id.toString(),
      },
      user: {
        id: m.user._id.toString(),
        fullName: m.user.fullName,
        email: m.user.email,
        profileImage: signedProfileImages[idx] ?? "",
        jobTitle: m.user.jobTitle || "",
        isEmailVerified: m.user.isEmailVerified,
        isActive: m.user.isActive,
      },
    };
  });

  const stats = {
    totalUsers: allEnriched.length,
    activeUsers: allEnriched.filter((m) => m.status === MEMBERSHIP_STATUSES.ACTIVE)
      .length,
    suspendedUsers: allEnriched.filter(
      (m) => m.status === MEMBERSHIP_STATUSES.SUSPENDED
    ).length,
    pendingInvitations,
  };

  let filtered = allEnriched;
  if (search && search.trim()) {
    const needle = search.trim().toLowerCase();
    filtered = filtered.filter(
      (m) =>
        m.user.fullName.toLowerCase().includes(needle) ||
        m.user.email.toLowerCase().includes(needle)
    );
  }

  if (role && ASSIGNABLE_ORG_ROLES.includes(role)) {
    filtered = filtered.filter((m) => m.role === role);
  }

  if (status && Object.values(MEMBERSHIP_STATUSES).includes(status)) {
    filtered = filtered.filter((m) => m.status === status);
  }

  const direction = sortOrder === "desc" ? -1 : 1;
  filtered.sort((a, b) => {
    switch (sortBy) {
      case "name":
        return a.user.fullName.localeCompare(b.user.fullName) * direction;
      case "email":
        return a.user.email.localeCompare(b.user.email) * direction;
      case "role":
        return a.role.localeCompare(b.role) * direction;
      case "status":
        return a.status.localeCompare(b.status) * direction;
      case "lastActivity": {
        const tA = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
        const tB = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
        return (tA - tB) * direction;
      }
      case "joinedAt":
      default: {
        const tA = new Date(a.createdAt).getTime();
        const tB = new Date(b.createdAt).getTime();
        return (tA - tB) * direction;
      }
    }
  });

  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 10, 1), 100);
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const total = filtered.length;
  const totalPages = Math.max(Math.ceil(total / safeLimit), 1);
  const currentPage = Math.min(safePage, totalPages);
  const start = (currentPage - 1) * safeLimit;
  const pagedMembers = filtered.slice(start, start + safeLimit);

  return {
    members: pagedMembers,
    stats,
    pagination: {
      total,
      page: currentPage,
      limit: safeLimit,
      totalPages,
    },
  };
};

export const listMembersOfOrganization = async (
  organizationId,
  queryOptions = {}
) => {
  return enrichAndFilterMemberships({
    organizationIds: [organizationId.toString()],
    ...queryOptions,
  });
};

export const listMembersAcrossAdminOrganizations = async (
  userId,
  queryOptions = {}
) => {
  const adminMemberships = await OrganizationMembership.find({
    user: userId,
    role: USER_ROLES.ADMIN,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  }).populate("organization", "status");

  const adminOrgIds = adminMemberships
    .filter(
      (m) =>
        m.organization &&
        m.organization.status === ORGANIZATION_STATUSES.ACTIVE
    )
    .map((m) => m.organization._id.toString());

  if (adminOrgIds.length === 0) {
    throw new ApiError(
      403,
      "You must hold an active Admin membership in at least one organization."
    );
  }

  let targetOrgIds = adminOrgIds;
  if (
    queryOptions.organizationId &&
    queryOptions.organizationId !== "all"
  ) {
    if (!adminOrgIds.includes(queryOptions.organizationId)) {
      throw new ApiError(
        403,
        "Access denied. You do not hold Admin permissions for the requested organization."
      );
    }
    targetOrgIds = [queryOptions.organizationId];
  }

  return enrichAndFilterMemberships({
    organizationIds: targetOrgIds,
    ...queryOptions,
  });
};

export const getOrganizationMemberDetails = async ({
  organization,
  membershipId,
}) => {
  const membership = await OrganizationMembership.findOne({
    _id: membershipId,
    organization: organization._id,
  }).populate(
    "user",
    "fullName email profileImage jobTitle bio isEmailVerified lastLoginAt createdAt"
  );

  if (!membership || !membership.user) {
    throw new ApiError(404, "Organization membership not found.");
  }

  const [articles, activities] = await Promise.all([
    Article.find({
      organization: organization._id,
      author: membership.user._id,
    })
      .sort({ updatedAt: -1 })
      .limit(10),
    EditorialActivity.find({
      organization: organization._id,
      actor: membership.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(15),
  ]);

  const [signedProfileImage] = await resolveSignedProfileImagesForEntries([
    {
      userId: membership.user._id.toString(),
      profileImage: membership.user.profileImage || "",
    },
  ]);

  return {
    member: {
      id: membership._id.toString(),
      role: membership.role,
      status: membership.status,
      isOrganizationOwner: organization.owner?.toString() === membership.user._id.toString(),
      createdAt: membership.createdAt,
      updatedAt: membership.updatedAt,
      organization: organization.toSafeObject(),
      user: {
        id: membership.user._id.toString(),
        fullName: membership.user.fullName,
        email: membership.user.email,
        profileImage: signedProfileImage ?? "",
        jobTitle: membership.user.jobTitle || "",
        bio: membership.user.bio || "",
        isEmailVerified: membership.user.isEmailVerified,
        lastLoginAt: membership.user.lastLoginAt,
        createdAt: membership.user.createdAt,
      },
    },
    articles: articles.map((a) => ({
      id: a._id.toString(),
      title: a.title,
      section: a.section,
      status: a.status,
      updatedAt: a.updatedAt,
    })),
    activities: activities.map((act) => ({
      id: act._id.toString(),
      action: act.action,
      summary: act.summary,
      createdAt: act.createdAt,
    })),
  };
};

export const addMemberToOrganization = async ({
  organization,
  email,
  role = USER_ROLES.JOURNALIST,
  status = MEMBERSHIP_STATUSES.ACTIVE,
  actorId,
  actorRole = USER_ROLES.ADMIN,
}) => {
  if (
    role === USER_ROLES.ADMIN &&
    !roleHasPermission(actorRole, PERMISSIONS.ORG_ASSIGN_ADMIN)
  ) {
    throw new ApiError(
      403,
      "Permission denied. Only organization Admins can assign the Admin role."
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const targetUser = await User.findOne({ email: normalizedEmail });

  if (!targetUser) {
    throw new ApiError(
      404,
      "No registered PRESSORA user found with that email address. Send an email invitation instead."
    );
  }

  const existing = await OrganizationMembership.findOne({
    user: targetUser._id,
    organization: organization._id,
  });

  if (existing) {
    throw new ApiError(
      409,
      "This user already has a membership in the organization."
    );
  }

  const membership = await OrganizationMembership.create({
    user: targetUser._id,
    organization: organization._id,
    role,
    status,
    invitedBy: actorId,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: actorId,
    action: "member_added",
    summary: `Added ${targetUser.fullName} as ${membership.role} (${membership.status})`,
  });

  const [signedProfileImage] = await resolveSignedProfileImagesForEntries([
    {
      userId: targetUser._id.toString(),
      profileImage: targetUser.profileImage || "",
    },
  ]);

  return {
    id: membership._id.toString(),
    role: membership.role,
    status: membership.status,
    createdAt: membership.createdAt,
    organization: {
      id: organization._id.toString(),
      name: organization.name,
      slug: organization.slug,
    },
    user: {
      id: targetUser._id.toString(),
      fullName: targetUser.fullName,
      email: targetUser.email,
      profileImage: signedProfileImage ?? "",
      isEmailVerified: targetUser.isEmailVerified,
    },
  };
};

const ensureAnotherActiveAdminExists = async (organizationId, excludeMembershipId) => {
  const otherActiveAdmins = await OrganizationMembership.countDocuments({
    organization: organizationId,
    role: USER_ROLES.ADMIN,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    _id: { $ne: excludeMembershipId },
  });

  if (otherActiveAdmins === 0) {
    throw new ApiError(
      400,
      "Cannot demote, suspend, or remove the last active Admin of the organization."
    );
  }
};

export const updateOrganizationMemberRole = async ({
  organization,
  membershipId,
  role,
  status,
  actorId,
  actorRole = USER_ROLES.ADMIN,
}) => {
  const membership = await OrganizationMembership.findOne({
    _id: membershipId,
    organization: organization._id,
  }).populate("user", "fullName email profileImage isEmailVerified");

  if (!membership) {
    throw new ApiError(404, "Organization membership not found.");
  }

  if (
    role === USER_ROLES.ADMIN &&
    !roleHasPermission(actorRole, PERMISSIONS.ORG_ASSIGN_ADMIN)
  ) {
    throw new ApiError(
      403,
      "Permission denied. You cannot assign Admin privileges."
    );
  }

  const isCurrentlyActiveAdmin =
    membership.role === USER_ROLES.ADMIN &&
    membership.status === MEMBERSHIP_STATUSES.ACTIVE;

  const willLoseAdmin =
    (role && role !== USER_ROLES.ADMIN) ||
    (status && status !== MEMBERSHIP_STATUSES.ACTIVE);

  if (isCurrentlyActiveAdmin && willLoseAdmin) {
    await ensureAnotherActiveAdminExists(organization._id, membership._id);
  }

  if (
    organization.owner?.toString() === membership.user._id.toString() &&
    willLoseAdmin
  ) {
    throw new ApiError(
      409,
      "Transfer organization ownership before changing the owner's Admin membership."
    );
  }

  const previousRole = membership.role;
  const previousStatus = membership.status;

  if (role) membership.role = role;
  if (status) membership.status = status;
  await membership.save();

  if (role && role !== previousRole) {
    await EditorialActivity.create({
      organization: organization._id,
      actor: actorId,
      action: "member_role_updated",
      summary: `Changed ${membership.user.fullName}'s role from ${previousRole} to ${membership.role}`,
    });
  }

  if (status && status !== previousStatus) {
    const action =
      status === MEMBERSHIP_STATUSES.SUSPENDED
        ? "member_suspended"
        : "member_reactivated";
    const verb =
      status === MEMBERSHIP_STATUSES.SUSPENDED ? "Suspended" : "Reactivated";
    await EditorialActivity.create({
      organization: organization._id,
      actor: actorId,
      action,
      summary: `${verb} ${membership.user.fullName} in ${organization.name}`,
    });
  }

  const [signedProfileImage] = await resolveSignedProfileImagesForEntries([
    {
      userId: membership.user._id.toString(),
      profileImage: membership.user.profileImage || "",
    },
  ]);

  return {
    id: membership._id.toString(),
    role: membership.role,
    status: membership.status,
    createdAt: membership.createdAt,
    organization: {
      id: organization._id.toString(),
      name: organization.name,
      slug: organization.slug,
    },
    user: {
      id: membership.user._id.toString(),
      fullName: membership.user.fullName,
      email: membership.user.email,
      profileImage: signedProfileImage ?? "",
      isEmailVerified: membership.user.isEmailVerified,
    },
  };
};

export const removeMemberFromOrganization = async ({
  organization,
  membershipId,
  actorId,
}) => {
  const membership = await OrganizationMembership.findOne({
    _id: membershipId,
    organization: organization._id,
  }).populate("user", "fullName email");

  if (!membership) {
    throw new ApiError(404, "Organization membership not found.");
  }

  if (membership.user._id.equals(actorId)) {
    throw new ApiError(
      400,
      "You cannot remove your own active membership from this panel."
    );
  }

  if (
    membership.role === USER_ROLES.ADMIN &&
    membership.status === MEMBERSHIP_STATUSES.ACTIVE
  ) {
    await ensureAnotherActiveAdminExists(organization._id, membership._id);
  }

  if (organization.owner?.toString() === membership.user._id.toString()) {
    throw new ApiError(
      409,
      "Transfer organization ownership before removing the current owner."
    );
  }

  await OrganizationMembership.deleteOne({ _id: membership._id });

  await EditorialActivity.create({
    organization: organization._id,
    actor: actorId,
    action: "member_removed",
    summary: `Removed ${membership.user.fullName} (${membership.user.email}) from ${organization.name}`,
  });

  return { removedMembershipId: membership._id.toString() };
};
