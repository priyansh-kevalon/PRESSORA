import { Router } from "express";
import { PERMISSIONS } from "../config/permissions.js";
import {
  assignCollectionSubmissionController,
  createCollectionCenterController,
  createCollectionSubmissionController,
  getCollectionCentersController,
  getCollectionCenterOperatorsController,
  getCollectionSubmissionsController,
  updateCollectionSubmissionStatusController,
} from "../controllers/collectionWorkspaceController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";

const router = Router();

router.use(protect, requireOrganization());

router.get(
  "/centers",
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTION_CENTERS_VIEW),
  getCollectionCentersController
);
router.post(
  "/centers",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTION_CENTERS_MANAGE),
  createCollectionCenterController
);
router.get(
  "/centers/:centerId/operators",
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTION_SUBMISSIONS_ASSIGN),
  getCollectionCenterOperatorsController
);
router.get(
  "/submissions",
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTION_SUBMISSIONS_VIEW),
  getCollectionSubmissionsController
);
router.post(
  "/submissions",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTION_SUBMISSIONS_CREATE),
  createCollectionSubmissionController
);
router.patch(
  "/submissions/:submissionId/status",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTION_SUBMISSIONS_MANAGE),
  updateCollectionSubmissionStatusController
);
router.patch(
  "/submissions/:submissionId/assignment",
  verifyCsrf,
  authorizeOrganizationPermissions(PERMISSIONS.COLLECTION_SUBMISSIONS_ASSIGN),
  assignCollectionSubmissionController
);

export default router;
