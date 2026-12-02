import { Router } from "express";
import {
  serveUploadedImage,
  uploadImage,
} from "../controllers/mediaController.js";
import { PERMISSIONS } from "../config/permissions.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import {
  authorizeOrganizationPermissions,
  requireOrganization,
} from "../middlewares/organizationMiddleware.js";
import { uploadSingleImageMiddleware } from "../middlewares/uploadMiddleware.js";

const router = Router();

router.get("/files/:filename", serveUploadedImage);

router.post(
  "/upload",
  protect,
  verifyCsrf,
  requireOrganization(),
  authorizeOrganizationPermissions(PERMISSIONS.NEWSPAPERS_MANAGE),
  uploadSingleImageMiddleware,
  uploadImage
);

export default router;
