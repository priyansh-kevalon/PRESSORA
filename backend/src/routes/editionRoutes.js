import { Router } from "express";
import {
  addEditionArticle,
  createEdition,
  deleteEdition,
  deleteEditionArticle,
  duplicateEdition,
  getEditionArticles,
  getEditionById,
  getEditions,
  reorderArticlesInEdition,
  updateEdition,
} from "../controllers/editionController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateAddEditionArticle,
  validateCreateEdition,
  validateDuplicateEdition,
  validateEditionArticleParams,
  validateEditionIdParam,
  validateReorderEditionArticles,
  validateUpdateEdition,
} from "../middlewares/newspaperValidation.js";

const router = Router();

router.use(protect, requireOrganization());

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  getEditions
);
router.post(
  "/",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateCreateEdition,
  createEdition
);
router.get(
  "/:editionId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  validateEditionIdParam,
  getEditionById
);
router.patch(
  "/:editionId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateUpdateEdition,
  updateEdition
);
router.post(
  "/:editionId/duplicate",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateDuplicateEdition,
  duplicateEdition
);
router.delete(
  "/:editionId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateEditionIdParam,
  deleteEdition
);

// Edition article selection & ordering
router.get(
  "/:editionId/articles",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  validateEditionIdParam,
  getEditionArticles
);
router.post(
  "/:editionId/articles",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateAddEditionArticle,
  addEditionArticle
);
router.patch(
  "/:editionId/articles/reorder",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateReorderEditionArticles,
  reorderArticlesInEdition
);
router.delete(
  "/:editionId/articles/:articleId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateEditionArticleParams,
  deleteEditionArticle
);

export default router;
