import { Router } from "express";
import {
  acceptInvitation,
  verifyInvitation,
} from "../controllers/invitationController.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import { authActionRateLimiter } from "../middlewares/rateLimitMiddleware.js";
import { validateTokenParam } from "../middlewares/validationMiddleware.js";
import { validateAcceptInvitation } from "../middlewares/organizationValidation.js";

const router = Router();

router.get("/verify/:token", validateTokenParam, verifyInvitation);
router.post(
  "/accept/:token",
  verifyCsrf,
  authActionRateLimiter,
  validateAcceptInvitation,
  acceptInvitation
);

export default router;
