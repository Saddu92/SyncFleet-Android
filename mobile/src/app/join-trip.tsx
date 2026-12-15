
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { useState } from "react";
import { joinRoom } from "../services/room";

export default function JoinTripScreen() {
  const [roomCode, setRoomCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleJoinTrip = async () => {
    const code = roomCode.trim().toUpperCase();

    if (!code) {
      Alert.alert("Missing Code", "Please enter the trip code.");
      return;
    }

    if (code.length !== 6) {
      Alert.alert("Invalid Code", "The trip code must contain 6 characters.");
      return;
    }

    try {
      setLoading(true);

      const data = await joinRoom(code);

      console.log("JOIN ROOM RESPONSE:", data);

      Alert.alert(
        "Trip Joined!",
        `You successfully joined trip ${data.roomCode || code}.`,
        [
          {
            text: "OK",
            onPress: () => router.replace("/home"),
          },
        ]
      );
    } catch (error: any) {
      console.log(
        "JOIN TRIP ERROR:",
        error.response?.data || error.message
      );

      const message =
        error.response?.data?.message ||
        "Could not join this trip. Please check the code and try again.";

      Alert.alert("Join Trip Failed", message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.back()}
        disabled={loading}
      >
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Join Trip</Text>
        <Text style={styles.subtitle}>
          Enter the code shared by your trip organizer.
        </Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>Trip Code</Text>

        <TextInput
          style={styles.input}
          placeholder="Example: JM7S91"
          value={roomCode}
          onChangeText={(text) =>
            setRoomCode(text.toUpperCase().replace(/[^A-Z0-9]/g, ""))
          }
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
          editable={!loading}
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleJoinTrip}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>Join Trip</Text>
          )}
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
    lineHeight: 24,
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
  },
  input: {
    height: 58,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: "#FFFFFF",
    fontSize: 20,
    letterSpacing: 3,
    textAlign: "center",
  },
  button: {
    height: 56,
    borderRadius: 14,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "600",
  },
});
