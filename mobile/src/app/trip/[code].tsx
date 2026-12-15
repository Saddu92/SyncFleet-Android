
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { getRoomByCode } from "../../services/room";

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

export default function TripDetailsScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;

    const loadTrip = async () => {
      try {
        setLoading(true);
        setErrorMessage("");

        const roomCode = Array.isArray(code) ? code[0] : code;

        const data = await getRoomByCode(roomCode);

        if (active) {
          setTrip(data.room ?? data);
        }
      } catch (error: any) {
        console.log(
          "TRIP DETAILS ERROR:",
          error.response?.data || error.message
        );

        if (active) {
          setErrorMessage(
            error.response?.data?.message ||
              error.response?.data?.error ||
              "Could not load trip details."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    if (code) {
      loadTrip();
    } else {
      setErrorMessage("Trip code is missing.");
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [code]);

  // Loading screen
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={styles.muted}>
          Loading trip details...
        </Text>
      </View>
    );
  }

  // Error screen
  if (errorMessage || !trip) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Trip unavailable</Text>

        <Text style={styles.error}>
          {errorMessage || "Trip not found."}
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={() => router.back()}
        >
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Trip details screen
  return (
    <ScrollView style={styles.screen}>
      <View style={styles.container}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back to Home</Text>
        </TouchableOpacity>

        <Text style={styles.title}>
          {trip.name || "Trip Details"}
        </Text>

        <Text style={styles.subtitle}>
          Trip code: {trip.code}
        </Text>

        <View style={styles.card}>
          <Text style={styles.label}>STARTING POINT</Text>

          <Text style={styles.location}>
            {trip.source?.displayName || "Not available"}
          </Text>

          <Text style={styles.label}>DESTINATION</Text>

          <Text style={styles.location}>
            {trip.destination?.displayName || "Not available"}
          </Text>

          <Text style={styles.label}>MEMBERS</Text>

          <Text style={styles.location}>
            {trip.members?.length ?? 0} member(s)
          </Text>
        </View>

        <TouchableOpacity
          style={styles.mapButton}
          onPress={() =>
            router.push({
              pathname: "/trip/[code]/map",
              params: { code: trip.code },
            })
          }
        >
          <Text style={styles.mapButtonText}>
            📍 Go to Map
          </Text>
        </TouchableOpacity>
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
    flexGrow: 1,
    padding: 24,
    paddingTop: 48,
    backgroundColor: "#F8FAFC",
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    gap: 12,
  },

  backText: {
    color: "#2563EB",
    fontWeight: "600",
    marginBottom: 28,
  },

  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#0F172A",
  },

  subtitle: {
    marginTop: 8,
    color: "#2563EB",
    fontSize: 15,
  },

  card: {
    marginTop: 24,
    padding: 20,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  label: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    marginTop: 12,
  },

  location: {
    fontSize: 15,
    color: "#0F172A",
    marginTop: 5,
    lineHeight: 22,
  },

  muted: {
    color: "#64748B",
    textAlign: "center",
  },

  error: {
    marginTop: 12,
    color: "#DC2626",
  },

  button: {
    marginTop: 24,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },

  buttonText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },

  mapButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },

  mapButtonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
  },
});
