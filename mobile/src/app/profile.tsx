import {
  useCallback,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  router,
  Stack,
  useFocusEffect,
  
} from "expo-router";

import { Ionicons } from "@expo/vector-icons";

import Constants from "expo-constants";

import { SafeAreaView } from
  "react-native-safe-area-context";

import { colors } from "../components/FormUI";

import { getProfile } from "../services/auth";

import {
  getUser,
  saveUser,
  type StoredUser,
} from "../services/storage";

import { getMyRooms } from "../services/room";

import { logoutUser } from "../services/logout";
import { useClerk } from "@clerk/expo";

// ==========================================
// PROFILE SCREEN
// ==========================================

export default function ProfileScreen() {
 

  // ==========================================
  // PROFILE STATE
  // ==========================================

  const [user, setUser] =
    useState<StoredUser | null>(null);

  const [tripCount, setTripCount] =
    useState<number | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [loggingOut, setLoggingOut] =
    useState(false);

  const [errorMessage, setErrorMessage] =
    useState("");

  const requestRef = useRef(0);

  const logoutRef = useRef(false);
  const { signOut } = useClerk();

  // ==========================================
  // LOAD PROFILE
  // ==========================================

  const loadProfile = useCallback(
    async (refresh = false) => {
      if (logoutRef.current) return;

      const requestId = ++requestRef.current;

      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setErrorMessage("");

      try {
        // Load locally saved user first

        const cachedUser = await getUser();

        if (
          requestId !== requestRef.current ||
          logoutRef.current
        ) {
          return;
        }

        if (cachedUser) {
          setUser(cachedUser);

          setLoading(false);
        }

        // Fetch latest profile and trip information

        const [profileResult, roomsResult] =
          await Promise.allSettled([
            getProfile(),
            getMyRooms(),
          ]);

        if (
          requestId !== requestRef.current ||
          logoutRef.current
        ) {
          return;
        }

        // ==========================================
        // TRIP STATISTICS
        // ==========================================

        if (roomsResult.status === "fulfilled") {
          const rooms = roomsResult.value.rooms;

          setTripCount(
            Array.isArray(rooms)
              ? rooms.length
              : null
          );
        } else {
          setTripCount(null);
        }

        // ==========================================
        // PROFILE INFORMATION
        // ==========================================

        if (
          profileResult.status === "fulfilled"
        ) {
          const latestUser =
            profileResult.value;

          if (
            requestId !== requestRef.current ||
            logoutRef.current
          ) {
            return;
          }

          setUser(latestUser);

          // Update locally stored profile

          await saveUser(latestUser);
        } else {
          setErrorMessage(
            cachedUser
              ? "Showing saved profile. Could not refresh."
              : "Unable to load your profile."
          );
        }
      } catch (error) {
        if (
          requestId === requestRef.current &&
          !logoutRef.current
        ) {
          setErrorMessage(
            "Unable to refresh your profile."
          );
        }

        if (__DEV__) {
          console.error(
            "Profile loading failed:",
            error
          );
        }
      } finally {
        if (
          requestId === requestRef.current &&
          !logoutRef.current
        ) {
          setLoading(false);

          setRefreshing(false);
        }
      }
    },
    []
  );

  // ==========================================
  // REFRESH WHEN SCREEN OPENS
  // ==========================================

  useFocusEffect(
    useCallback(() => {
      void loadProfile();

      return () => {
        // Ignore outdated API responses

        requestRef.current++;
      };
    }, [loadProfile])
  );

  // ==========================================
  // BACK NAVIGATION
  // ==========================================

  function goBack() {
    if (logoutRef.current) return;

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/home");
    }
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function handleLogout() {
  if (logoutRef.current) return;

  logoutRef.current = true;

  requestRef.current++;

  setLoggingOut(true);

  try {
    const result = await logoutUser();

    if (!result.trackingStopped) {
      Alert.alert(
        "Location warning",
        "Background tracking could not be stopped completely."
      );
    }

    // Logout from Clerk

    await signOut();

    console.log("✅ Logout successful");

    // Protected routes automatically
    // return the user to login
  } catch (error) {
    logoutRef.current = false;

    setLoggingOut(false);

    setLoading(false);

    setRefreshing(false);

    console.error("Logout failed:", error);

    Alert.alert(
      "Logout failed",
      "Please try again."
    );
  }
}

  // ==========================================
  // LOGOUT CONFIRMATION
  // ==========================================

  function confirmLogout() {
    if (logoutRef.current) return;

    Alert.alert(
      "Log out?",
      "You will need to sign in again to access your trips.",

      [
        {
          text: "Cancel",
          style: "cancel",
        },

        {
          text: "Log out",
          style: "destructive",

          onPress: () => {
            void handleLogout();
          },
        },
      ]
    );
  }

  // ==========================================
  // USER INITIALS
  // ==========================================

  const initials = user?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();

  // ==========================================
  // APPLICATION VERSION
  // ==========================================

  const version =
    Constants.expoConfig?.version ?? "1.0.0";

  // ==========================================
  // ACCOUNT CREATION DATE
  // ==========================================

  const createdDate = user?.createdAt
    ? new Date(user.createdAt)
    : null;

  const memberSince =
    createdDate &&
    Number.isFinite(createdDate.getTime())
      ? createdDate.toLocaleDateString(
          "en-IN",
          {
            month: "short",
            year: "numeric",
          }
        )
      : null;

  // ==========================================
  // USER INTERFACE
  // ==========================================

  return (
    <SafeAreaView style={styles.screen}>
      {/* HIDE DEFAULT HEADER */}

      <Stack.Screen
        options={{
          headerShown: false,
          gestureEnabled: !loggingOut,
        }}
      />

      {/* ====================================== */}
      {/* HEADER */}
      {/* ====================================== */}

      <View style={styles.header}>
        <Pressable
          disabled={loggingOut}
          accessibilityLabel="Go back"
          accessibilityRole="button"
          onPress={goBack}
          style={({ pressed }) => [
            styles.backButton,

            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name="arrow-back"
            size={23}
            color={colors.heading}
          />
        </Pressable>

        <Text style={styles.headerTitle}>
          My profile
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      {/* ====================================== */}
      {/* SCROLL CONTENT */}
      {/* ====================================== */}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            enabled={!loggingOut}
            onRefresh={() => loadProfile(true)}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* LOADING */}

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator
              size="large"
              color={colors.primary}
            />

            <Text style={styles.loadingText}>
              Loading your profile...
            </Text>
          </View>
        ) : (
          <>
            {/* ================================== */}
            {/* PROFILE CARD */}
            {/* ================================== */}

            <View style={styles.profileCard}>
              {/* DECORATIVE BACKGROUND ICON */}

              <View
                pointerEvents="none"
                style={styles.decorativeIcon}
              >
                <Ionicons
                  name="navigate"
                  size={180}
                  color="rgba(255,255,255,0.06)"
                />
              </View>

              {/* USER AVATAR */}

              <View style={styles.avatar}>
                {initials ? (
                  <Text style={styles.initials}>
                    {initials}
                  </Text>
                ) : (
                  <Ionicons
                    name="person-outline"
                    size={42}
                    color={colors.primary}
                  />
                )}
              </View>

              {/* USER NAME */}

              <Text
                style={styles.name}
                numberOfLines={2}
              >
                {user?.name || "SyncFleet member"}
              </Text>

              {/* USER EMAIL */}

              <Text
                style={styles.email}
                selectable
              >
                {user?.email || "Email unavailable"}
              </Text>

              <View style={styles.divider} />

              {/* ACCOUNT STATISTICS */}

              <View style={styles.stats}>
                {/* TOTAL TRIPS */}

                <View style={styles.statItem}>
                  <Text style={styles.statValue}>
                    {tripCount ?? "—"}
                  </Text>

                  <Text style={styles.statLabel}>
                    My trips
                  </Text>
                </View>

                {/* ACCOUNT CREATION DATE */}

                {memberSince && (
                  <>
                    <View
                      style={styles.verticalDivider}
                    />

                    <View style={styles.statItem}>
                      <Text style={styles.statValue}>
                        {memberSince}
                      </Text>

                      <Text style={styles.statLabel}>
                        Member since
                      </Text>
                    </View>
                  </>
                )}
              </View>
            </View>

            {/* ================================== */}
            {/* NETWORK ERROR */}
            {/* ================================== */}

            {!!errorMessage && (
              <Pressable
                disabled={loggingOut}
                onPress={() => loadProfile(true)}
                accessibilityRole="button"
                accessibilityLabel="Retry loading profile"
                style={styles.warning}
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={21}
                  color="#B45309"
                />

                <Text style={styles.warningText}>
                  {errorMessage} Tap to retry.
                </Text>

                <Ionicons
                  name="refresh-outline"
                  size={19}
                  color="#B45309"
                />
              </Pressable>
            )}

            {/* ================================== */}
            {/* ACCOUNT INFORMATION */}
            {/* ================================== */}

            <Text style={styles.sectionTitle}>
              Account information
            </Text>

            <View style={styles.card}>
              {/* FULL NAME */}

              <View style={styles.row}>
                <View style={styles.iconBox}>
                  <Ionicons
                    name="person-outline"
                    size={21}
                    color={colors.primary}
                  />
                </View>

                <View style={styles.rowBody}>
                  <Text style={styles.label}>
                    Full name
                  </Text>

                  <Text style={styles.value}>
                    {user?.name || "Unavailable"}
                  </Text>
                </View>
              </View>

              <View style={styles.rowDivider} />

              {/* EMAIL ADDRESS */}

              <View style={styles.row}>
                <View style={styles.iconBox}>
                  <Ionicons
                    name="mail-outline"
                    size={21}
                    color={colors.primary}
                  />
                </View>

                <View style={styles.rowBody}>
                  <Text style={styles.label}>
                    Email address
                  </Text>

                  <Text
                    style={styles.value}
                    selectable
                  >
                    {user?.email || "Unavailable"}
                  </Text>
                </View>
              </View>
            </View>

            {/* ================================== */}
            {/* APPLICATION INFORMATION */}
            {/* ================================== */}

            <Text style={styles.sectionTitle}>
              About
            </Text>

            <View style={styles.card}>
              <View style={styles.row}>
                <View style={styles.iconBox}>
                  <Ionicons
                    name="navigate"
                    size={22}
                    color={colors.primary}
                  />
                </View>

                <View style={styles.rowBody}>
                  <Text style={styles.value}>
                    SyncFleet
                  </Text>

                  <Text style={styles.appTagline}>
                    Keep your group together.
                  </Text>
                </View>

                <View style={styles.versionBadge}>
                  <Text style={styles.version}>
                    v{version}
                  </Text>
                </View>
              </View>
            </View>
          </>
        )}

        {/* ====================================== */}
        {/* LOGOUT BUTTON */}
        {/* ====================================== */}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log out"
          disabled={loggingOut}
          onPress={confirmLogout}
          style={({ pressed }) => [
            styles.logoutButton,

            pressed && styles.pressed,

            loggingOut && {
              opacity: 0.7,
            },
          ]}
        >
          {loggingOut ? (
            <>
              <ActivityIndicator
                size="small"
                color="#DC2626"
              />

              <Text style={styles.logoutText}>
                Logging out...
              </Text>
            </>
          ) : (
            <>
              <Ionicons
                name="log-out-outline"
                size={23}
                color="#DC2626"
              />

              <Text style={styles.logoutText}>
                Log out
              </Text>
            </>
          )}
        </Pressable>

        {/* FOOTER */}

        <Text style={styles.footer}>
          SyncFleet · Travel together
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // ==========================================
  // HEADER
  // ==========================================

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },

  backButton: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: colors.heading,
    letterSpacing: -0.4,
  },

  headerSpacer: {
    width: 46,
  },

  container: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },

  pressed: {
    opacity: 0.75,
  },

  // ==========================================
  // LOADING
  // ==========================================

  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 50,
    gap: 14,
  },

  loadingText: {
    fontSize: 14,
    color: colors.muted,
  },

  // ==========================================
  // PROFILE CARD
  // ==========================================

  profileCard: {
    backgroundColor: colors.primary,
    padding: 24,
    borderRadius: 26,
    alignItems: "center",
    overflow: "hidden",
  },

  decorativeIcon: {
    position: "absolute",
    top: -20,
    right: -25,
    transform: [
      {
        rotate: "-12deg",
      },
    ],
  },

  avatar: {
    height: 88,
    width: 88,
    borderRadius: 44,
    backgroundColor: "#ECFDF5",
    borderWidth: 3,
    borderColor: "#A7F3D0",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  initials: {
    color: colors.primaryDark,
    fontWeight: "900",
    fontSize: 32,
    letterSpacing: 1,
  },

  name: {
    fontSize: 23,
    fontWeight: "800",
    color: "#FFFFFF",
    textAlign: "center",
    letterSpacing: -0.4,
  },

  email: {
    fontSize: 14,
    color: "#D1FAE5",
    marginTop: 7,
    textAlign: "center",
  },

  divider: {
    height: 1,
    width: "100%",
    backgroundColor: "rgba(255,255,255,0.2)",
    marginVertical: 22,
  },

  // ==========================================
  // PROFILE STATISTICS
  // ==========================================

  stats: {
    flexDirection: "row",
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },

  statItem: {
    flex: 1,
    alignItems: "center",
  },

  statValue: {
    fontSize: 19,
    fontWeight: "800",
    color: "#FFFFFF",
    textAlign: "center",
  },

  statLabel: {
    fontSize: 13,
    color: "#D1FAE5",
    marginTop: 5,
  },

  verticalDivider: {
    width: 1,
    height: 38,
    backgroundColor: "rgba(255,255,255,0.3)",
  },

  // ==========================================
  // SECTION HEADER
  // ==========================================

  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.heading,
    marginTop: 26,
    marginBottom: 14,
    letterSpacing: -0.3,
  },

  // ==========================================
  // ACCOUNT INFORMATION CARD
  // ==========================================

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 16,

    elevation: 2,

    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 8,

    shadowOffset: {
      width: 0,
      height: 3,
    },
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 17,
    gap: 14,
  },

  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },

  rowBody: {
    flex: 1,
    minWidth: 0,
  },

  label: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 4,
  },

  value: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.heading,
    lineHeight: 21,
  },

  rowDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },

  // ==========================================
  // APPLICATION INFORMATION
  // ==========================================

  appTagline: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 4,
  },

  versionBadge: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },

  version: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: "700",
  },

  // ==========================================
  // ERROR MESSAGE
  // ==========================================

  warning: {
    marginTop: 15,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#FEF3C7",
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },

  warningText: {
    flex: 1,
    color: "#92400E",
    fontSize: 13,
    lineHeight: 19,
  },

  // ==========================================
  // LOGOUT BUTTON
  // ==========================================

  logoutButton: {
    minHeight: 56,
    marginTop: 28,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 16,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },

  logoutText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#DC2626",
  },

  // ==========================================
  // FOOTER
  // ==========================================

  footer: {
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 13,
    marginTop: 24,
  },
});