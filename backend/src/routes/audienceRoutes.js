import { Router } from "express";
import {
  changeAudiencePasswordController,
  getAudienceAccountController,
  loginAudienceAccountController,
  logoutAudienceAccountController,
  registerAudienceAccountController,
  updateAudienceProfileController,
} from "../controllers/audienceAuthController.js";
import {
  addAudienceBookmarkController,
  getAudienceArticleController,
  listAudienceArticlesController,
  listAudienceBookmarksController,
  listAudienceReadingHistoryController,
  recordAudienceReadingController,
  removeAudienceBookmarkController,
} from "../controllers/audienceContentController.js";
import {
  authorizeAudiencePermission,
  protectAudience,
} from "../middlewares/audienceAuthMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authActionRateLimiter,
  loginRateLimiter,
} from "../middlewares/rateLimitMiddleware.js";
import { PERMISSIONS } from "../config/permissions.js";

const router = Router();

router.post(
  "/register",
  verifyCsrf,
  authActionRateLimiter,
  registerAudienceAccountController
);
router.post("/login", verifyCsrf, loginRateLimiter, loginAudienceAccountController);
router.post("/logout", verifyCsrf, protectAudience, logoutAudienceAccountController);
router.get(
  "/me",
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_PROFILE_MANAGE),
  getAudienceAccountController
);
router.patch(
  "/profile",
  verifyCsrf,
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_PROFILE_MANAGE),
  updateAudienceProfileController
);
router.post(
  "/change-password",
  verifyCsrf,
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_PROFILE_MANAGE),
  authActionRateLimiter,
  changeAudiencePasswordController
);

router.get(
  "/articles",
  listAudienceArticlesController
);
router.get(
  "/articles/:articleId",
  getAudienceArticleController
);
router.get(
  "/bookmarks",
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_BOOKMARKS_MANAGE),
  listAudienceBookmarksController
);
router.put(
  "/bookmarks/:articleId",
  verifyCsrf,
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_BOOKMARKS_MANAGE),
  addAudienceBookmarkController
);
router.delete(
  "/bookmarks/:articleId",
  verifyCsrf,
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_BOOKMARKS_MANAGE),
  removeAudienceBookmarkController
);
router.get(
  "/history",
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_ARTICLES_VIEW),
  listAudienceReadingHistoryController
);
router.post(
  "/history/:articleId",
  verifyCsrf,
  protectAudience,
  authorizeAudiencePermission(PERMISSIONS.AUDIENCE_ARTICLES_VIEW),
  recordAudienceReadingController
);

export default router;
