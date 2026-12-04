import { Router } from "express";
import { submitContactEnquiry } from "../controllers/contact.controller.js";
import { contactRateLimiter } from "../middlewares/rateLimitMiddleware.js";
import { validateContactEnquiry } from "../middlewares/validationMiddleware.js";

const router = Router();

router.post("/", contactRateLimiter, validateContactEnquiry, submitContactEnquiry);

export default router;
