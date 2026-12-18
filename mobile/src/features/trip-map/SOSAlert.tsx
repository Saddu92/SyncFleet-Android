import {
  useEffect,
  useState,
} from "react";

import {
  View,
  Text,
  Pressable,
  Vibration,
  StyleSheet,
  AppState,
} from "react-native";

import {
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";

import { Ionicons } from "@expo/vector-icons";

import { useSafeAreaInsets } from
  "react-native-safe-area-context";

type Props = {
  sosUsers: Record<string, boolean>;

  currentUserId: string | null | undefined;

  roomMembers: Record<
    string,
    {
      userId?: string;
      username: string;
    }
  >;
};

// ==========================================
// EMERGENCY SOUND AND VIBRATION
// ==========================================

function EmergencySound() {
  const player = useAudioPlayer(
    require("../../../assets/sounds/syncfleet-sos.mp3")
  );

  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    Vibration.vibrate(
      [0, 600, 300, 600, 1500],
      true
    );

    return () => {
      Vibration.cancel();
    };
  }, []);

  useEffect(() => {
    if (!status.isLoaded) return;

    try {
      player.loop = true;
      player.muted = false;
      player.volume = 1;

      player.play();

      console.log("🚨 SOS alarm started");
    } catch (error) {
      console.error("SOS sound failed:", error);
    }

    return () => {
      try {
        player.pause();
      } catch {
        // Player already released
      }
    };
  }, [player, status.isLoaded]);

  return null;
}

// ==========================================
// SOS ALERT
// ==========================================

export function SOSAlert({
  sosUsers,
  currentUserId,
  roomMembers,
}: Props) {
  const insets = useSafeAreaInsets();

  const [mutedIds, setMutedIds] =
    useState<string[]>([]);

  const [foreground, setForeground] =
    useState(
      AppState.currentState === "active"
    );

  useEffect(() => {
    const subscription =
      AppState.addEventListener(
        "change",
        (state) => {
          setForeground(state === "active");
        }
      );

    return () => subscription.remove();
  }, []);

  // Ignore own SOS

  const emergencyIds = Object.keys(
    sosUsers
  ).filter(
    (id) =>
      sosUsers[id] &&
      id !== currentUserId
  );

  // Reset mute when SOS is cleared

  useEffect(() => {
    setMutedIds((previous) =>
      previous.filter((id) => sosUsers[id])
    );
  }, [sosUsers]);

  if (
    !currentUserId ||
    emergencyIds.length === 0
  ) {
    return null;
  }

  const muted = emergencyIds.every(
    (id) => mutedIds.includes(id)
  );

  const members = Object.values(roomMembers);

  const names = emergencyIds.map((id) => {
    const member = members.find(
      (item) => String(item.userId) === id
    );

    return member?.username || "Group member";
  });

  return (
    <>
      {/* SOUND AND VIBRATION */}

      {!muted && foreground && (
        <EmergencySound />
      )}

      {/* EMERGENCY BANNER */}

      <View
        style={[
          styles.banner,
          {
            bottom: insets.bottom + 160,
          },
        ]}
      >
        <View style={styles.iconBox}>
          <Ionicons
            name="warning"
            size={25}
            color="#FFFFFF"
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            SOS EMERGENCY
          </Text>

          <Text
            style={styles.description}
            numberOfLines={2}
          >
            {names.join(", ")}
            {emergencyIds.length === 1
              ? " needs help!"
              : " need help!"}
          </Text>
        </View>

        {/* MUTE BUTTON */}

        <Pressable
          onPress={() => {
            setMutedIds(
              muted ? [] : emergencyIds
            );
          }}
          accessibilityLabel={
            muted
              ? "Unmute emergency alarm"
              : "Mute emergency alarm"
          }
          style={styles.muteButton}
        >
          <Ionicons
            name={
              muted
                ? "volume-mute"
                : "volume-high"
            }
            size={21}
            color="#FFFFFF"
          />

          <Text style={styles.muteText}>
            {muted ? "Unmute" : "Mute"}
          </Text>
        </Pressable>
      </View>
    </>
  );
}

// ==========================================
// STYLING
// ==========================================

const styles = StyleSheet.create({
  banner: {
    position: "absolute",

    left: 14,
    right: 14,

    backgroundColor: "#DC2626",

    borderRadius: 20,

    padding: 14,

    flexDirection: "row",
    alignItems: "center",

    gap: 12,

    zIndex: 200,
    elevation: 20,

    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  iconBox: {
    width: 44,
    height: 44,

    backgroundColor: "#B91C1C",

    borderRadius: 22,

    alignItems: "center",
    justifyContent: "center",
  },

  title: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  description: {
    color: "#FEE2E2",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
  },

  muteButton: {
    alignItems: "center",
    justifyContent: "center",

    backgroundColor: "#B91C1C",

    paddingHorizontal: 12,
    paddingVertical: 8,

    borderRadius: 14,
  },

  muteText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    marginTop: 3,
  },
});