import {
  useCallback,
  useRef,
  useState,
  useEffect
} from "react";

import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  Pressable,
  View,
} from "react-native";

import {
  router,
  useNavigation,
} from "expo-router";

import { Ionicons } from "@expo/vector-icons";

import { SafeAreaView } from
  "react-native-safe-area-context";

import { getMyRooms } from "../services/room";

import { getUser } from "../services/storage";

import { colors } from "../components/FormUI";



import GlobalLoader from "../components/GlobalLoader";

import HomeEntry from "../components/HomeEntry";
// ==========================================
// TYPES
// ==========================================

type Trip = {
  _id: string;
  name: string;
  code: string;

  source: {
    displayName: string;
    lat: number;
    lon: number;
  };

  destination: {
    displayName: string;
    lat: number;
    lon: number;
  };
};

// ==========================================
// HOME SCREEN
// ==========================================

export default function HomeScreen() {
 
  
  const [trips, setTrips] =
    useState<Trip[]>([]);

  const [userName, setUserName] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [errorMessage, setErrorMessage] =
    useState("");

  const navigation = useNavigation();
  const pending = useRef<AbortController | null>(null);
  const loaded = useRef(false);

  const loadTrips = useCallback(async (isRefresh = false) => {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setLoading(!isRefresh && !loaded.current);
    setRefreshing(isRefresh || loaded.current);
    setErrorMessage("");

    const started = Date.now();
    if (__DEV__) console.log("[Trips] start", isRefresh ? "manual" : "auto");
    // Also bound time spent waiting for the async token interceptor.
    const timer = setTimeout(() => {
      if (pending.current !== request) return;
      pending.current = null;
      request.abort();
      setLoading(false);
      setRefreshing(false);
      setErrorMessage("Loading took too long. Please try again.");
      if (__DEV__) console.warn("[Trips] request timed out");
    }, 18000);

    try {
      const data = await getMyRooms(request.signal);
      if (pending.current !== request) return;
      const rooms = Array.isArray(data) ? data : data?.rooms;
      if (!Array.isArray(rooms)) throw new Error("Unexpected trips response");
      loaded.current = true;
      setTrips(rooms);
      if (__DEV__) console.log("[Trips] loaded", rooms.length, Date.now() - started, "ms");
    } catch (error: unknown) {
      if (pending.current !== request) return;
      const err = error as {code?: string; response?: {status?: number; data?: {message?: string}}};
      const message = err?.response?.data?.message;
      if (__DEV__) console.warn("[Trips] failed", err?.response?.status, err?.code);
      setErrorMessage(
        typeof message === "string" && message.trim()
          ? message
          : "Could not load your trips. Please try again."
      );
    } finally {
      clearTimeout(timer);
      if (pending.current === request) {
        pending.current = null;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = false;
    let generation = 0;
    function openHome() {
      if (active) return;
      active = true;
      const current = ++generation;
      void loadTrips();
      void getUser().then((user) => {
        if (active && current === generation) setUserName(user?.name?.trim() || "");
      }).catch(() => {
        if (active && current === generation) setUserName("");
      });
    }
    function closeHome() {
      active = false;
      const request = pending.current;
      pending.current = null;
      request?.abort();
    }

    const focus = navigation.addListener("focus", openHome);
    const blur = navigation.addListener("blur", closeHome);
    openHome();
    return () => {
      focus();
      blur();
      closeHome();
    };
  }, [navigation, loadTrips]);

  // USER INFORMATION
  // ==========================================

  const firstName =
    userName.split(/\s+/)[0] || "Traveller";

  const initials = userName
    ? userName
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join("")
        .toUpperCase()
    : "";

  // ==========================================
  // OPEN TRIP
  // ==========================================

  function openTrip(code: string) {
    router.push(`/trip/${code}`);
  }

  return (
  <View style={{ flex: 1 }}>
    <SafeAreaView style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTrips(true)}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* BRAND HEADER */}

        <View style={styles.header}>
          <View style={styles.brand}>
            <View style={styles.logoBox}>
              <Ionicons
                name="navigate"
                size={24}
                color="#FFFFFF"
              />
            </View>

            <Text style={styles.logo}>
              Sync
              <Text style={styles.logoGreen}>
                Fleet
              </Text>
            </Text>
          </View>

          {/* USER AVATAR */}

          <Pressable
  accessibilityRole="button"
  accessibilityLabel="Open profile"
  onPress={() => router.push("/profile")}
  style={({ pressed }) => [
    styles.avatar,
    pressed && { opacity: 0.7 },
  ]}
>
  {initials ? (
    <Text style={styles.avatarText}>
      {initials}
    </Text>
  ) : (
    <Ionicons
      name="person-outline"
      size={22}
      color={colors.primary}
    />
  )}
</Pressable>
        </View>

        {/* WELCOME SECTION */}

        <View style={styles.welcomeSection}>
          <Text
            style={styles.greeting}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            Hello, {firstName} 👋
          </Text>

          <Text style={styles.subtitle}>
            Where are we heading today?
          </Text>
        </View>

        {/* QUICK ACTIONS */}

        <View style={styles.actions}>
          {/* CREATE TRIP */}

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push("/create-trip")
            }
            style={({ pressed }) => [
              styles.actionCard,
              styles.createCard,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.actionTop}>
              <View style={styles.createIcon}>
                <Ionicons
                  name="add"
                  size={29}
                  color="#FFFFFF"
                />
              </View>

              <Ionicons
                name="arrow-forward"
                size={19}
                color="#A7F3D0"
              />
            </View>

            <Text style={styles.createTitle}>
              Create trip
            </Text>

            <Text style={styles.createSubtitle}>
              Plan a journey
            </Text>
          </Pressable>

          {/* JOIN TRIP */}

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push("/join-trip")
            }
            style={({ pressed }) => [
              styles.actionCard,
              styles.joinCard,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.actionTop}>
              <View style={styles.joinIcon}>
                <Ionicons
                  name="people-outline"
                  size={24}
                  color={colors.primary}
                />
              </View>

              <Ionicons
                name="arrow-forward"
                size={19}
                color={colors.primary}
              />
            </View>

            <Text style={styles.joinTitle}>
              Join trip
            </Text>

            <Text style={styles.joinSubtitle}>
              Use a trip code
            </Text>
          </Pressable>
        </View>

        {/* MY TRIPS HEADER */}

        <View style={styles.sectionHeader}>
          <View style={styles.sectionLeft}>
            <Text style={styles.sectionTitle}>
              My trips
            </Text>

            {!loading && (
              <View style={styles.countBadge}>
                <Text style={styles.countText}>
                  {trips.length}
                </Text>
              </View>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh trips"
            hitSlop={8}
            disabled={refreshing || loading}
            onPress={() => loadTrips(true)}
            style={styles.refreshButton}
          >
            {refreshing ? (
              <ActivityIndicator
                size="small"
                color={colors.primary}
              />
            ) : (
              <Ionicons
                name="refresh-outline"
                size={21}
                color={colors.primary}
              />
            )}
          </Pressable>
        </View>

        {/* LOADING */}

        {loading ? (
         <View style={styles.loadingBox}>
  <GlobalLoader
    size={140}
    message="Loading your trips..."
  />
</View>
        ) : errorMessage ? (
          /* ERROR STATE */

          <View style={styles.messageCard}>
            <View style={styles.errorIcon}>
              <Ionicons
                name="cloud-offline-outline"
                size={32}
                color="#DC2626"
              />
            </View>

            <Text style={styles.emptyTitle}>
              Unable to load trips
            </Text>

            <Text style={styles.emptyText}>
              {errorMessage}
            </Text>

            <Pressable
              onPress={() => loadTrips()}
              style={styles.retryButton}
            >
              <Ionicons
                name="refresh"
                size={17}
                color={colors.primary}
              />

              <Text style={styles.retryText}>
                Try again
              </Text>
            </Pressable>
          </View>
        ) : trips.length === 0 ? (
          /* EMPTY STATE */

          <View style={styles.messageCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="map-outline"
                size={36}
                color={colors.primary}
              />
            </View>

            <Text style={styles.emptyTitle}>
              Your next adventure awaits
            </Text>

            <Text style={styles.emptyText}>
              Create your first trip or join your
              friends using a trip code.
            </Text>

            <Pressable
              style={styles.emptyButton}
              onPress={() =>
                router.push("/create-trip")
              }
            >
              <Ionicons
                name="add"
                size={20}
                color="#FFFFFF"
              />

              <Text style={styles.emptyButtonText}>
                Create a trip
              </Text>
            </Pressable>
          </View>
        ) : (
          /* TRIP CARDS */

          trips.map((trip) => (
            <Pressable
              key={trip._id}
              accessibilityRole="button"
              accessibilityLabel={
                `Open ${trip.name || "trip"}`
              }
              onPress={() => openTrip(trip.code)}
              style={({ pressed }) => [
                styles.tripCard,
                pressed && styles.pressed,
              ]}
            >
              {/* TRIP TITLE */}

              <View style={styles.tripHeader}>
                <View style={styles.tripIcon}>
                  <Ionicons
                    name="map-outline"
                    size={22}
                    color={colors.primary}
                  />
                </View>

                <Text
                  style={styles.tripName}
                  numberOfLines={2}
                >
                  {trip.name || "Untitled trip"}
                </Text>

                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color="#94A3B8"
                />
              </View>

              {/* ROUTE INFORMATION */}

              <View style={styles.routeContainer}>
                {/* SOURCE */}

                <View style={styles.routeRow}>
                  <View style={styles.routeIndicator}>
                    <View style={styles.sourceDot}>
                      <View
                        style={styles.sourceCenter}
                      />
                    </View>

                    <View style={styles.routeLine} />
                  </View>

                  <View style={styles.locationBody}>
                    <Text style={styles.locationLabel}>
                      FROM
                    </Text>

                    <Text
                      style={styles.locationText}
                      numberOfLines={2}
                    >
                      {trip.source?.displayName ||
                        "Unknown starting point"}
                    </Text>
                  </View>
                </View>

                {/* DESTINATION */}

                <View style={styles.routeRow}>
                  <View style={styles.routeIndicator}>
                    <Ionicons
                      name="location"
                      size={21}
                      color={colors.primary}
                    />
                  </View>

                  <View style={styles.destinationBody}>
                    <Text style={styles.locationLabel}>
                      TO
                    </Text>

                    <Text
                      style={styles.locationText}
                      numberOfLines={2}
                    >
                      {trip.destination?.displayName ||
                        "Unknown destination"}
                    </Text>
                  </View>
                </View>
              </View>

              {/* TRIP FOOTER */}

              <View style={styles.tripFooter}>
                <View style={styles.codeBadge}>
                  <Ionicons
                    name="key-outline"
                    size={15}
                    color={colors.primary}
                  />

                  <Text style={styles.code}>
                    {trip.code}
                  </Text>
                </View>

                <View style={styles.viewTrip}>
                  <Text style={styles.viewTripText}>
                    View trip
                  </Text>

                  <Ionicons
                    name="arrow-forward"
                    size={16}
                    color={colors.primary}
                  />
                </View>
              </View>
            </Pressable>
          ))
        )}
        </ScrollView>
    </SafeAreaView>

    {/* HOME ENTRY ANIMATION */}

    <HomeEntry />

  </View>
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

  container: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 40,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },

  // HEADER

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  logoBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  logo: {
    fontSize: 26,
    fontWeight: "900",
    color: colors.heading,
    letterSpacing: -0.8,
  },

  logoGreen: {
    color: colors.primary,
  },

  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },

  avatarText: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.primaryDark,
  },

  // WELCOME

  welcomeSection: {
    marginTop: 32,
    marginBottom: 24,
  },

  greeting: {
    color: colors.heading,
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -0.8,
  },

  subtitle: {
    fontSize: 15,
    color: colors.muted,
    marginTop: 7,
  },

  // ACTION CARDS

  actions: {
    flexDirection: "row",
    gap: 12,
  },

  actionCard: {
    flex: 1,
    minHeight: 145,
    borderRadius: 22,
    padding: 17,
  },

  createCard: {
    backgroundColor: colors.primary,
  },

  joinCard: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },

  actionTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },

  createIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },

  joinIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
  },

  createTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },

  createSubtitle: {
    marginTop: 5,
    color: "#D1FAE5",
    fontSize: 13,
  },

  joinTitle: {
    color: colors.primaryDark,
    fontSize: 18,
    fontWeight: "800",
  },

  joinSubtitle: {
    marginTop: 5,
    color: colors.primary,
    fontSize: 13,
  },

  pressed: {
    opacity: 0.82,
  },

  // SECTION HEADER

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 30,
    marginBottom: 16,
  },

  sectionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  sectionTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.heading,
    letterSpacing: -0.4,
  },

  countBadge: {
    minWidth: 27,
    height: 25,
    borderRadius: 12,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },

  countText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primaryDark,
  },

  refreshButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    justifyContent: "center",
    alignItems: "center",
  },

  // TRIP CARD

  tripCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 18,
    marginBottom: 16,
    elevation: 2,

    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 8,

    shadowOffset: {
      width: 0,
      height: 3,
    },
  },

  tripHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  tripIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },

  tripName: {
    flex: 1,
    fontSize: 18,
    fontWeight: "800",
    color: colors.heading,
  },

  // ROUTE

  routeContainer: {
    marginTop: 22,
    marginBottom: 18,
  },

  routeRow: {
    flexDirection: "row",
    gap: 12,
  },

  routeIndicator: {
    width: 22,
    alignItems: "center",
  },

  sourceDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#DBEAFE",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
  },

  sourceCenter: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2563EB",
  },

  routeLine: {
    flex: 1,
    width: 2,
    minHeight: 22,
    backgroundColor: "#CBD5E1",
    marginVertical: 4,
  },

  locationBody: {
    flex: 1,
    paddingBottom: 18,
  },

  destinationBody: {
    flex: 1,
  },

  locationLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    color: colors.muted,
    marginBottom: 4,
  },

  locationText: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "500",
    color: colors.text,
  },

  // FOOTER

  tripFooter: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 15,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },

  codeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },

  code: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 1.5,
  },

  viewTrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  viewTripText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: "700",
  },

  // LOADING

  loadingBox: {
    alignItems: "center",
    paddingVertical: 50,
    gap: 14,
  },

  loadingText: {
    color: colors.muted,
    fontSize: 14,
  },

  // EMPTY AND ERROR STATES

  messageCard: {
    backgroundColor: "#FFFFFF",
    padding: 28,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },

  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.heading,
    textAlign: "center",
  },

  emptyText: {
    fontSize: 14,
    lineHeight: 22,
    color: colors.muted,
    marginTop: 8,
    textAlign: "center",
  },

  emptyButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  emptyButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },

  errorIcon: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 14,
    marginTop: 8,
  },

  retryText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "700",
  },
});