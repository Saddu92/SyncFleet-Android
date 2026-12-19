import {
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
   Image,
  ActivityIndicator,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useLocalSearchParams } from "expo-router";

import axios from "axios";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  onAuthStateChanged,
  reload,
  getIdToken,
type FirebaseAuthTypes,
} from "@react-native-firebase/auth";

import {
  auth,
  googleLogin,
  SessionReady,
} from "../services/firebase";

import {
  syncFirebaseAccount,
} from "../services/auth";

import { logoutUser } from "../services/logout";

import { saveSession } from "../services/storage";

import {
  waitForServer,
} from "../services/serverWakeup";

import {
  showSuccess,
  notify,
} from "../services/toast";

import GlobalLoader from "../components/GlobalLoader";
type User = FirebaseAuthTypes.User;

type Mode = "login" | "signup" | "reset";

// ==========================================
// LOGIN SCREEN
// ==========================================

export default function LoginScreen() {
  const params = useLocalSearchParams<{
    mode?: string;
  }>();

  const sessionReady = useContext(SessionReady);

  const [mode, setMode] = useState<Mode>(
    params.mode === "signup"
      ? "signup"
      : "login"
  );

  const [user, setUser] =
    useState<User | null | undefined>(undefined);

  const [email, setEmail] = useState("");

  const [password, setPassword] =
    useState("");

  const [name, setName] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [retry, setRetry] = useState(0);

  const [status, setStatus] =
    useState("Starting SyncFleet...");

  const freshLogin = useRef(false);

  const verified = user?.emailVerified === true;

  const signup = mode === "signup";

  const reset = mode === "reset";

  // ==========================================
  // FIREBASE AUTH LISTENER
  // ==========================================

  useEffect(() => {
    const unsubscribe =
      onAuthStateChanged(auth, (currentUser) => {
        if (!currentUser) {
          freshLogin.current = true;
        }

        setUser(currentUser);
      });

    return unsubscribe;
  }, []);

  // ==========================================
  // SYNC WITH BACKEND
  // ==========================================

  useEffect(() => {
    if (!user || !verified) {
      return;
    }

    const controller = new AbortController();

    const { signal } = controller;

    async function syncAccount(
      currentUser: User
    ) {
      try {
        setError("");

        setStatus("Connecting to SyncFleet...");

        await waitForServer(
          signal,
          setStatus
        );

        if (signal.aborted) return;

        setStatus("Preparing your trips...");

        const firebaseToken =
          await getIdToken(currentUser, true);

        if (signal.aborted) return;

        const data = await syncFirebaseAccount(
          firebaseToken,
          signal
        );

        if (
          signal.aborted ||
          auth.currentUser?.uid !== currentUser.uid
        ) {
          return;
        }

        await saveSession(
          data.token,
          data.user
        );

        if (
          signal.aborted ||
          auth.currentUser?.uid !== currentUser.uid
        ) {
          return;
        }

        sessionReady();

        if (freshLogin.current) {
          freshLogin.current = false;

          notify.loginSuccess();
        }
      } catch (err: unknown) {
        if (signal.aborted) return;

        if (__DEV__) {
          console.log(
            "Authentication sync failed",
            axios.isAxiosError(err)
              ? err.response?.status
              : "Session error"
          );
        }

        const message =
          axios.isAxiosError(err)
            ? err.response?.data?.message ||
              "Unable to connect to SyncFleet."
            : "Unable to start your session.";

        setError(message);
      }
    }

    void syncAccount(user);

    return () => controller.abort();
  }, [
    user,
    verified,
    retry,
    sessionReady,
  ]);

  // ==========================================
  // HANDLE FIREBASE ERRORS
  // ==========================================

  async function run(
    action: () => Promise<void>
  ) {
    if (busy) return;

    try {
      setBusy(true);

      setError("");

      await action();
    } catch (err: unknown) {
      const failure = err as { code?: string | number; message?: string };
      const code = String(failure?.code ?? "unknown");
      const google = action === googleLogin;
      const developerError = google && (
        code === "10" || code === "DEVELOPER_ERROR" ||
        /DEVELOPER_ERROR/.test(failure?.message ?? "")
      );

      if (__DEV__) {
        console.warn(
          `[Login] ${google ? "Google" : "Firebase"} (${code}) ${failure?.message ?? ""}`
        );
      }

      if (developerError) {
        setError("Google sign-in configuration error (DEVELOPER_ERROR). Check the Android signing SHA-1 and OAuth client.");
        return;
      }

      switch (code) {
        case "google/missing-client-id":
        case "google/missing-id-token":
          setError("Google sign-in configuration is incomplete.");
          break;
        case "auth/operation-not-allowed":
          setError("This sign-in method is disabled in Firebase.");
          break;
        case "auth/user-disabled":
          setError("This account has been disabled.");
          break;
        case "auth/invalid-email":
          setError("Enter a valid email address.");
          break;

        case "auth/weak-password":
          setError("Choose a stronger password.");
          break;

        case "auth/email-already-in-use":
          setError(
            "Email already registered. Try signing in."
          );
          break;

        case "auth/invalid-credential":
        case "auth/wrong-password":
        case "auth/user-not-found":
          setError(google ? "Firebase rejected the Google credential." : "Invalid email or password.");
          break;

        case "auth/network-request-failed":
          setError("Check your internet connection.");
          break;

        case "auth/too-many-requests":
          setError(
            "Too many attempts. Please try later."
          );
          break;

        default:
          setError(
            `Unable to complete this action. Try again. (${code})`
          );
      }
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // LOGIN / REGISTER / RESET
  // ==========================================

  async function submit() {
    const address = email.trim();

    if (!address) {
      setError("Enter your email address.");
      return;
    }

    if (reset) {
      try {
        await sendPasswordResetEmail(
          auth,
          address
        );
      } catch (err) {
        if (
          (err as { code?: string }).code !==
          "auth/user-not-found"
        ) {
          throw err;
        }
      }

      showSuccess(
        "Check your inbox",
        "If eligible, a password reset link will arrive shortly."
      );

      changeMode("login");

      return;
    }

    if (!password) {
      setError("Enter your password.");
      return;
    }

    if (signup) {
      if (!name.trim()) {
        setError("Enter your full name.");
        return;
      }

      if (password.length < 6) {
        setError(
          "Password must contain at least 6 characters."
        );

        return;
      }

      const result =
        await createUserWithEmailAndPassword(
          auth,
          address,
          password
        );

      setPassword("");

      await updateProfile(result.user, {
        displayName: name.trim(),
      });

      await sendEmailVerification(
        result.user
      );

      showSuccess(
        "Verification email sent",
        "Check your inbox to activate your account."
      );

      return;
    }

    await signInWithEmailAndPassword(
      auth,
      address,
      password
    );

    setPassword("");
  }

  // ==========================================
  // CHANGE AUTH MODE
  // ==========================================

  function changeMode(next: Mode) {
    setMode(next);

    setError("");

    setPassword("");

    setShowPassword(false);
  }

  async function switchAccount() {
    const result = await logoutUser();

    changeMode("login");

    if (!result.trackingStopped) {
      setError(
        "Signed out. Please check location tracking in phone settings."
      );
    }
  }

  // ==========================================
  // REUSABLE BUTTON
  // ==========================================

  function button(
    title: string,
    action: () => void,
    primary = false
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={action}
        style={({ pressed }) => [
          styles.button,

          primary
            ? styles.primaryButton
            : styles.secondaryButton,

          (pressed || busy) && {
            opacity: 0.65,
          },
        ]}
      >
        {busy && primary ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text
            style={[
              styles.buttonText,
              {
                color: primary
                  ? "#FFFFFF"
                  : "#047857",
              },
            ]}
          >
            {title}
          </Text>
        )}
      </Pressable>
    );
  }

  // ==========================================
  // LOADING
  // ==========================================

  if (
    user === undefined ||
    (verified && !error)
  ) {
    return (
      <GlobalLoader
        fullScreen
        size={160}
        message={status}
      />
    );
  }

  // ==========================================
  // AUTH UI
  // ==========================================

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.container}
    >
     <Image
  source={require("../../assets/images/syncfleet-icon.png")}
  style={{
    width: 80,
    height: 80,
    borderRadius: 24,
    marginBottom: 14,
    alignSelf: "center",
  }}
  resizeMode="contain"
