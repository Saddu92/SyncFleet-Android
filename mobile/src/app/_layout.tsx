import { Stack } from "expo-router";

import {
  ClerkProvider,
  useAuth,
} from "@clerk/expo";

import { tokenCache } from
  "@clerk/expo/token-cache";

import {
  ActivityIndicator,
  View,
} from "react-native";

import "../services/backgroundLocation";

// ==========================================
// AUTHENTICATED NAVIGATION
// ==========================================

function RootNavigator() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#F8FAFC",
        }}
      >
        <ActivityIndicator
          size="large"
          color="#047857"
        />
      </View>
    );
  }

  return (
    <Stack>
      {/* LOGIN AND ACCOUNT SYNC */}

      <Stack.Screen
        name="index"
        options={{ headerShown: false }}
      />

      <Stack.Screen
        name="register"
        options={{ headerShown: false }}
      />

      {/* PROTECTED SCREENS */}

      <Stack.Protected guard={!!isSignedIn}>
        <Stack.Screen
          name="home"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="create-trip"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="join-trip"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="trip/[code]"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="trip/[code]/map"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="profile"
          options={{ headerShown: false }}
        />
      </Stack.Protected>
    </Stack>
  );
}

// ==========================================
// ROOT LAYOUT
// ==========================================

export default function RootLayout() {
  const publishableKey =
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

  if (!publishableKey) {
    throw new Error(
      "Missing Clerk publishable key."
    );
  }

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      tokenCache={tokenCache}
    >
      <RootNavigator />
    </ClerkProvider>
  );
}