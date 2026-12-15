import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import User, { USER_ROLES } from "../models/User.js";
import {
  clearAuthCookie,
  generateOpaqueToken,
  hashToken,
  issueAuthCookie,
} from "../services/tokenService.js";
import {
  EMAIL_DELIVERY_STATUSES,
  isProductionEmailMode,
  isSmtpConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../services/emailService.js";
import { setCsrfCookie } from "../middlewares/csrfMiddleware.js";
import { CSRF_COOKIE_NAME } from "../services/tokenService.js";
import { serializeSafeUserWithMedia } from "../services/mediaService.js";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;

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

  const { rawToken, tokenHash } = generateOpaqueToken();

  const user = await User.create({
    fullName,
    email,
    passwordHash: password,
    role: USER_ROLES.JOURNALIST,
    isEmailVerified: false,
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpires: new Date(Date.now() + VERIFICATION_TTL_MS),
  });

  const emailStatus = await sendVerificationEmail({
    to: user.email,
    fullName: user.fullName,
    rawToken,
  });

  const deliveryStatus =
    emailStatus?.status || EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED;
  const verificationEmailSent =
    deliveryStatus === EMAIL_DELIVERY_STATUSES.EMAIL_SENT;

  let registrationMessage =
    "Registration successful. Please check your email to verify your account.";
  if (deliveryStatus === EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED) {
    registrationMessage =
      "Registration successful. Verification email was not sent because SMTP is not configured.";
  } else if (deliveryStatus === EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED) {
    registrationMessage =
      "Registration successful, but the verification email could not be delivered right now. Please try resending verification later.";
  }

  issueAuthCookie(res, user, false);
  setCsrfCookie(res, req.cookies?.[CSRF_COOKIE_NAME] || null);

  res.status(201).json(
    new ApiResponse(
      201,
      {
        user: await serializeSafeUserWithMedia(user),
        verificationEmailSent,
        emailDeliveryStatus: deliveryStatus,
      },
      registrationMessage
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
 * Generates a hashed password reset token without revealing account existence.
 */
export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!isSmtpConfigured()) {
    if (isProductionEmailMode()) {
      throw new ApiError(
        503,
        "Password reset email service is unavailable because SMTP is not configured."
      );
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          emailSent: false,
          emailDeliveryStatus: EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED,
        },
        "Password reset email was not sent because SMTP is not configured in this environment."
      )
    );
  }

  const genericMessage =
    "If an account with that email exists, password reset instructions have been sent.";

  const user = await User.findOne({ email }).select(
    "+passwordResetTokenHash +passwordResetExpires"
  );
  if (user && user.isActive) {
    const prevHash = user.passwordResetTokenHash || null;
    const prevExpires = user.passwordResetExpires || null;
    const { rawToken, tokenHash } = generateOpaqueToken();
    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpires = new Date(Date.now() + RESET_TTL_MS);
    await user.save({ validateBeforeSave: false });

    const mailResult = await sendPasswordResetEmail({
      to: user.email,
      fullName: user.fullName,
      rawToken,
    });

    if (mailResult.status === EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED) {
      user.passwordResetTokenHash = prevHash;
      user.passwordResetExpires = prevExpires;
      await user.save({ validateBeforeSave: false });
      throw new ApiError(
        503,
        "Unable to deliver password reset email right now. Please try again later."
      );
    }
  }

  return res.status(200).json(new ApiResponse(200, null, genericMessage));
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
 * Generates a fresh verification token and sends a verification email without enumerating accounts.
 */
export const resendVerification = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!isSmtpConfigured()) {
    if (isProductionEmailMode()) {
      throw new ApiError(
        503,
        "Verification email service is unavailable because SMTP is not configured."
      );
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          emailSent: false,
          emailDeliveryStatus: EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED,
        },
        "Verification email was not sent because SMTP is not configured in this environment."
      )
    );
  }

  const genericMessage =
    "If an unverified account matches that email, a new verification link has been sent.";

  const user = await User.findOne({ email }).select(
    "+emailVerificationTokenHash +emailVerificationExpires"
  );
  if (user && user.isActive && !user.isEmailVerified) {
    const prevHash = user.emailVerificationTokenHash || null;
    const prevExpires = user.emailVerificationExpires || null;
    const { rawToken, tokenHash } = generateOpaqueToken();
    user.emailVerificationTokenHash = tokenHash;
    user.emailVerificationExpires = new Date(Date.now() + VERIFICATION_TTL_MS);
    await user.save({ validateBeforeSave: false });

    const mailResult = await sendVerificationEmail({
      to: user.email,
      fullName: user.fullName,
      rawToken,
    });

    if (mailResult.status === EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED) {
      user.emailVerificationTokenHash = prevHash;
      user.emailVerificationExpires = prevExpires;
      await user.save({ validateBeforeSave: false });
      throw new ApiError(
        503,
        "Unable to deliver verification email right now. Please try again later."
      );
    }
  }

  return res.status(200).json(new ApiResponse(200, null, genericMessage));
});
