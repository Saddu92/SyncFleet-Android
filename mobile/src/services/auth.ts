import axios from "axios";

import { api } from "./api";

import { API_URL } from "../constants/config";

import type {
  StoredUser,
} from "./storage";

// ==========================================
// TYPES
// ==========================================

export type AuthResponse = {
  token: string;
  user: StoredUser;
};

// ==========================================
// FIREBASE BACKEND SYNC
// ==========================================

export async function syncFirebaseAccount(
  firebaseToken: string,
  signal?: AbortSignal
): Promise<AuthResponse> {
  const response =
    await axios.post<AuthResponse>(
      `${API_URL.replace(/\/$/, "")}/auth/firebase-sync`,
      {},
      {
        headers: {
          Authorization: `Bearer ${firebaseToken}`,
        },

        timeout: 20000,

        signal,
      }
    );

  const { token, user } = response.data;

  if (
    !token ||
    !user?.id ||
    !user.name ||
    !user.email
  ) {
    throw new Error(
      "Invalid account information."
    );
  }

  return {
    token,
    user,
  };
}

// ==========================================
// GET PROFILE
// ==========================================

export async function getProfile():
  Promise<StoredUser> {
  const response = await api.get<{
    user: StoredUser;
  }>("/auth/me");

  const user = response.data.user;

  if (
    !user?.id ||
    !user.name ||
    !user.email
  ) {
    throw new Error(
      "Invalid profile response."
    );
  }

  return user;
}