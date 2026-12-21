import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { EMAIL_DELIVERY_STATUSES } from "../services/emailService.js";
import {
  addMemberToOrganization,
  createOrganizationForUser,
  getOrganizationMemberDetails,
  listMembersAcrossAdminOrganizations,
  listMembersOfOrganization,
  listOrganizationsForUser,
  removeMemberFromOrganization,
  updateOrganizationDetails,
  updateOrganizationStatus,
  updateOrganizationMemberRole,
  transferOrganizationOwnership,
} from "../services/organizationService.js";
import {
  cancelOrganizationInvitation,
  createOrganizationInvitation,
  listOrganizationInvitations,
  resendOrganizationInvitation,
} from "../services/invitationService.js";

/**
 * POST /api/organizations
 * Creates a new organization and assigns the creator as Admin owner.
 */
export const createOrganization = asyncHandler(async (req, res) => {
  const { name, slug, logo } = req.body;
  const result = await createOrganizationForUser({
    name,
    slug,
    logo,
    ownerUser: req.user,
  });

  res
    .status(201)
    .json(
      new ApiResponse(
        201,
        result,
        "Newsroom organization created successfully."
      )
    );
});

/**
 * GET /api/organizations
 * Lists all active organizations where the current user holds an active membership.
 */
export const getMyOrganizations = asyncHandler(async (req, res) => {
  const organizations = await listOrganizationsForUser(req.user._id);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        count: organizations.length,
        organizations,
      },
      "Organizations retrieved."
    )
  );
});

/**
 * GET /api/organizations/managed/members
 * Admin-only cross-org member directory across organizations where the user holds Admin role.
 */
export const getManagedOrganizationMembers = asyncHandler(async (req, res) => {
  const result = await listMembersAcrossAdminOrganizations(req.user._id, {
    organizationId: req.query.organizationId || "all",
    search: req.query.search || "",
    role: req.query.role || "",
    status: req.query.status || "",
    sortBy: req.query.sortBy || "joinedAt",
    sortOrder: req.query.sortOrder || "asc",
    page: req.query.page || 1,
    limit: req.query.limit || 10,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, result, "Managed organization members retrieved.")
    );
});

/**
 * GET /api/organizations/:id
 */
export const getOrganizationById = asyncHandler(async (req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        organization: req.organization.toSafeObject(),
        membership: {
          id: req.membership._id.toString(),
          role: req.membership.role,
          status: req.membership.status,
          isOwner: req.organization.owner?.toString() === req.user._id.toString(),
        },
      },
      "Organization retrieved."
    )
  );
});

/**
 * PATCH /api/organizations/:id
 */
export const updateOrganization = asyncHandler(async (req, res) => {
  const updated = await updateOrganizationDetails(
    req.organization,
    req.body,
    req.user._id
  );

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { organization: updated },
        "Organization updated successfully."
      )
    );
});

export const changeOrganizationStatus = asyncHandler(async (req, res) => {
  const updated = await updateOrganizationStatus({
    organization: req.organization,
    status: req.body.status,
    actorId: req.user._id,
  });

  res.status(200).json(
    new ApiResponse(200, { organization: updated }, "Organization status updated.")
  );
});

export const transferOwnership = asyncHandler(async (req, res) => {
  const result = await transferOrganizationOwnership({
    organization: req.organization,
    actorId: req.user._id,
    targetMembershipId: req.body.targetMembershipId,
    currentPassword: req.body.currentPassword,
    confirmation: req.body.confirmation,
  });

  res.status(200).json(
    new ApiResponse(200, result, "Organization ownership transferred.")
  );
});

/**
 * GET /api/organizations/:id/members
 */
export const getOrganizationMembers = asyncHandler(async (req, res) => {
  const result = await listMembersOfOrganization(req.organization._id, {
    search: req.query.search || "",
    role: req.query.role || "",
    status: req.query.status || "",
    sortBy: req.query.sortBy || "joinedAt",
    sortOrder: req.query.sortOrder || "asc",
    page: req.query.page || 1,
    limit: req.query.limit || 20,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        count: result.members.length,
        ...result,
      },
      "Organization members retrieved."
    )
  );
});

