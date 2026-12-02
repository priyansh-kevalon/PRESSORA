import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import User, { USER_ROLES } from "../models/User.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../models/OrganizationMembership.js";
import EditorialActivity from "../models/EditorialActivity.js";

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
        { user: req.user.toSafeObject() },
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

  res.status(200).json(
    new ApiResponse(
      200,
      {
        user: req.user.toSafeObject(),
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
              logo: m.organization.logo || "",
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
  if (profileImage !== undefined) req.user.profileImage = profileImage.trim();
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
        { user: req.user.toSafeObject() },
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
        role: req.user.role,
        permissions: ["create_own_articles", "edit_own_drafts", "submit_for_review"],
      },
      "Journalist workspace access granted."
    )
  );
});

/**
 * GET /api/users/editorial-desk
 * Accessible to Editor and Admin roles only.
 */
export const getEditorialDesk = asyncHandler(async (req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        role: req.user.role,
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
 * Admin-only: lists all registered users without sensitive fields.
 */
export const listUsers = asyncHandler(async (_req, res) => {
  const users = await User.find({}).sort({ createdAt: -1 });
  res.status(200).json(
    new ApiResponse(
      200,
      {
        count: users.length,
        users: users.map((u) => u.toSafeObject()),
      },
      "Users retrieved."
    )
  );
});

/**
 * PATCH /api/users/:id/role
 * Admin-only: promotes or updates a user's role safely.
 */
export const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;

  const targetUser = await User.findById(id);
  if (!targetUser) {
    throw new ApiError(404, "User not found.");
  }

  if (
    targetUser._id.equals(req.user._id) &&
    targetUser.role === USER_ROLES.ADMIN &&
    role !== USER_ROLES.ADMIN
  ) {
    throw new ApiError(
      400,
      "Administrators cannot demote their own active Admin account."
    );
  }

  targetUser.role = role;
  await targetUser.save({ validateBeforeSave: false });

  res.status(200).json(
    new ApiResponse(
      200,
      { user: targetUser.toSafeObject() },
      `User role updated to ${role}.`
    )
  );
});
