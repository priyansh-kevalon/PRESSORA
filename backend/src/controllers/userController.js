import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import User, { USER_ROLES } from "../models/User.js";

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
