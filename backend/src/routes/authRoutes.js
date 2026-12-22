import { Router } from "express";
import {
  changePassword,
  forgotPassword,
  getCsrfToken,
  getMe,
  login,
  logout,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
} from "../controllers/authController.js";
import { attachOptionalUser, protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authActionRateLimiter,
  loginRateLimiter,
} from "../middlewares/rateLimitMiddleware.js";
import {
  validateChangePassword,
  validateEmailOnly,
  validateLogin,
  validateRegister,
  validateResetPassword,
  validateTokenParam,
} from "../middlewares/validationMiddleware.js";

const router = Router();

router.get("/csrf-token", getCsrfToken);
router.get("/me", protect, getMe);

router.post(
  "/register",
  verifyCsrf,
  authActionRateLimiter,
  validateRegister,
  register
);
router.post(
  "/login",
  verifyCsrf,
  loginRateLimiter,
  validateLogin,
  login
);
router.post("/logout", verifyCsrf, attachOptionalUser, logout);
router.post(
  "/change-password",
  verifyCsrf,
  protect,
  authActionRateLimiter,
  validateChangePassword,
  changePassword
);
router.post(
  "/forgot-password",
  verifyCsrf,
  authActionRateLimiter,
  validateEmailOnly,
  forgotPassword
);
router.post(
  "/reset-password/:token",
  verifyCsrf,
  authActionRateLimiter,
  validateResetPassword,
  resetPassword
);
router.post(
  "/verify-email/:token",
  verifyCsrf,
  authActionRateLimiter,
  validateTokenParam,
  verifyEmail
);
router.post(
  "/resend-verification",
  verifyCsrf,
  authActionRateLimiter,
  validateEmailOnly,
  resendVerification
);

export default router;
