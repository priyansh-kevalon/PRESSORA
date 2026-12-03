import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  getCollectedNewsDetails,
  getCollectedNewsList,
  getDuplicateGroups,
  reviewCollectedNews,
  sendToAiNewsroom,
} from "../controllers/collectedNewsController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  validateCollectedNewsIdParam,
  validateListCollectedNewsQuery,
  validateReviewCollectedNews,
  validateSendToAiNewsroom,
} from "../middlewares/newsSourceValidation.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";

const router = Router();

router.use(protect, requireOrganization());

router.get(
  "/duplicates",
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTED_NEWS_VIEW),
  getDuplicateGroups
);

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTED_NEWS_VIEW),
  validateListCollectedNewsQuery,
  getCollectedNewsList
);

router.get(
  "/:id",
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTED_NEWS_VIEW),
  validateCollectedNewsIdParam,
  getCollectedNewsDetails
);

router.patch(
  "/:id/review",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTED_NEWS_MANAGE),
  validateReviewCollectedNews,
  reviewCollectedNews
);

router.post(
  "/:id/send-to-newsroom",
  verifyCsrf,
  authorizeOrganizationPermissions(
    PERMISSIONS.COLLECTED_NEWS_VIEW,
    PERMISSIONS.ARTICLES_CREATE
  ),
  validateSendToAiNewsroom,
  sendToAiNewsroom
);

export default router;
