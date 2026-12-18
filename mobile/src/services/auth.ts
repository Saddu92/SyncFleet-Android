import { api } from "./api";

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
// LOGIN
// ==========================================

export async function login(
  email: string,
  password: string
): Promise<AuthResponse> {
  const response =
    await api.post<AuthResponse>(
      "/auth/login",
      {
        email: email.trim().toLowerCase(),
        password,
      }
    );

  return response.data;
}

// ==========================================
// REGISTER
// ==========================================

export async function register(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  const response =
    await api.post<AuthResponse>(
      "/auth/register",
      {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      }
    );

  return response.data;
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

  if (!user?.id || !user.name || !user.email) {
    throw new Error(
      "Invalid profile response."
    );
  }

  return user;
}