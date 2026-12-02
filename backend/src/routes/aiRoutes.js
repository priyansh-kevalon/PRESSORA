import { Router } from "express";
import {
  categorizeArticle,
  checkDuplicates,
  correctGrammar,
  generateHeadlines,
  generateNews,
  getAiArticle,
  getAiHistory,
  getAiHistoryItem,
  getAiStatus,
  getAiUsageAnalytics,
  optimizeSeo,
  rewriteArticle,
  saveAiArticle,
  suggestImages,
  summarizeArticle,
  translateArticle,
  updateAiArticle,
} from "../controllers/aiController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import { aiRateLimiter } from "../middlewares/rateLimitMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateArticleIdParam,
  validateCategorize,
  validateDuplicateCheck,
  validateGenerateHeadlines,
  validateGenerateNews,
  validateGrammar,
  validateHistoryIdParam,
  validateRewrite,
  validateSaveAiArticle,
  validateSeoOptimize,
  validateSuggestImages,
  validateSummarize,
  validateTranslate,
  validateUpdateAiArticle,
} from "../middlewares/aiValidation.js";

const router = Router();

router.use(protect, requireOrganization());

router.get(
  "/status",
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  getAiStatus
);

// AI Generation & Copy Desk Endpoints (rate-limited + CSRF + RBAC)
router.post(
  "/news/generate",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateGenerateNews,
  generateNews
);
router.post(
  "/headlines/generate",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateGenerateHeadlines,
  generateHeadlines
);
router.post(
  "/summarize",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateSummarize,
  summarizeArticle
);
router.post(
  "/rewrite",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateRewrite,
  rewriteArticle
);
router.post(
  "/grammar",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateGrammar,
  correctGrammar
);
router.post(
  "/seo/optimize",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_SEO_OPTIMIZE),
  validateSeoOptimize,
  optimizeSeo
);
router.post(
  "/categorize",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateCategorize,
  categorizeArticle
);
router.post(
  "/translate",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateTranslate,
  translateArticle
);
router.post(
  "/duplicates/check",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateDuplicateCheck,
  checkDuplicates
);
router.post(
  "/images/suggest",
  verifyCsrf,
  aiRateLimiter,
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateSuggestImages,
  suggestImages
);

// History & Admin Usage Analytics
router.get(
  "/history",
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  getAiHistory
);
router.get(
  "/history/:id",
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateHistoryIdParam,
  getAiHistoryItem
);
router.get(
  "/usage",
  authorizeOrganizationPermissions(PERMISSIONS.AI_USAGE_VIEW),
  getAiUsageAnalytics
);

// Article Workflow Persistence
router.get(
  "/articles/:articleId",
  authorizeOrganizationPermissions(PERMISSIONS.AI_NEWSROOM_USE),
  validateArticleIdParam,
  getAiArticle
);
router.post(
  "/articles/save",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_CREATE),
  validateSaveAiArticle,
  saveAiArticle
);
router.patch(
  "/articles/:articleId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.ARTICLES_EDIT_OWN),
  validateUpdateAiArticle,
  updateAiArticle
);

export default router;
