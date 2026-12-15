import ApiError from "../utils/ApiError.js";
import OrganizationInvitation, {
  INVITATION_STATUSES,
} from "../models/OrganizationInvitation.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import { ORGANIZATION_STATUSES } from "../models/Organization.js";
import User, { USER_ROLES } from "../models/User.js";
import EditorialActivity from "../models/EditorialActivity.js";
import { PERMISSIONS, roleHasPermission } from "../config/permissions.js";
import { generateOpaqueToken, hashToken } from "./tokenService.js";
import {
  EMAIL_DELIVERY_STATUSES,
  sendOrganizationInvitationEmail,
} from "./emailService.js";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const buildInvitationDeliveryInfo = (mailResult, expiresAt) => {
  const status =
    mailResult?.status || EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED;
  const emailDelivered = status === EMAIL_DELIVERY_STATUSES.EMAIL_SENT;
  return {
    emailDelivered,
    emailDeliveryStatus: status,
    deliveryInfo: {
      status,
      canResend: !emailDelivered,
      expiresAt,
      recoveryAction: emailDelivered
        ? null
        : status === EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED
          ? "Invitation saved as Pending. Configure SMTP email settings, then click Resend on this invitation."
          : "Invitation saved as Pending, but email delivery failed. Verify SMTP settings or connectivity and click Resend.",
    },
  };
};

export const createOrganizationInvitation = async ({
  organization,
  inviterUser,
  inviterRole,
  email,
  fullName = "",
  role = USER_ROLES.JOURNALIST,
}) => {
  if (
    role === USER_ROLES.ADMIN &&
    !roleHasPermission(inviterRole, PERMISSIONS.ORG_ASSIGN_ADMIN)
  ) {
    throw new ApiError(
      403,
      "Permission denied. You are not authorized to assign the Admin role."
    );
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    const existingMembership = await OrganizationMembership.findOne({
      user: existingUser._id,
      organization: organization._id,
    });
    if (existingMembership) {
      throw new ApiError(
        409,
        "A user with this email already belongs to the organization."
      );
    }
  }

  const activePending = await OrganizationInvitation.findOne({
    organization: organization._id,
    email: normalizedEmail,
    status: INVITATION_STATUSES.PENDING,
    expiresAt: { $gt: new Date() },
  });

  if (activePending) {
    throw new ApiError(
      409,
      "An active pending invitation already exists for this email address."
    );
  }

  const { rawToken, tokenHash } = generateOpaqueToken();

  const invitation = await OrganizationInvitation.create({
    organization: organization._id,
    email: normalizedEmail,
    fullName: fullName.trim(),
    role,
    tokenHash,
    expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
    status: INVITATION_STATUSES.PENDING,
    invitedBy: inviterUser._id,
  });

  const mailResult = await sendOrganizationInvitationEmail({
    to: invitation.email,
    fullName: invitation.fullName,
    organizationName: organization.name,
    inviterName: inviterUser.fullName,
    role: invitation.role,
    rawToken,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: inviterUser._id,
    action: "user_invited",
    summary: `Invited ${invitation.email} to ${organization.name} as ${invitation.role}`,
  });

  await invitation.populate("invitedBy", "fullName email");

  return {
    invitation: invitation.toSafeObject(),
    ...buildInvitationDeliveryInfo(mailResult, invitation.expiresAt),
  };
};

export const listOrganizationInvitations = async ({
  organizationId,
  status = "",
  search = "",
}) => {
  await OrganizationInvitation.updateMany(
    {
      organization: organizationId,
      status: INVITATION_STATUSES.PENDING,
      expiresAt: { $lte: new Date() },
    },
    { $set: { status: INVITATION_STATUSES.EXPIRED } }
  );

  const query = { organization: organizationId };
  if (status && Object.values(INVITATION_STATUSES).includes(status)) {
    query.status = status;
  }

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    query.$or = [{ email: regex }, { fullName: regex }];
  }

  const invitations = await OrganizationInvitation.find(query)
    .populate("invitedBy", "fullName email")
    .sort({ createdAt: -1 });

  return invitations.map((inv) => inv.toSafeObject());
};

export const resendOrganizationInvitation = async ({
  organization,
  invitationId,
  actorUser,
}) => {
  const invitation = await OrganizationInvitation.findOne({
    _id: invitationId,
    organization: organization._id,
  });

  if (!invitation) {
    throw new ApiError(404, "Invitation not found.");
  }

  if (invitation.status === INVITATION_STATUSES.ACCEPTED) {
    throw new ApiError(400, "This invitation has already been accepted.");
  }

  if (invitation.status === INVITATION_STATUSES.CANCELLED) {
    throw new ApiError(400, "Cancelled invitations cannot be resent.");
  }

  const { rawToken, tokenHash } = generateOpaqueToken();
  invitation.tokenHash = tokenHash;
  invitation.expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  invitation.status = INVITATION_STATUSES.PENDING;
  await invitation.save();

  const mailResult = await sendOrganizationInvitationEmail({
    to: invitation.email,
    fullName: invitation.fullName,
    organizationName: organization.name,
    inviterName: actorUser.fullName,
    role: invitation.role,
    rawToken,
  });

  await EditorialActivity.create({
    organization: organization._id,
    actor: actorUser._id,
    action: "invitation_resent",
    summary: `Resent invitation to ${invitation.email}`,
  });

  await invitation.populate("invitedBy", "fullName email");
  return {
    invitation: invitation.toSafeObject(),
    ...buildInvitationDeliveryInfo(mailResult, invitation.expiresAt),
  };
};

