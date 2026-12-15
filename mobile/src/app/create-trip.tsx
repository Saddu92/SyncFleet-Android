import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { useState } from "react";
import { createRoom } from "../services/room";
import { geocodeLocation } from "../services/geocoding";

export default function CreateTripScreen() {
  const [sourceText, setSourceText] = useState("");
  const [destinationText, setDestinationText] = useState("");
  const [loading, setLoading] = useState(false);

//   const handleCreateTrip = async () => {
//     if (!sourceText.trim() || !destinationText.trim()) {
//       Alert.alert(
//         "Missing Information",
//         "Please enter source and destination."
//       );
//       return;
//     }

//     try {
//       setLoading(true);

//       console.log("Source:", sourceText);
//       console.log("Destination:", destinationText);

//       // Temporary coordinates.
//       // We will replace these with real geocoded coordinates next.
//      const tripName = `${sourceText.trim()} to ${destinationText.trim()}`;

// const room = await createRoom(
//   tripName,
//   {
//     displayName: sourceText.trim(),
//     lat: 19.076,
//     lon: 72.8777,
//   },
//   {
//     displayName: destinationText.trim(),
//     lat: 18.5204,
//     lon: 73.8567,
//   }
// );

//       console.log("CREATED ROOM:", room);

//       Alert.alert(
//         "Trip Created 🎉",
//         `Your trip code is ${room.code}`,
//         [
//           {
//             text: "OK",
//             onPress: () => router.push("/home"),
//           },
//         ]
//       );
//     } catch (error: any) {
//       console.log(
//         "CREATE ROOM ERROR:",
//         error.response?.data || error.message
//       );

//       Alert.alert(
//         "Create Trip Failed",
//         error.response?.data?.message ||
//           "Unable to create the trip. Please try again."
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

const handleCreateTrip = async () => {
  if (!sourceText.trim() || !destinationText.trim()) {
    Alert.alert(
      "Missing Information",
      "Please enter both starting point and destination."
    );
    return;
  }

  try {
    setLoading(true);

    // Step 1: Convert both location names into real coordinates
    const source = await geocodeLocation(sourceText);
    const destination = await geocodeLocation(destinationText);

    console.log("GEOCODED SOURCE:", source);
    console.log("GEOCODED DESTINATION:", destination);

    // Step 2: Create the trip using real coordinates
    const tripName = `${sourceText.trim()} to ${destinationText.trim()}`;

    const data = await createRoom(
      tripName,
      source,
      destination
    );

    console.log("CREATED ROOM:", data);

    Alert.alert(
      "Trip Created 🎉",
      `Your trip code is ${data.room.code}`,
      [
        {
          text: "OK",
          onPress: () => router.push("/home"),
        },
      ]
    );
  } catch (error: any) {
    console.log(
      "CREATE TRIP ERROR:",
      error.response?.data || error.message
    );

    const message =
      error.response?.data?.message ||
      "Could not find a location or create your trip. Please try again.";

    Alert.alert("Create Trip Failed", message);
  } finally {
    setLoading(false);
  }
};

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.back()}
      >
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Create Trip</Text>

        <Text style={styles.subtitle}>
          Choose where your group is going.
        </Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>Starting Point</Text>

        <TextInput
          style={styles.input}
          placeholder="Enter starting location"
          value={sourceText}
          onChangeText={setSourceText}
          autoCapitalize="words"
        />

        <Text style={styles.label}>Destination</Text>

        <TextInput
          style={styles.input}
          placeholder="Enter destination"
          value={destinationText}
          onChangeText={setDestinationText}
          autoCapitalize="words"
        />

        <TouchableOpacity
          style={[
            styles.button,
            loading && styles.buttonDisabled,
          ]}
          onPress={handleCreateTrip}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? "Creating Trip..." : "Create Trip"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    backgroundColor: "#F8FAFC",
  },

  backButton: {
    marginTop: 20,
    marginBottom: 40,
  },

  backText: {
    fontSize: 16,
    color: "#2563EB",
    fontWeight: "600",
  },

  header: {
    marginBottom: 40,
  },

  title: {
    fontSize: 32,
    fontWeight: "700",
    color: "#0F172A",
  },

  subtitle: {
    marginTop: 8,
    fontSize: 16,
    color: "#64748B",
  },

  form: {
    width: "100%",
  },

  label: {
    fontSize: 15,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 8,
    marginTop: 16,
  },

  input: {
    height: 54,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: "#FFFFFF",
    fontSize: 16,
  },

  button: {
    height: 56,
    borderRadius: 14,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 32,
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "600",
  },
});