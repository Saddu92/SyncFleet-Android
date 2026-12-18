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
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  router,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";

import { Ionicons } from "@expo/vector-icons";

import { SafeAreaView } from
  "react-native-safe-area-context";

import { getRoomByCode } from
  "../../services/room";

import { colors } from
  "../../components/FormUI";

// ==========================================
// TYPES
// ==========================================

type Trip = {
  _id: string;

  name: string;

  code: string;

  source?: {
    displayName: string;
    lat: number;
    lon: number;
  };

  destination?: {
    displayName: string;
    lat: number;
    lon: number;
  };

  members?: unknown[];
};

// ==========================================
// TRIP DETAILS SCREEN
// ==========================================

export default function TripDetailsScreen() {
  const { code } = useLocalSearchParams<{
    code: string;
  }>();

  const roomCode = Array.isArray(code)
    ? code[0]
    : code;

  const [trip, setTrip] =
    useState<Trip | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [errorMessage, setErrorMessage] =
    useState("");

  const requestRef = useRef(0);

  // ==========================================
  // LOAD TRIP DETAILS
  // ==========================================

  const loadTrip = useCallback(
    async (isRefresh = false) => {
      const requestId = ++requestRef.current;

      if (!roomCode) {
        setErrorMessage("Trip code is missing.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        setErrorMessage("");

        const data = await getRoomByCode(roomCode);

        if (requestId !== requestRef.current) {
          return;
        }

        const room = data?.room ?? data;

        if (!room?.code) {
          throw new Error("Trip not found.");
        }

        setTrip(room);
      } catch (error: any) {
        if (requestId !== requestRef.current) {
          return;
        }

        setErrorMessage(
          error.response?.data?.message ||
            error.response?.data?.error ||
            "Could not load trip details."
        );
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [roomCode]
  );

  // ==========================================
  // REFRESH WHEN SCREEN OPENS
  // ==========================================

  useFocusEffect(
    useCallback(() => {
      void loadTrip();

      return () => {
        requestRef.current++;
      };
    }, [loadTrip])
  );

  // ==========================================
  // BACK NAVIGATION
  // ==========================================

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/home");
    }
  }

  // ==========================================
  // SHARE TRIP INVITATION
  // ==========================================

  async function shareTrip() {
    if (!trip) return;

    try {
      await Share.share({
        title: "Join my SyncFleet trip",

        message:
          `🚗 Join my trip on SyncFleet!\n\n` +
          `Trip: ${trip.name || "Group Trip"}\n\n` +
          `Trip Code: ${trip.code}\n\n` +
          `Open SyncFleet, select Join Trip and ` +
          `enter this code.\n\n` +
          `Let's travel together!`,
      });
    } catch {
      Alert.alert(
        "Unable to share",
        "Please try again."
      );
    }
  }

  // ==========================================
  // OPEN LIVE MAP
  // ==========================================

  function openMap() {
    if (!trip) return;

    router.push({
      pathname: "/trip/[code]/map",
      params: {
        code: trip.code,
      },
    });
  }

  const memberCount = trip?.members?.length;

  // ==========================================
  // SCREEN
  // ==========================================

  return (
    <SafeAreaView style={styles.screen}>
      {/* HEADER */}

      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={goBack}
          style={({ pressed }) => [
            styles.headerButton,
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
          Trip details
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      {/* LOADING */}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />

          <Text style={styles.muted}>
            Loading trip details...
          </Text>
        </View>
      ) : errorMessage || !trip ? (
        /* ERROR SCREEN */

        <View style={styles.center}>
          <View style={styles.errorIcon}>
            <Ionicons
              name="alert-circle-outline"
              size={38}
              color="#DC2626"
            />
          </View>

          <Text style={styles.errorTitle}>
            Trip unavailable
          </Text>

          <Text style={styles.muted}>
            {errorMessage || "Trip not found."}
          </Text>

          <Pressable
            onPress={() => loadTrip()}
            style={styles.retryButton}
          >
            <Ionicons
              name="refresh-outline"
              size={19}
              color="#FFFFFF"
            />

            <Text style={styles.retryText}>
              Try again
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.container}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadTrip(true)}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            }
          >
            {/* TRIP INFORMATION CARD */}

            <View style={styles.heroCard}>
              {/* DECORATIVE ICON */}

              <View
                pointerEvents="none"
                style={styles.decorativeIcon}
              >
                <Ionicons
                  name="navigate"
                  size={155}
                  color="rgba(255,255,255,0.07)"
                />
              </View>

              <View style={styles.heroHeader}>
                <View style={styles.heroIcon}>
                  <Ionicons
                    name="map-outline"
                    size={25}
                    color="#FFFFFF"
                  />
                </View>

                <Text style={styles.heroLabel}>
                  GROUP TRIP
                </Text>
              </View>

              <Text style={styles.tripName}>
                {trip.name || "Untitled trip"}
              </Text>

              {/* MEMBERS */}

              <View style={styles.membersRow}>
                <Ionicons
                  name="people-outline"
                  size={18}
                  color="#D1FAE5"
                />

                <Text style={styles.membersText}>
                  {memberCount == null
                    ? "Member count unavailable"
                    : `${memberCount} ${
                        memberCount === 1
                          ? "member"
                          : "members"
                      }`}
                </Text>
              </View>

              <View style={styles.heroDivider} />

              {/* TRIP CODE */}

              <View style={styles.codeRow}>
                <View>
                  <Text style={styles.codeLabel}>
                    TRIP CODE
                  </Text>

                  <Text
                    selectable
                    style={styles.code}
                  >
                    {trip.code}
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Share trip code"
                  onPress={shareTrip}
                  style={({ pressed }) => [
                    styles.shareButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="share-social-outline"
                    size={19}
                    color={colors.primaryDark}
                  />

                  <Text style={styles.shareText}>
                    Share
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* ROUTE SECTION */}

            <View style={styles.sectionHeader}>
              <Ionicons
                name="navigate-outline"
                size={21}
                color={colors.primary}
              />

              <Text style={styles.sectionTitle}>
                Trip route
              </Text>
            </View>

            <View style={styles.routeCard}>
              {/* STARTING POINT */}

              <View style={styles.routeRow}>
                <View style={styles.routeIndicator}>
                  <View style={styles.sourceOuter}>
                    <View style={styles.sourceInner} />
                  </View>

                  <View style={styles.routeLine} />
                </View>

                <View style={styles.sourceBody}>
                  <Text style={styles.locationLabel}>
                    STARTING POINT
                  </Text>

                  <Text style={styles.location}>
                    {trip.source?.displayName ||
                      "Starting point unavailable"}
                  </Text>
                </View>
              </View>

              {/* DESTINATION */}

              <View style={styles.routeRow}>
                <View style={styles.routeIndicator}>
                  <Ionicons
                    name="location"
                    size={25}
                    color={colors.primary}
                  />
                </View>

                <View style={styles.destinationBody}>
                  <Text style={styles.locationLabel}>
                    DESTINATION
                  </Text>

                  <Text style={styles.location}>
                    {trip.destination?.displayName ||
                      "Destination unavailable"}
                  </Text>
                </View>
              </View>
            </View>

            {/* PRIVACY INFORMATION */}

            <View style={styles.infoCard}>
              <View style={styles.infoIcon}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={23}
                  color={colors.primary}
                />
              </View>

              <View style={styles.infoBody}>
                <Text style={styles.infoTitle}>
                  Keep your trip private
                </Text>

                <Text style={styles.infoText}>
                  Share your trip code only with
                  people you trust.
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* FIXED BOTTOM MAP BUTTON */}

          <View style={styles.bottomBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open live map"
              onPress={openMap}
              style={({ pressed }) => [
                styles.mapButton,
                pressed && styles.mapPressed,
              ]}
            >
              <Ionicons
                name="navigate"
                size={22}
                color="#FFFFFF"
              />

              <Text style={styles.mapButtonText}>
                Open Live Map
              </Text>

              <Ionicons
                name="arrow-forward"
                size={21}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
        </>
      )}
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

  // HEADER

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },

  headerButton: {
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
    paddingBottom: 30,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },

  pressed: {
    opacity: 0.75,
  },

  // HERO CARD

  heroCard: {
    backgroundColor: "#047857",
    borderRadius: 26,
    padding: 22,
    overflow: "hidden",
  },

  decorativeIcon: {
    position: "absolute",
    top: -15,
    right: -22,
    transform: [
      {
        rotate: "-10deg",
      },
    ],
  },

  heroHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 18,
  },

  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },

  heroLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#D1FAE5",
    letterSpacing: 1.6,
  },

  tripName: {
    fontSize: 27,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.6,
  },

  membersRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 12,
  },

  membersText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#D1FAE5",
  },

  heroDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.22)",
    marginVertical: 22,
  },

  // TRIP CODE

  codeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 14,
  },

  codeLabel: {
    color: "#A7F3D0",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.3,
    marginBottom: 6,
  },

  code: {
    fontSize: 24,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 3,
  },

  shareButton: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    minHeight: 46,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  shareText: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: "700",
  },

  // ROUTE SECTION

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: 30,
    marginBottom: 15,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.heading,
    letterSpacing: -0.4,
  },

  routeCard: {
    backgroundColor: "#FFFFFF",
    padding: 20,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",

    elevation: 2,

    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowRadius: 8,

    shadowOffset: {
      width: 0,
      height: 3,
    },
  },

  routeRow: {
    flexDirection: "row",
    gap: 13,
  },

  routeIndicator: {
    width: 26,
    alignItems: "center",
  },

  sourceOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },

  sourceInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#2563EB",
  },

  routeLine: {
    width: 2,
    flex: 1,
    minHeight: 35,
    backgroundColor: "#CBD5E1",
    marginVertical: 5,
  },

  sourceBody: {
    flex: 1,
    paddingBottom: 28,
  },

  destinationBody: {
    flex: 1,
  },

  locationLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.muted,
    letterSpacing: 1.2,
    marginBottom: 6,
  },

  location: {
    fontSize: 15,
    color: colors.heading,
    fontWeight: "500",
    lineHeight: 23,
  },

  // INFORMATION CARD

  infoCard: {
    flexDirection: "row",
    gap: 13,
    backgroundColor: "#ECFDF5",
    borderRadius: 18,
    padding: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: "#D1FAE5",
  },

  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
  },

  infoBody: {
    flex: 1,
  },

  infoTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primaryDark,
    marginBottom: 5,
  },

  infoText: {
    fontSize: 13,
    lineHeight: 20,
    color: "#047857",
  },

  // BOTTOM BUTTON

  bottomBar: {
    backgroundColor: colors.background,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },

  mapButton: {
    minHeight: 58,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderRadius: 18,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },

  mapPressed: {
    backgroundColor: colors.primaryDark,
  },

  mapButtonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
  },

  // ERROR AND LOADING

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 30,
    gap: 14,
  },

  muted: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    textAlign: "center",
  },

  errorIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },

  errorTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.heading,
  },

  retryButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },

  retryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});