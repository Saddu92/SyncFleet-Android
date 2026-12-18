import { useEffect, useState } from "react";

import {
  ActivityIndicator,
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import { router } from "expo-router";

import {
  useAuth,
  useClerk,
} from "@clerk/expo";

import {
  AuthView,
  useAuthViewState,
} from "@clerk/expo/native-components";

import { Ionicons } from "@expo/vector-icons";

import axios from "axios";

import { API_URL } from "../constants/config";

import { saveSession } from "../services/storage";

export default function LoginScreen() {
  const { getToken, isSignedIn } = useAuth();

  const { signOut } = useClerk();

  const { isLoaded, isAuthFlowComplete } =
    useAuthViewState();

  const [error, setError] = useState("");

  const [retry, setRetry] = useState(0);

  // ==========================================
  // CONNECT CLERK WITH SYNCFLEET
  // ==========================================

  useEffect(() => {
    if (
      !isLoaded ||
      !isSignedIn ||
      !isAuthFlowComplete
    ) {
      return;
    }

    let active = true;

    async function syncAccount() {
      try {
        setError("");

        const clerkToken = await getToken();

        if (!clerkToken) {
          throw new Error("Session unavailable");
        }

        const response = await axios.post(
          `${API_URL.replace(/\/$/, "")}/auth/clerk-sync`,

          {},

          {
            headers: {
              Authorization: `Bearer ${clerkToken}`,
            },

            timeout: 15000,
          }
        );

        if (!active) return;

        const { token, user } = response.data;

        await saveSession(token, user);

        if (!active) return;

        router.replace("/home");
      } catch (err: unknown) {
        if (!active) return;

        setError(
          axios.isAxiosError(err)
            ? err.response?.data?.message ||
                "Unable to connect to SyncFleet."
            : "Unable to start your session."
        );
      }
    }

    void syncAccount();

    return () => {
      active = false;
    };
  }, [
    isLoaded,
    isSignedIn,
    isAuthFlowComplete,
    getToken,
    retry,
  ]);

  // ==========================================
  // LOADING
  // ==========================================

  if (!isLoaded) {
    return (
      <View style={styles.container}>
        <ActivityIndicator
          size="large"
          color="#047857"
        />
      </View>
    );
  }

  // ==========================================
  // CLERK AUTHENTICATION
  // ==========================================

  if (!isAuthFlowComplete || !isSignedIn) {
    return <AuthView isDismissible={false} />;
  }

  // ==========================================
  // SYNCING ACCOUNT
  // ==========================================

  return (
    <View style={styles.container}>
      <View style={styles.logoBox}>
        <Ionicons
          name="navigate"
          size={40}
          color="#FFFFFF"
        />
      </View>

      <Text style={styles.logo}>
        Sync
        <Text style={{ color: "#047857" }}>
          Fleet
        </Text>
      </Text>

      <Text style={styles.subtitle}>
        Keep your group together.
      </Text>

      {error ? (
        <>
          <Text style={styles.error}>
            {error}
          </Text>

          <Pressable
            style={styles.button}
            onPress={() => {
              setError("");
              setRetry((old) => old + 1);
            }}
          >
            <Text style={styles.buttonText}>
              Try again
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void signOut()}
          >
            <Text style={styles.logout}>
              Use another account
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator
            size="large"
            color="#047857"
          />

          <Text style={styles.loadingText}>
            Preparing your trips...
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },

  logoBox: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: "#047857",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  logo: {
    fontSize: 36,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: -1,
  },

  subtitle: {
    fontSize: 15,
    color: "#64748B",
    marginTop: 6,
    marginBottom: 32,
  },

  loadingText: {
    marginTop: 14,
    color: "#64748B",
    fontSize: 14,
  },

  error: {
    color: "#DC2626",
    textAlign: "center",
    marginBottom: 20,
  },

  button: {
    backgroundColor: "#047857",
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 14,
  },

  buttonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 16,
  },

  logout: {
    color: "#047857",
    marginTop: 20,
    fontWeight: "600",
  },
});