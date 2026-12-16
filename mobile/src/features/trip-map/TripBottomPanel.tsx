import {
  View,
  Text,
  Pressable,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  type NavigationProgress,
  formatDistance,
  formatDuration,
  getArrivalTime,
} from "../../services/navigation";

import type { GPSLocation } from "../../services/location";

import { styles } from "./map.styles";

type Props = {
  fix: GPSLocation | null;
  progress: NavigationProgress | null;
  status: string;
  socketConnected: boolean;
  roomJoined: boolean;
  mineOutside: boolean;
  otherCount: number;
  mapLoaded: boolean;
  follow: boolean;
  onToggle: () => void;
};

export function TripBottomPanel({
  fix,
  progress,
  status,
  socketConnected,
  roomJoined,
  mineOutside,
  otherCount,
  mapLoaded,
  follow,
  onToggle,
}: Props) {
  const insets = useSafeAreaInsets();

  const speed = fix
    ? Math.round(
        Math.max(0, fix.speed ?? 0) * 3.6
      )
    : 0;

  return (
    <View
      style={[
        styles.bottomPanel,
        {
          bottom: insets.bottom + 12,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        {/* Current speed */}

        <Text style={styles.speed}>
          {speed} km/h
        </Text>

        {/* Connection and geofence status */}

        <Text
          numberOfLines={1}
          style={[
            styles.connectionText,
            {
              color: mineOutside
                ? "#B45309"
                : socketConnected && roomJoined
                  ? "#2563EB"
                  : "#DC2626",
            },
          ]}
        >
          {mineOutside
            ? "⚠ Outside geofence"
            : !socketConnected
              ? "Reconnecting…"
              : !roomJoined
                ? "Joining trip…"
                : "Connected · " +
                  otherCount +
                  " others on map"}
        </Text>

        {/* Remaining route details */}

        <Text
          style={styles.eta}
          numberOfLines={2}
        >
          {progress
            ? formatDuration(
                progress.remainingDuration
              ) +
              " · " +
              formatDistance(
                progress.remainingDistance
              ) +
              " · ETA " +
              getArrivalTime(
                progress.remainingDuration
              )
            : status || "Waiting for GPS"}
        </Text>
      </View>

      {/* Camera controls */}

      <Pressable
        disabled={!mapLoaded}
        style={styles.greenButton}
        onPress={onToggle}
      >
        <Text style={styles.whiteText}>
          {follow ? "Overview" : "Recenter"}
        </Text>
      </Pressable>
    </View>
  );
}