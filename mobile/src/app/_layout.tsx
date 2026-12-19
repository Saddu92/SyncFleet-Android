import {
  useState,
  useEffect,
  useCallback,
} from "react";

import { Stack } from "expo-router";

import {
  onAuthStateChanged,
} from "@react-native-firebase/auth";

import {
  auth,
  SessionReady,
} from "../services/firebase";

import "../services/backgroundLocation";

import SyncToast from "../components/SyncToast";

// ==========================================
// ROOT LAYOUT
// ==========================================

export default function RootLayout() {
  const [sessionUid, setSessionUid] =
    useState<string | null>(null);

  // Listen for logout and account changes

  useEffect(() => {
    const unsubscribe =
      onAuthStateChanged(auth, (user) => {
        setSessionUid((previous) =>
          previous === user?.uid
            ? previous
            : null
        );
      });

    return unsubscribe;
  }, []);

  // Enable protected screens after backend sync

  const markSessionReady = useCallback(() => {
    const user = auth.currentUser;

    if (user?.emailVerified) {
      setSessionUid(user.uid);
    }
  }, []);

  const signedIn = !!sessionUid;

  return (
    <SessionReady.Provider
      value={markSessionReady}
    >
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="index" />

          <Stack.Screen name="register" />
        </Stack.Protected>

        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="home" />

          <Stack.Screen name="create-trip" />

          <Stack.Screen name="join-trip" />

          <Stack.Screen name="trip/[code]" />

          <Stack.Screen name="trip/[code]/map" />

          <Stack.Screen name="profile" />
        </Stack.Protected>
      </Stack>

      <SyncToast />
    </SessionReady.Provider>
  );
}