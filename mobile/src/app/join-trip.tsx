import { useState } from "react";

import {
  Alert,
  Text,
  View,
  StyleSheet,
  TextInput,
} from "react-native";

import { router } from "expo-router";

import { Ionicons } from "@expo/vector-icons";

import { joinRoom } from "../services/room";

import {
  BackButton,
  FormScreen,
  PrimaryButton,
  formStyles,
  colors,
} from "../components/FormUI";

export default function JoinTripScreen() {
  const [roomCode, setRoomCode] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [focused, setFocused] =
    useState(false);

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/home");
    }
  }

  async function handleJoinTrip() {
    if (loading) return;

    const code = roomCode.trim().toUpperCase();

    if (code.length !== 6) {
      Alert.alert(
        "Invalid trip code",
        "Please enter a 6-character trip code."
      );

      return;
    }

    try {
      setLoading(true);

      const data = await joinRoom(code);

      Alert.alert(
        "Trip joined!",
        `You successfully joined trip ${
          data.roomCode || code
        }.`,
        [
          {
            text: "Continue",
            onPress: () =>
              router.replace("/home"),
          },
        ]
      );
    } catch (error: any) {
      Alert.alert(
        "Unable to join trip",
        error.response?.data?.message ||
          "Please check your trip code and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormScreen>
      <BackButton
        onPress={goBack}
        disabled={loading}
      />

      <View style={formStyles.iconBox}>
        <Ionicons
          name="people-outline"
          size={32}
          color={colors.primary}
        />
      </View>

      <Text style={formStyles.title}>
        Join a trip
      </Text>

      <Text style={formStyles.subtitle}>
        Enter the invitation code shared by your
        trip organizer.
      </Text>

      <View style={styles.labelRow}>
        <Text style={styles.label}>
          Trip code
        </Text>

        <Text
          style={[
            styles.counter,
            roomCode.length === 6 && {
              color: colors.primary,
            },
          ]}
        >
          {roomCode.length}/6
        </Text>
      </View>

      <TextInput
        accessibilityLabel="Trip code"
        style={[
          styles.codeInput,
          focused && styles.focused,
        ]}
        value={roomCode}
        placeholder="JM7S91"
        placeholderTextColor="#B6C2D0"
        selectionColor={colors.primary}
        onChangeText={(text) =>
          setRoomCode(
            text
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, "")
              .slice(0, 6)
          )
        }
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        editable={!loading}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        returnKeyType="done"
        onSubmitEditing={handleJoinTrip}
      />

      <PrimaryButton
        title="Join trip"
        loading={loading}
        onPress={handleJoinTrip}
      />

      <View style={styles.infoBox}>
        <Ionicons
          name="information-circle-outline"
          size={21}
          color={colors.primary}
        />

        <Text style={styles.infoText}>
          Ask your trip organizer for the
          6-character invitation code.
        </Text>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },

  label: {
    fontSize: 15,
    color: colors.text,
    fontWeight: "600",
  },

  counter: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
  },

  codeInput: {
    minHeight: 72,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderColor: colors.border,
    borderWidth: 1.5,
    fontSize: 27,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 7,
    color: colors.heading,
    marginBottom: 18,
    paddingHorizontal: 10,
  },

  focused: {
    borderColor: colors.primary,
    backgroundColor: "#F5FFFA",
  },

  infoBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    padding: 16,
    borderRadius: 15,
    marginTop: 24,
    gap: 10,
  },

  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: "#065F46",
  },
});