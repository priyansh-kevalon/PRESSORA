import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import User from "../models/User.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import EditorialActivity from "../models/EditorialActivity.js";
import { updateOrganizationMemberRole } from "../services/organizationService.js";
import {
  assertAuthorizedProfileMediaUrl,
  resolveSignedProfileImagesForEntries,
  serializeSafeUserWithMedia,
} from "../services/mediaService.js";
import { signMediaUrlIfManaged } from "../utils/mediaAccessUrl.js";

/**
 * GET /api/users/me
 * Returns authenticated user profile.
 */
export const getMyProfile = asyncHandler(async (req, res) => {
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { user: await serializeSafeUserWithMedia(req.user) },
        "User profile retrieved."
      )
    );
});

/**
 * GET /api/users/me/profile
 * Returns detailed user profile, all organization memberships, and recent activity.
 */
export const getMyDetailedProfile = asyncHandler(async (req, res) => {
  const memberships = await OrganizationMembership.find({
    user: req.user._id,
  })
    .populate("organization", "name slug logo status")
    .sort({ createdAt: 1 });

  const activities = await EditorialActivity.find({
    actor: req.user._id,
  })
    .populate("organization", "name slug")
    .sort({ createdAt: -1 })
    .limit(15);

  const safeUser = await serializeSafeUserWithMedia(req.user);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        user: safeUser,
        memberships: memberships
          .filter((m) => m.organization)
          .map((m) => ({
            id: m._id.toString(),
            role: m.role,
            status: m.status,
            joinedAt: m.createdAt,
            organization: {
              id: m.organization._id.toString(),
              name: m.organization.name,
              slug: m.organization.slug,
              logo: signMediaUrlIfManaged(
                m.organization.logo || "",
                m.organization._id
              ),
              status: m.organization.status,
            },
          })),
        recentActivity: activities.map((act) => ({
          id: act._id.toString(),
          action: act.action,
          summary: act.summary,
          organizationName: act.organization?.name || "",
          createdAt: act.createdAt,
        })),
      },
      "Detailed user profile retrieved."
    )
  );
});

/**
 * PATCH /api/users/me/profile
 * Updates permitted personal profile fields and records audit log.
 */
export const updateMyProfile = asyncHandler(async (req, res) => {
  const { fullName, profileImage, jobTitle, bio } = req.body;

  if (fullName !== undefined) req.user.fullName = fullName.trim();
  if (profileImage !== undefined) {
    req.user.profileImage = await assertAuthorizedProfileMediaUrl(
      req.user._id,
      profileImage
    );
  }
  if (jobTitle !== undefined) req.user.jobTitle = jobTitle.trim();
  if (bio !== undefined) req.user.bio = bio.trim();

  await req.user.save();

  const activeMemberships = await OrganizationMembership.find({
    user: req.user._id,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  });

  if (activeMemberships.length > 0) {
    await EditorialActivity.insertMany(
      activeMemberships.map((m) => ({
        organization: m.organization,
        actor: req.user._id,
        action: "profile_updated",
        summary: `${req.user.fullName} updated their personal profile`,
      }))
    );
  }

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { user: await serializeSafeUserWithMedia(req.user) },
        "Profile updated successfully."
      )
    );
});

/**
 * GET /api/users/journalist-workspace
 * Accessible to Journalist, Editor, and Admin roles.
 */
export const getJournalistWorkspace = asyncHandler(async (req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        role: req.membership?.role || req.user.role,
        organizationId: req.organization?._id?.toString() || null,
        permissions: ["create_own_articles", "edit_own_drafts", "submit_for_review"],
      },
      "Journalist workspace access granted."
    )
  );
});

/**
 * GET /api/users/editorial-desk
 * Accessible to active organization Editor and Admin roles only.
 */
export const getEditorialDesk = asyncHandler(async (req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        role: req.membership?.role || req.user.role,
        organizationId: req.organization?._id?.toString() || null,
        permissions: [
          "manage_articles",
          "review_submissions",
          "approve_edition_content",
        ],
      },
      "Editorial desk access granted."
    )
  );
});

/**
 * GET /api/users
 * Organization Admin-only: lists active members of the authenticated active organization.
 */
export const listUsers = asyncHandler(async (req, res) => {
  const memberships = await OrganizationMembership.find({
    organization: req.organization._id,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  })
    .populate("user")
    .sort({ createdAt: -1 });

  const activeMemberships = memberships.filter(
    (m) => m.user && m.user.isActive !== false
  );
  const signedProfileImages = await resolveSignedProfileImagesForEntries(
    activeMemberships.map((m) => ({
      userId: m.user._id.toString(),
      profileImage: m.user.profileImage || "",
    }))
  );

  const users = activeMemberships.map((m, idx) => ({
    ...m.user.toSafeObject(),
    profileImage: signedProfileImages[idx] ?? "",
    role: m.role,
    organizationRole: m.role,
    membershipId: m._id.toString(),
  }));

  res.status(200).json(
    new ApiResponse(
      200,
      {
        count: users.length,
        users,
      },
      "Users retrieved."
    )
  );
});

/**
 * PATCH /api/users/:userId/role
 * Organization Admin-only: updates a member's role strictly within the active organization.
 */
export const updateUserRole = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;

  const targetMembership = await OrganizationMembership.findOne({
    organization: req.organization._id,
    user: userId,
  });

  if (!targetMembership) {
    throw new ApiError(404, "User is not a member of this organization.");
  }

  const updatedMembership = await updateOrganizationMemberRole({
    organization: req.organization,
    membershipId: targetMembership._id,
    role,
    actorId: req.user._id,
    actorRole: req.membership.role,
  });

  const targetUser = await User.findById(userId);
  const serializedTargetUser = targetUser
    ? await serializeSafeUserWithMedia(targetUser)
    : updatedMembership.user;

  res.status(200).json(
    new ApiResponse(
      200,
      {
        user: {
          ...serializedTargetUser,
          role: updatedMembership.role,
          organizationRole: updatedMembership.role,
          membershipId: updatedMembership.id,
        },
        membership: updatedMembership,
      },
      `Organization member role updated to ${updatedMembership.role}.`
    )
  );
});
