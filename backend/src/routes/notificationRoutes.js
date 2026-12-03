import { Router } from "express";
import {
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
} from "../controllers/notificationController.js";
import { protect } from "../middlewares/authMiddleware.js";
import { verifyCsrf } from "../middlewares/csrfMiddleware.js";
import { requireOrganization } from "../middlewares/organizationMiddleware.js";
import {
  validateListNotificationsQuery,
  validateNotificationIdParam,
} from "../middlewares/articleWorkflowValidation.js";

const router = Router();

router.use(protect, requireOrganization());

router.get("/", validateListNotificationsQuery, listNotificationsController);
router.patch(
  "/:notificationId/read",
  verifyCsrf,
  validateNotificationIdParam,
  markNotificationReadController
);
router.post("/read-all", verifyCsrf, markAllNotificationsReadController);

export default router;
