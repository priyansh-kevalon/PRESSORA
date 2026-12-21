import { Router } from "express";
import {
  createNewspaper,
  deleteNewspaper,
  getNewspaperById,
  getNewspapers,
  updateNewspaper,
} from "../controllers/newspaperController.js";
import {
  createNewspaperCategory,
  deleteNewspaperCategory,
  getNewspaperCategories,
  reorderCategories,
  updateNewspaperCategory,
} from "../controllers/categoryController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import {
  validateCategoryParams,
  validateCreateCategory,
  validateCreateNewspaper,
  validateNewspaperIdParam,
  validateReorderCategories,
  validateUpdateCategory,
  validateUpdateNewspaper,
} from "../middlewares/newspaperValidation.js";
import {
  attachScopedPanelAccess,
  requireScopedNewspaperAccess,
  requireScopedNewspaperCreateAccess,
} from "../middlewares/scopedResourceMiddleware.js";

const router = Router();

router.use(protect, requireOrganization(), attachScopedPanelAccess);

router.get(
  "/",
  authorizeOrganizationPermissions(PERMISSIONS.NEWSPAPERS_VIEW),
  getNewspapers
);
router.post(
  "/",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.NEWSPAPERS_MANAGE),
  validateCreateNewspaper,
  requireScopedNewspaperCreateAccess,
  createNewspaper
);
router.get(
  "/:newspaperId",
  authorizeOrganizationPermissions(PERMISSIONS.NEWSPAPERS_VIEW),
  validateNewspaperIdParam,
  requireScopedNewspaperAccess,
  getNewspaperById
);
router.patch(
  "/:newspaperId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.NEWSPAPERS_MANAGE),
  validateUpdateNewspaper,
  requireScopedNewspaperAccess,
  updateNewspaper
);
router.delete(
  "/:newspaperId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.NEWSPAPERS_MANAGE),
  validateNewspaperIdParam,
  requireScopedNewspaperAccess,
  deleteNewspaper
);

// Categories scoped to a newspaper
router.get(
  "/:newspaperId/categories",
  authorizeOrganizationPermissions(PERMISSIONS.CATEGORIES_VIEW),
  validateNewspaperIdParam,
  requireScopedNewspaperAccess,
  getNewspaperCategories
);
router.post(
  "/:newspaperId/categories",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.CATEGORIES_MANAGE),
  validateCreateCategory,
  requireScopedNewspaperAccess,
  createNewspaperCategory
);
router.patch(
  "/:newspaperId/categories/reorder",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.CATEGORIES_MANAGE),
  validateReorderCategories,
  requireScopedNewspaperAccess,
  reorderCategories
);
router.patch(
  "/:newspaperId/categories/:categoryId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.CATEGORIES_MANAGE),
  validateUpdateCategory,
  requireScopedNewspaperAccess,
  updateNewspaperCategory
);
router.delete(
  "/:newspaperId/categories/:categoryId",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.CATEGORIES_MANAGE),
  validateCategoryParams,
  requireScopedNewspaperAccess,
  deleteNewspaperCategory
);

export default router;
