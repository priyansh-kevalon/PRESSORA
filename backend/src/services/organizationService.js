import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import Organization, { ORGANIZATION_STATUSES } from "../models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import User, { USER_ROLES } from "../models/User.js";
import EditorialActivity from "../models/EditorialActivity.js";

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
    logo: logo.trim(),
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
    organization.logo = updates.logo.trim();
  }
  if (updates.status !== undefined) {
    organization.status = updates.status;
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

export const listMembersOfOrganization = async (organizationId) => {
  const memberships = await OrganizationMembership.find({
    organization: organizationId,
  })
    .populate("user", "fullName email role isEmailVerified isActive")
    .sort({ createdAt: 1 });

  return memberships
    .filter((m) => m.user)
    .map((m) => ({
      id: m._id.toString(),
      role: m.role,
      status: m.status,
      createdAt: m.createdAt,
      user: {
        id: m.user._id.toString(),
        fullName: m.user.fullName,
        email: m.user.email,
        isEmailVerified: m.user.isEmailVerified,
      },
    }));
};

export const addMemberToOrganization = async ({
  organization,
  email,
  role,
  actorId,
}) => {
  const normalizedEmail = email.trim().toLowerCase();
  const targetUser = await User.findOne({ email: normalizedEmail });

  if (!targetUser) {
    throw new ApiError(
      404,
      "No registered PRESSORA user found with that email address."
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
    role: role || USER_ROLES.JOURNALIST,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    invitedBy: actorId,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: actorId,
    action: "member_added",
    summary: `Added ${targetUser.fullName} as ${membership.role}`,
  });

  return {
    id: membership._id.toString(),
    role: membership.role,
    status: membership.status,
    createdAt: membership.createdAt,
    user: {
      id: targetUser._id.toString(),
      fullName: targetUser.fullName,
      email: targetUser.email,
      isEmailVerified: targetUser.isEmailVerified,
    },
  };
};

export const updateOrganizationMemberRole = async ({
  organization,
  membershipId,
  role,
  status,
  actorId,
}) => {
  const membership = await OrganizationMembership.findOne({
    _id: membershipId,
    organization: organization._id,
  }).populate("user", "fullName email isEmailVerified");

  if (!membership) {
    throw new ApiError(404, "Organization membership not found.");
  }

  if (
    membership.user._id.equals(actorId) &&
    membership.role === USER_ROLES.ADMIN &&
    role &&
    role !== USER_ROLES.ADMIN
  ) {
    throw new ApiError(
      400,
      "You cannot demote your own Admin membership in this organization."
    );
  }

  if (role) membership.role = role;
  if (status) membership.status = status;
  await membership.save();

  await EditorialActivity.create({
    organization: organization._id,
    actor: actorId,
    action: "member_role_updated",
    summary: `Updated ${membership.user.fullName}'s organization role to ${membership.role}`,
  });

  return {
    id: membership._id.toString(),
    role: membership.role,
    status: membership.status,
    createdAt: membership.createdAt,
    user: {
      id: membership.user._id.toString(),
      fullName: membership.user.fullName,
      email: membership.user.email,
      isEmailVerified: membership.user.isEmailVerified,
    },
  };
};
