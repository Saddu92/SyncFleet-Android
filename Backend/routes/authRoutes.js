import { Router } from "express";

import {
  clerkMiddleware,
} from "@clerk/express";

import {
  getProfile,
  syncClerkUser,
  syncFirebaseUser,
} from "../controllers/authController.js";

import {
  protect,
} from "../middlewares/authMiddelware.js";

const authRoutes = Router();

// ==========================================
// FIREBASE AUTHENTICATION
// ==========================================

authRoutes.post(
  "/firebase-sync",
  syncFirebaseUser
);

// ==========================================
// LEGACY CLERK AUTHENTICATION
// ==========================================

authRoutes.post(
  "/clerk-sync",
  clerkMiddleware(),
  syncClerkUser
);

// ==========================================
// USER PROFILE
// ==========================================

authRoutes.get(
  "/me",
  protect,
  getProfile
);

export default authRoutes;