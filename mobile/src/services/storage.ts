import * as SecureStore from
  "expo-secure-store";

import { Platform } from "react-native";

const TOKEN_KEY = "syncfleet_token";

const USER_KEY = "syncfleet_user";

// ==========================================
// USER TYPE
// ==========================================

export type StoredUser = {
  id: string;
  name: string;
  email: string;
  createdAt?: string;
};

// ==========================================
// SAVE TOKEN
// ==========================================

export async function saveToken(
  token: string
) {
  if (Platform.OS === "web") {
    localStorage.setItem(
      TOKEN_KEY,
      token
    );

    return;
  }

  await SecureStore.setItemAsync(
    TOKEN_KEY,
    token
  );
}

// ==========================================
// GET TOKEN
// ==========================================

export async function getToken() {
  if (Platform.OS === "web") {
    return localStorage.getItem(TOKEN_KEY);
  }

  return SecureStore.getItemAsync(TOKEN_KEY);
}

// ==========================================
// SAVE USER
// ==========================================

export async function saveUser(
  user: StoredUser
) {
  const value = JSON.stringify(user);

  if (Platform.OS === "web") {
    localStorage.setItem(
      USER_KEY,
      value
    );

    return;
  }

  await SecureStore.setItemAsync(
    USER_KEY,
    value
  );
}

// ==========================================
// GET USER
// ==========================================

export async function getUser():
  Promise<StoredUser | null> {
  const value =
    Platform.OS === "web"
      ? localStorage.getItem(USER_KEY)
      : await SecureStore.getItemAsync(
          USER_KEY
        );

  if (!value) return null;

  try {
    const user = JSON.parse(value);

    if (
      typeof user?.id !== "string" ||
      typeof user?.name !== "string" ||
      typeof user?.email !== "string"
    ) {
      return null;
    }

    return user as StoredUser;
  } catch {
    return null;
  }
}

// ==========================================
// REMOVE SESSION
// ==========================================

export async function removeToken() {
  if (Platform.OS === "web") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);

    return;
  }

  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),

    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}

// ==========================================
// SAVE COMPLETE SESSION
// ==========================================

export async function saveSession(
  token: string,
  user: StoredUser
) {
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

  try {
    await saveUser(user);

    await saveToken(token);
  } catch (error) {
    await removeToken().catch(() => {});

    throw error;
  }
}