import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import User, { USER_ROLES } from "../models/User.js";
import {
  clearAuthCookie,
  hashToken,
  issueAuthCookie,
} from "../services/tokenService.js";
import { setCsrfCookie } from "../middlewares/csrfMiddleware.js";
import { CSRF_COOKIE_NAME } from "../services/tokenService.js";
import { serializeSafeUserWithMedia } from "../services/mediaService.js";
import { updateAccountPassword } from "../services/passwordService.js";

/**
 * GET /api/auth/csrf-token
 * Issues or refreshes the CSRF double-submit cookie.
 */
export const getCsrfToken = asyncHandler(async (req, res) => {
  const existing = req.cookies?.[CSRF_COOKIE_NAME] || null;
  const csrfToken = setCsrfCookie(res, existing);

  res
    .status(200)
    .json(new ApiResponse(200, { csrfToken }, "CSRF token issued"));
});

/**
 * POST /api/auth/register
 * Registers a new user with the safe default Journalist role.
 */
export const register = asyncHandler(async (req, res) => {
  const { fullName, email, password } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new ApiError(409, "An account with this email address already exists.");
  }

  // Keep isEmailVerified false so Platform Super Admin elevation security remains enforced.
  const user = await User.create({
    fullName,
    email,
    passwordHash: password,
    role: USER_ROLES.JOURNALIST,
    isEmailVerified: false,
  });

  issueAuthCookie(res, user, false);
  setCsrfCookie(res, req.cookies?.[CSRF_COOKIE_NAME] || null);

  res.status(201).json(
    new ApiResponse(
      201,
      {
        user: await serializeSafeUserWithMedia(user),
      },
      "Registration successful. You can now sign in with your email and password."
    )
  );
});

/**
 * POST /api/auth/login
 * Authenticates user credentials and sets HttpOnly JWT cookie.
 */
export const login = asyncHandler(async (req, res) => {
  const { email, password, rememberMe = false } = req.body;

  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user) {
    throw new ApiError(401, "Invalid email or password.");
  }

  if (!user.isActive) {
    throw new ApiError(403, "This account has been deactivated.");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, "Invalid email or password.");
  }

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  issueAuthCookie(res, user, Boolean(rememberMe));
  setCsrfCookie(res, req.cookies?.[CSRF_COOKIE_NAME] || null);

  res.status(200).json(
    new ApiResponse(
      200,
      { user: await serializeSafeUserWithMedia(user) },
      "Signed in successfully."
    )
  );
});

/**
 * POST /api/auth/logout
 * Revokes active JWT sessions for authenticated users and clears session cookie.
 */
export const logout = asyncHandler(async (req, res) => {
  if (req.user?._id) {
    await User.updateOne(
      { _id: req.user._id },
      { $inc: { tokenVersion: 1 } }
    );
  }
  clearAuthCookie(res);
  res
    .status(200)
    .json(new ApiResponse(200, null, "Signed out successfully."));
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user.
 */
export const getMe = asyncHandler(async (req, res) => {
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { user: await serializeSafeUserWithMedia(req.user) },
        "Authenticated user retrieved."
      )
    );
});

/**
 * POST /api/auth/forgot-password
 * Explicitly unavailable because automated email delivery has been removed.
 */
export const forgotPassword = asyncHandler(async (_req, _res) => {
  throw new ApiError(
    503,
    "Automated password reset via email is unavailable because email delivery is disabled. Contact your administrator for assistance."
  );
});

/**
 * POST /api/auth/reset-password/:token
 * Validates reset token, updates password, invalidates token & active JWT sessions.
 */
export const resetPassword = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;

  const tokenHash = hashToken(token);

  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpires: { $gt: new Date() },
  }).select("+passwordResetTokenHash +passwordResetExpires");

  if (!user) {
    throw new ApiError(400, "Password reset token is invalid or has expired.");
  }

  user.passwordHash = password;
  user.passwordResetTokenHash = null;
  user.passwordResetExpires = null;
  user.passwordChangedAt = new Date();
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;

  await user.save();
  clearAuthCookie(res);

  res.status(200).json(
    new ApiResponse(
      200,
      null,
      "Password updated successfully. Please sign in with your new password."
    )
  );
});

/**
 * POST /api/auth/change-password
 * Verifies current password for authenticated staff user, updates password,
 * bumps tokenVersion to revoke active sessions, and clears session cookie.
 */
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;
  const user = await User.findById(req.user._id).select("+passwordHash");

  await updateAccountPassword({
    account: user,
    currentPassword,
    newPassword,
    confirmPassword,
    minLength: 8,
    trackPasswordChangedAt: true,
  });

  clearAuthCookie(res);

  res.status(200).json(
    new ApiResponse(
      200,
      null,
      "Password updated successfully. Please sign in with your new password."
    )
  );
});

/**
 * POST /api/auth/verify-email/:token
 * Verifies user email using hashed token and clears verification fields.
 */
export const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpires: { $gt: new Date() },
  }).select("+emailVerificationTokenHash +emailVerificationExpires");

  if (!user) {
    throw new ApiError(
      400,
      "Email verification token is invalid or has expired."
    );
  }

  user.isEmailVerified = true;
  user.emailVerifiedAt = new Date();
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpires = null;
  await user.save({ validateBeforeSave: false });

  res.status(200).json(
    new ApiResponse(
      200,
      { user: await serializeSafeUserWithMedia(user) },
      "Email address verified successfully."
    )
  );
});

/**
 * POST /api/auth/resend-verification
 * Explicitly unavailable because automated email delivery has been removed.
 */
export const resendVerification = asyncHandler(async (_req, _res) => {
  throw new ApiError(
    503,
    "Verification email delivery is unavailable because automated email service is disabled. Normal accounts can sign in directly with email and password."
  );
});