/>
      <Text style={styles.logo}>
        Sync
        <Text style={{ color: "#047857" }}>
          Fleet
        </Text>
      </Text>

      <Text style={styles.subtitle}>
        Keep your group together.
      </Text>

      <View style={styles.card}>
        {user ? (
          <>
            {!verified ? (
              <>
                <Text style={styles.heading}>
                  Verify your email
                </Text>

                <Text style={styles.description}>
                  Open the verification link sent to
                  {" "}{user.email}, then return here.
                </Text>

                {button(
                  "I've verified my email",
                  () =>
                    void run(async () => {
                      await reload(user);

                      const refreshed =
                        auth.currentUser;

                      if (!refreshed?.emailVerified) {
                        setError(
                          "Email is still unverified."
                        );

                        return;
                      }

                      setUser(refreshed);

                      setRetry((old) => old + 1);
                    }),
                  true
                )}

                {button(
                  "Resend verification email",
                  () =>
                    void run(async () => {
                      await sendEmailVerification(
                        user
                      );

                      showSuccess(
                        "Verification email sent"
                      );
                    })
                )}
              </>
            ) : (
              <>
                <Text style={styles.heading}>
                  Connection failed
                </Text>

                {button(
                  "Try again",
                  () => {
                    setError("");

                    setRetry((old) => old + 1);
                  },
                  true
                )}
              </>
            )}

            {!!error && (
              <Text style={styles.error}>
                {error}
              </Text>
            )}

            {button(
              "Use another account",
              () => void run(switchAccount)
            )}
          </>
        ) : (
          <>
            <Text style={styles.heading}>
              {signup
                ? "Create your account"
                : reset
                  ? "Forgot password?"
                  : "Welcome back"}
            </Text>

            <Text style={styles.description}>
              {signup
                ? "Start travelling together."
                : reset
                  ? "Enter your email to receive a reset link."
                  : "Sign in to continue your journey."}
            </Text>

            {signup && (
              <TextInput
                style={styles.input}
                placeholder="Full name"
                placeholderTextColor="#94A3B8"
                value={name}
                onChangeText={setName}
                editable={!busy}
                maxLength={80}
                autoCapitalize="words"
              />
            )}

            <TextInput
              style={styles.input}
              placeholder="Email address"
              placeholderTextColor="#94A3B8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              value={email}
              onChangeText={setEmail}
              editable={!busy}
            />

            {!reset && (
              <View style={styles.passwordBox}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={password}
                  onChangeText={setPassword}
                  editable={!busy}
                />

                <Pressable
                  accessibilityLabel={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  hitSlop={12}
                  onPress={() =>
                    setShowPassword(
                      (old) => !old
                    )
                  }
                >
                  <Ionicons
                    name={
                      showPassword
                        ? "eye-off-outline"
                        : "eye-outline"
                    }
                    size={22}
                    color="#64748B"
                  />
                </Pressable>
              </View>
            )}

            {!signup && !reset && (
              <Pressable
                disabled={busy}
                onPress={() => changeMode("reset")}
              >
                <Text style={styles.forgot}>
                  Forgot password?
                </Text>
              </Pressable>
            )}

            {!!error && (
              <Text style={styles.error}>
                {error}
              </Text>
            )}

            {button(
              signup
                ? "Create account"
                : reset
                  ? "Send reset link"
                  : "Sign in",
              () => void run(submit),
              true
            )}

            {!reset && (
              <>
                <View style={styles.divider}>
                  <View style={styles.line} />

                  <Text style={styles.or}>
                    OR
                  </Text>

                  <View style={styles.line} />
                </View>

                <Pressable
                  disabled={busy}
                  style={styles.googleButton}
                  onPress={() =>
                    void run(googleLogin)
                  }
                >
                 <Image
  source={require("../../assets/images/google-logo.png")}
  style={{
    width: 22,
    height: 22,
  }}
  resizeMode="contain"
/>

                  <Text style={styles.googleText}>
                    Continue with Google
                  </Text>
                </Pressable>
              </>
            )}

            {button(
              signup
                ? "Already have an account? Sign in"
                : reset
                  ? "Back to sign in"
                  : "New here? Create an account",
              () =>
                changeMode(
                  signup || reset
                    ? "login"
                    : "signup"
                )
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 22,
    paddingVertical: 50,
  },

  logoBox: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: "#047857",
    alignSelf: "center",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },

  logo: {
    fontSize: 36,
    fontWeight: "900",
    textAlign: "center",
    color: "#0F172A",
    letterSpacing: -1,
  },

  subtitle: {
    fontSize: 15,
    color: "#64748B",
    textAlign: "center",
    marginTop: 5,
    marginBottom: 30,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
  },

  heading: {
    fontSize: 24,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 6,
  },

  description: {
    fontSize: 14,
    color: "#64748B",
    lineHeight: 21,
    marginBottom: 24,
  },

  input: {
    minHeight: 54,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: 15,
    color: "#0F172A",
    marginBottom: 14,
  },

  passwordBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 16,
    minHeight: 54,
    marginBottom: 12,
  },

  passwordInput: {
    flex: 1,
    minHeight: 52,
    color: "#0F172A",
    fontSize: 15,
  },

  forgot: {
    color: "#047857",
    fontWeight: "700",
    textAlign: "right",
    marginBottom: 16,
  },

  button: {
    minHeight: 51,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
    paddingHorizontal: 8,
  },

  primaryButton: {
    backgroundColor: "#047857",
  },

  secondaryButton: {
    backgroundColor: "transparent",
  },

  buttonText: {
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },

  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 22,
    gap: 12,
  },

  line: {
    flex: 1,
    height: 1,
    backgroundColor: "#E2E8F0",
  },

  or: {
    fontSize: 12,
    fontWeight: "600",
    color: "#94A3B8",
  },

  googleButton: {
    minHeight: 54,
    borderRadius: 14,
    borderColor: "#CBD5E1",
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },

  googleText: {
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "600",
  },

  error: {
    fontSize: 14,
    color: "#DC2626",
    marginVertical: 12,
    textAlign: "center",
  },
});
