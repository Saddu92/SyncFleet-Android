import { Router } from "express";

import {
  clerkMiddleware,
} from "@clerk/express";

import {
  getProfile,
  syncClerkUser,
} from "../controllers/authController.js";

import {
  protect,
} from "../middlewares/authMiddelware.js";

const authRoutes = Router();

// Clerk authentication

authRoutes.post(
  "/clerk-sync",
  clerkMiddleware(),
  syncClerkUser
);

// Existing SyncFleet authentication

authRoutes.get(
  "/me",
  protect,
  getProfile
);

export default authRoutes;