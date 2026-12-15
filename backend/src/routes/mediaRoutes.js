import { Router } from "express";
import {
  getMediaAssets,
  serveUploadedImage,
  uploadImage,
} from "../controllers/mediaController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { attachOptionalUser, protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { uploadSingleImageMiddleware } from "../middlewares/uploadMiddleware.js";

const router = Router();

router.get("/files/:filename", attachOptionalUser, serveUploadedImage);

router.get(
  "/",
  protect,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.MEDIA_VIEW),
  getMediaAssets
);

router.post(
  "/upload",
  protect,
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.MEDIA_UPLOAD),
  uploadSingleImageMiddleware,
  uploadImage
);

export default router;
