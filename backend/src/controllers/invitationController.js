import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import User from "../models/User.js";
import { AUTH_COOKIE_NAME, issueAuthCookie, verifyAuthJwt } from "../services/tokenService.js";
import { setCsrfCookie } from "../middlewares/csrfMiddleware.js";
import { CSRF_COOKIE_NAME } from "../services/tokenService.js";
import {
  acceptOrganizationInvitation,
  previewInvitationToken,
} from "../services/invitationService.js";
import { serializeSafeUserWithMedia } from "../services/mediaService.js";

/**
 * GET /api/invitations/verify/:token
 * Public preview of an invitation link (exposes no secret tokens).
 */
export const verifyInvitation = asyncHandler(async (req, res) => {
  const preview = await previewInvitationToken(req.params.token);

  res
    .status(200)
    .json(new ApiResponse(200, { invitation: preview }, "Invitation is valid."));
});

/**
 * POST /api/invitations/accept/:token
 * Accepts an invitation either for the authenticated user or by creating a new invited account.
 */
export const acceptInvitation = asyncHandler(async (req, res) => {
  let authenticatedUser = null;
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];

  if (cookieToken) {
    try {
      const decoded = verifyAuthJwt(cookieToken);
      const user = await User.findById(decoded.sub);
      if (
        user &&
        user.isActive &&
        (decoded.tv ?? 0) === (user.tokenVersion ?? 0)
      ) {
        authenticatedUser = user;
      }
    } catch {
      // Treat expired/invalid cookie as unauthenticated when accepting with registration payload.
    }
  }

  const result = await acceptOrganizationInvitation({
    rawToken: req.params.token,
    authenticatedUser,
    registrationInput: {
      fullName: req.body.fullName,
      password: req.body.password,
      acceptTerms: req.body.acceptTerms,
    },
  });

  if (result.newlyRegistered) {
    issueAuthCookie(res, result.user, false);
    setCsrfCookie(res, req.cookies?.[CSRF_COOKIE_NAME] || null);
  }

  res.status(200).json(
    new ApiResponse(
      200,
      {
        user: await serializeSafeUserWithMedia(result.user),
        organization: result.organization,
        membership: result.membership,
      },
      `Joined ${result.organization.name} as ${result.membership.role}.`
    )
  );
});
