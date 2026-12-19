import { Router } from "express";

import {
  getProfile,
  syncFirebaseUser,
} from "../controllers/authController.js";

import {
  protect,
} from "../middlewares/authMiddelware.js";

const authRoutes = Router();

authRoutes.post(
  "/firebase-sync",
  syncFirebaseUser
);

authRoutes.get(
  "/me",
  protect,
  getProfile
);

export default authRoutes;