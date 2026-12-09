import { Router } from "express";
import { protect } from "../middlewares/authMiddleware.js";
import {
  getIndiaStates,
  getIndiaStateDistricts,
  getLanguages,
} from "../controllers/metaController.js";

const router = Router();

router.use(protect);

router.get("/india/states", getIndiaStates);
router.get("/india/states/:stateCode/districts", getIndiaStateDistricts);
router.get("/languages", getLanguages);

export default router;