/**
 * GET /api/organizations/:id/members/:membershipId
 */
export const getOrganizationMemberDetail = asyncHandler(async (req, res) => {
  const details = await getOrganizationMemberDetails({
    organization: req.organization,
    membershipId: req.params.membershipId,
  });

  res
    .status(200)
    .json(new ApiResponse(200, details, "Member details retrieved."));
});

/**
 * POST /api/organizations/:id/members
 */
export const addOrganizationMember = asyncHandler(async (req, res) => {
  const member = await addMemberToOrganization({
    organization: req.organization,
    email: req.body.email,
    role: req.body.role,
    status: req.body.status,
    actorId: req.user._id,
    actorRole: req.membership.role,
  });

  res
    .status(201)
    .json(
      new ApiResponse(201, { member }, "Member added to organization.")
    );
});

/**
 * PATCH /api/organizations/:id/members/:membershipId
 */
export const updateOrganizationMember = asyncHandler(async (req, res) => {
  const member = await updateOrganizationMemberRole({
    organization: req.organization,
    membershipId: req.params.membershipId,
    role: req.body.role,
    status: req.body.status,
    actorId: req.user._id,
    actorRole: req.membership.role,
  });

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { member },
        "Organization membership updated."
      )
    );
});

/**
 * DELETE /api/organizations/:id/members/:membershipId
 */
export const deleteOrganizationMember = asyncHandler(async (req, res) => {
  const result = await removeMemberFromOrganization({
    organization: req.organization,
    membershipId: req.params.membershipId,
    actorId: req.user._id,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, result, "Member removed from organization.")
    );
});

/**
 * GET /api/organizations/:id/invitations
 */
export const getOrganizationInvitations = asyncHandler(async (req, res) => {
  const invitations = await listOrganizationInvitations({
    organizationId: req.organization._id,
    status: req.query.status || "",
    search: req.query.search || "",
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { count: invitations.length, invitations },
      "Organization invitations retrieved."
    )
  );
});

/**
 * POST /api/organizations/:id/invitations
 */
export const createInvitation = asyncHandler(async (req, res) => {
  const result = await createOrganizationInvitation({
    organization: req.organization,
    inviterUser: req.user,
    inviterRole: req.membership.role,
    email: req.body.email,
    fullName: req.body.fullName || "",
    role: req.body.role,
  });

  const message =
    result.emailDeliveryStatus === EMAIL_DELIVERY_STATUSES.EMAIL_SENT
      ? "Invitation email sent successfully."
      : result.emailDeliveryStatus === EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED
        ? "Invitation saved as Pending, but email delivery failed. Please verify SMTP settings and resend."
        : "Invitation saved as Pending, but email was not sent because SMTP is not configured.";

  res.status(201).json(new ApiResponse(201, result, message));
});

/**
 * POST /api/organizations/:id/invitations/:invitationId/resend
 */
export const resendInvitation = asyncHandler(async (req, res) => {
  const result = await resendOrganizationInvitation({
    organization: req.organization,
    invitationId: req.params.invitationId,
    actorUser: req.user,
  });

  const message =
    result.emailDeliveryStatus === EMAIL_DELIVERY_STATUSES.EMAIL_SENT
      ? "Invitation resent successfully."
      : result.emailDeliveryStatus === EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED
        ? "Invitation link refreshed, but email delivery failed. Please verify SMTP settings and resend."
        : "Invitation link refreshed, but email was not sent because SMTP is not configured.";

  res.status(200).json(new ApiResponse(200, result, message));
});

/**
 * DELETE /api/organizations/:id/invitations/:invitationId
 */
export const cancelInvitation = asyncHandler(async (req, res) => {
  const invitation = await cancelOrganizationInvitation({
    organization: req.organization,
    invitationId: req.params.invitationId,
    actorId: req.user._id,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { invitation }, "Invitation cancelled."));
});