export const cancelOrganizationInvitation = async ({
  organization,
  invitationId,
  actorId,
}) => {
  const invitation = await OrganizationInvitation.findOne({
    _id: invitationId,
    organization: organization._id,
  });

  if (!invitation) {
    throw new ApiError(404, "Invitation not found.");
  }

  if (invitation.status === INVITATION_STATUSES.ACCEPTED) {
    throw new ApiError(400, "Accepted invitations cannot be cancelled.");
  }

  invitation.status = INVITATION_STATUSES.CANCELLED;
  await invitation.save();

  await EditorialActivity.create({
    organization: organization._id,
    actor: actorId,
    action: "invitation_cancelled",
    summary: `Cancelled invitation for ${invitation.email}`,
  });

  return invitation.toSafeObject();
};

export const previewInvitationToken = async (rawToken) => {
  const tokenHash = hashToken(rawToken);
  const invitation = await OrganizationInvitation.findOne({
    tokenHash,
  }).populate("organization", "name slug logo status");

  if (!invitation) {
    throw new ApiError(404, "Invitation link is invalid.");
  }

  if (invitation.status === INVITATION_STATUSES.ACCEPTED) {
    throw new ApiError(400, "This invitation has already been accepted.");
  }

  if (invitation.status === INVITATION_STATUSES.CANCELLED) {
    throw new ApiError(400, "This invitation has been cancelled.");
  }

  if (
    invitation.status === INVITATION_STATUSES.EXPIRED ||
    invitation.expiresAt <= new Date()
  ) {
    if (invitation.status === INVITATION_STATUSES.PENDING) {
      invitation.status = INVITATION_STATUSES.EXPIRED;
      await invitation.save();
    }
    throw new ApiError(400, "This invitation link has expired.");
  }

  if (
    !invitation.organization ||
    invitation.organization.status !== ORGANIZATION_STATUSES.ACTIVE
  ) {
    throw new ApiError(400, "The inviting organization is no longer active.");
  }

  const existingUser = await User.findOne({ email: invitation.email });

  return {
    organizationName: invitation.organization.name,
    organizationSlug: invitation.organization.slug,
    invitedEmail: invitation.email,
    invitedFullName: invitation.fullName,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    accountExists: Boolean(existingUser),
  };
};

export const acceptOrganizationInvitation = async ({
  rawToken,
  authenticatedUser = null,
  registrationInput = {},
}) => {
  const tokenHash = hashToken(rawToken);
  const invitation = await OrganizationInvitation.findOne({
    tokenHash,
  }).populate("organization");

  if (!invitation) {
    throw new ApiError(404, "Invitation link is invalid.");
  }

  if (invitation.status !== INVITATION_STATUSES.PENDING) {
    throw new ApiError(
      400,
      `This invitation has already been ${invitation.status}.`
    );
  }

  if (invitation.expiresAt <= new Date()) {
    invitation.status = INVITATION_STATUSES.EXPIRED;
    await invitation.save();
    throw new ApiError(400, "This invitation link has expired.");
  }

  const organization = invitation.organization;
  if (!organization || organization.status !== ORGANIZATION_STATUSES.ACTIVE) {
    throw new ApiError(400, "The inviting organization is not active.");
  }

  let targetUser = null;
  let newlyRegistered = false;

  if (authenticatedUser) {
    if (authenticatedUser.email !== invitation.email) {
      throw new ApiError(
        403,
        `This invitation was issued for ${invitation.email}. Please sign in with that email address.`
      );
    }
    targetUser = authenticatedUser;
  } else {
    targetUser = await User.findOne({ email: invitation.email });
    if (targetUser) {
      throw new ApiError(
        401,
        "An account with this email already exists. Please sign in to accept this invitation."
      );
    }

    const { fullName, password, acceptTerms } = registrationInput;
    if (!password) {
      throw new ApiError(
        400,
        "Password is required to create your invited account."
      );
    }
    if (acceptTerms !== true && acceptTerms !== "true") {
      throw new ApiError(400, "You must accept the Terms and Conditions.");
    }

    const resolvedName = (fullName || invitation.fullName || "").trim();
    if (resolvedName.length < 2) {
      throw new ApiError(
        400,
        "Full name (at least 2 characters) is required."
      );
    }

    // Public/invitation account creation always assigns safe global Journalist role.
    targetUser = await User.create({
      fullName: resolvedName,
      email: invitation.email,
      passwordHash: password,
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    });
    newlyRegistered = true;
  }

  const existingMembership = await OrganizationMembership.findOne({
    user: targetUser._id,
    organization: organization._id,
  });

  if (existingMembership) {
    throw new ApiError(
      409,
      "You already have a membership in this organization."
    );
  }

  const membership = await OrganizationMembership.create({
    user: targetUser._id,
    organization: organization._id,
    role: invitation.role,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    invitedBy: invitation.invitedBy,
  });

  invitation.status = INVITATION_STATUSES.ACCEPTED;
  invitation.acceptedBy = targetUser._id;
  invitation.acceptedAt = new Date();
  await invitation.save();

  await EditorialActivity.create({
    organization: organization._id,
    actor: targetUser._id,
    action: "invitation_accepted",
    summary: `${targetUser.fullName} accepted invitation and joined as ${membership.role}`,
  });

  return {
    user: targetUser,
    newlyRegistered,
    organization: organization.toSafeObject(),
    membership: {
      id: membership._id.toString(),
      role: membership.role,
      status: membership.status,
    },
  };
};
