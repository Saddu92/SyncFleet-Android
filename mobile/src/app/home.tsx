
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { getMyRooms } from "../services/room";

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

export default function HomeScreen() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadTrips = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setErrorMessage("");

    try {
      const data = await getMyRooms();
      setTrips(data.rooms ?? []);
    } catch (error: any) {
      console.log(
        "GET MY ROOMS ERROR:",
        error.response?.data || error.message
      );

      setErrorMessage(
        error.response?.data?.message ||
          "Could not load your trips. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTrips();
    }, [loadTrips])
  );



const openTrip = (code: string) => {
  router.push(`/trip/${code}`);
};



  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadTrips(true)}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.greeting}>Welcome to</Text>
        <Text style={styles.logo}>SyncFleet</Text>
        <Text style={styles.subtitle}>
          Keep your group together.
        </Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.push("/create-trip")}
        >
          <Text style={styles.primaryButtonText}>Create a Trip</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => router.push("/join-trip")}
        >
          <Text style={styles.secondaryButtonText}>Join a Trip</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tripsSection}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>My Trips</Text>

          <TouchableOpacity onPress={() => loadTrips(true)}>
            <Text style={styles.refreshText}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={styles.loader}
          />
        ) : errorMessage ? (
          <View style={styles.messageCard}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <TouchableOpacity onPress={() => loadTrips()}>
              <Text style={styles.refreshText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : trips.length === 0 ? (
          <View style={styles.messageCard}>
            <Text style={styles.emptyTitle}>No trips yet</Text>
            <Text style={styles.emptyText}>
              Create a trip or join one using a trip code.
            </Text>
          </View>
        ) : (
          trips.map((trip) => (
            <TouchableOpacity
              key={trip._id}
              style={styles.tripCard}
              activeOpacity={0.8}
              onPress={() => openTrip(trip.code)}
            >
              <Text style={styles.tripName}>
                {trip.name || "Untitled Trip"}
              </Text>

              <Text style={styles.locationLabel}>FROM</Text>
              <Text style={styles.locationText}>
                {trip.source?.displayName || "Unknown starting point"}
              </Text>

              <Text style={styles.locationLabel}>TO</Text>
              <Text style={styles.locationText}>
                {trip.destination?.displayName || "Unknown destination"}
              </Text>

              <View style={styles.codeRow}>
                <Text style={styles.codeLabel}>Trip code</Text>
                <Text style={styles.code}>{trip.code}</Text>
              </View>

              <Text style={styles.openTripText}>
                Tap to view trip details →
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  container: {
    padding: 24,
    paddingTop: 40,
    paddingBottom: 40,
  },
  header: {
    alignItems: "center",
    marginBottom: 32,
  },
  greeting: {
    fontSize: 18,
    color: "#64748B",
  },
  logo: {
    marginTop: 6,
    fontSize: 40,
    fontWeight: "700",
    color: "#0F172A",
  },
  subtitle: {
    marginTop: 10,
    fontSize: 16,
    color: "#64748B",
  },
  actions: {
    gap: 14,
  },
  primaryButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "600",
  },
  secondaryButton: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: "#2563EB",
    fontSize: 17,
    fontWeight: "600",
  },
  tripsSection: {
    marginTop: 36,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#0F172A",
  },
  refreshText: {
    color: "#2563EB",
    fontWeight: "600",
  },
  loader: {
    marginTop: 24,
    marginBottom: 24,
  },
  messageCard: {
    backgroundColor: "#FFFFFF",
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#0F172A",
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#64748B",
  },
  errorText: {
    color: "#DC2626",
    fontSize: 14,
    lineHeight: 21,
  },
  tripCard: {
    backgroundColor: "#FFFFFF",
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 14,
  },
  tripName: {
    fontSize: 19,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 16,
  },
  locationLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 8,
  },
  locationText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#334155",
    marginTop: 3,
  },
  codeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  codeLabel: {
    fontSize: 14,
    color: "#64748B",
  },
  code: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 2,
    color: "#2563EB",
  },
  openTripText: {
    marginTop: 14,
    color: "#2563EB",
    fontSize: 13,
    fontWeight: "600",
  },
});
