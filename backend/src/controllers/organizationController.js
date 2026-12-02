import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  addMemberToOrganization,
  createOrganizationForUser,
  listMembersOfOrganization,
  listOrganizationsForUser,
  updateOrganizationDetails,
  updateOrganizationMemberRole,
} from "../services/organizationService.js";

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
 * GET /api/organizations/:id
 * Returns details for a specific organization after membership verification.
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
        },
      },
      "Organization retrieved."
    )
  );
});

/**
 * PATCH /api/organizations/:id
 * Admin-only: updates organization metadata.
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

/**
 * GET /api/organizations/:id/members
 * Editor/Admin: lists members in the verified organization.
 */
export const getOrganizationMembers = asyncHandler(async (req, res) => {
  const members = await listMembersOfOrganization(req.organization._id);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        count: members.length,
        members,
      },
      "Organization members retrieved."
    )
  );
});

/**
 * POST /api/organizations/:id/members
 * Admin-only: adds an existing user to the organization with a role.
 */
export const addOrganizationMember = asyncHandler(async (req, res) => {
  const member = await addMemberToOrganization({
    organization: req.organization,
    email: req.body.email,
    role: req.body.role,
    actorId: req.user._id,
  });

  res
    .status(201)
    .json(
      new ApiResponse(201, { member }, "Member added to organization.")
    );
});

/**
 * PATCH /api/organizations/:id/members/:membershipId
 * Admin-only: updates a member's organization role or status.
 */
export const updateOrganizationMember = asyncHandler(async (req, res) => {
  const member = await updateOrganizationMemberRole({
    organization: req.organization,
    membershipId: req.params.membershipId,
    role: req.body.role,
    status: req.body.status,
    actorId: req.user._id,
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
