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
// GOOGLE SIGN IN
// ==========================================

export async function googleLogin() {
  const webClientId =
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  if (!webClientId) {
    throw new Error(
      "Google Web Client ID missing."
    );
  }

  GoogleSignin.configure({
    webClientId,
  });

  await GoogleSignin.hasPlayServices({
    showPlayServicesUpdateDialog: true,
  });

  const result =
    await GoogleSignin.signIn();

  if (!isSuccessResponse(result)) {
    return;
  }

  const idToken = result.data.idToken;

  if (!idToken) {
    throw new Error(
      "Google ID token unavailable."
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

  try {
    GoogleSignin.configure({
      webClientId:
        process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    });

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