import { Router } from "express";
import { body } from "express-validator";
import { handleValidationErrors } from "../middlewares/validationMiddleware.js";
import {
  getEditionProductionStatusController,
  reportEditionProductionIssueController,
  runEditionProductionCheckController,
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
import {
  attachScopedPanelAccess,
  requireScopedEditionAccess,
  requireScopedEditionCreateAccess,
  denyScopedEditionMetadataMutation,
} from "../middlewares/scopedResourceMiddleware.js";

const router = Router();

const validateProductionIssue = [
  body("description")
    .isString()
    .withMessage("Issue description is required")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Issue description is required")
    .isLength({ max: 1000 })
    .withMessage("Issue description cannot exceed 1000 characters"),
  handleValidationErrors,
];

router.use(protect, requireOrganization(), attachScopedPanelAccess);

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  getEditions
);
router.get(
  "/:editionId/production",
  authorizeOrganizationPermissions(PERMISSIONS.PRODUCTION_REPORTS_VIEW),
  validateEditionIdParam,
  requireScopedEditionAccess,
  getEditionProductionStatusController
);
router.post(
  "/:editionId/production/check",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.PRODUCTION_CHECK_RUN),
  validateEditionIdParam,
  requireScopedEditionAccess,
  runEditionProductionCheckController
);
router.post(
  "/:editionId/production/issues",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.PRODUCTION_ISSUES_REPORT),
  validateEditionIdParam,
  requireScopedEditionAccess,
  validateProductionIssue,
  reportEditionProductionIssueController
);
router.post(
  "/",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateCreateEdition,
  requireScopedEditionCreateAccess,
  createEdition
);
router.get(
  "/:editionId",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  validateEditionIdParam,
  requireScopedEditionAccess,
  getEditionById
);
router.patch(
  "/:editionId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateUpdateEdition,
  requireScopedEditionAccess,
  denyScopedEditionMetadataMutation,
  updateEdition
);
router.post(
  "/:editionId/duplicate",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateDuplicateEdition,
  requireScopedEditionAccess,
  denyScopedEditionMetadataMutation,
  duplicateEdition
);
router.delete(
  "/:editionId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateEditionIdParam,
  requireScopedEditionAccess,
  denyScopedEditionMetadataMutation,
  deleteEdition
);

// Edition article selection & ordering
router.get(
  "/:editionId/articles",
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_VIEW),
  validateEditionIdParam,
  requireScopedEditionAccess,
  getEditionArticles
);
router.post(
  "/:editionId/articles",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateAddEditionArticle,
  requireScopedEditionAccess,
  denyScopedEditionMetadataMutation,
  addEditionArticle
);
router.patch(
  "/:editionId/articles/reorder",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateReorderEditionArticles,
  requireScopedEditionAccess,
  denyScopedEditionMetadataMutation,
  reorderArticlesInEdition
);
router.delete(
  "/:editionId/articles/:articleId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.EDITIONS_MANAGE),
  validateEditionArticleParams,
  requireScopedEditionAccess,
  denyScopedEditionMetadataMutation,
  deleteEditionArticle
);

export default router;
