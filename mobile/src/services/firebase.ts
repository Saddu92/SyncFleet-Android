import { createContext } from "react";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signOut,
} from "@react-native-firebase/auth";

import {
  GoogleSignin,
  isSuccessResponse,
} from "@react-native-google-signin/google-signin";

// ==========================================
// FIREBASE AUTH
// ==========================================

export const auth = getAuth();

// ==========================================
// SESSION CONTEXT
// ==========================================

export const SessionReady =
  createContext<() => void>(() => {});

// ==========================================
// BUILD VARIANT
// ==========================================

const isBeta =
  process.env.EXPO_PUBLIC_APP_VARIANT === "beta";

// ==========================================
// GOOGLE CONFIGURATION
// ==========================================

const webClientId = isBeta
  ? process.env.EXPO_PUBLIC_GOOGLE_BETA_WEB_CLIENT_ID?.trim()
  : process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();

if (webClientId) {
  GoogleSignin.configure({
    webClientId,
  });
}

// ==========================================
// GOOGLE SIGN IN
// ==========================================

export async function googleLogin() {
  if (!webClientId) {
    throw Object.assign(
      new Error("Google Web Client ID missing."),
      {
        code: "google/missing-client-id",
      }
    );
  }

  await GoogleSignin.hasPlayServices({
    showPlayServicesUpdateDialog: true,
  });

  const result = await GoogleSignin.signIn();

  if (!isSuccessResponse(result)) {
    return;
  }

  const idToken = result.data.idToken;

  if (!idToken) {
    throw Object.assign(
      new Error("Google ID token unavailable."),
      {
        code: "google/missing-id-token",
      }
    );
  }

  const credential =
    GoogleAuthProvider.credential(idToken);

  await signInWithCredential(
    auth,
    credential
  );
}

// ==========================================
// FIREBASE LOGOUT
// ==========================================

export async function endFirebaseSession() {
  await signOut(auth);

  if (!webClientId) return;

  try {
    await GoogleSignin.signOut();
  } catch (error) {
    if (__DEV__) {
      console.warn(
        "Google sign-out cleanup failed",
        error
      );
    }
  }
}