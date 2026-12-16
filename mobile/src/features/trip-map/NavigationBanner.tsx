import {
  Pressable,
  View,
  Text,
} from "react-native";

import {
  type NavigationProgress,
  getManeuverIcon,
  formatDistance,
} from "../../services/navigation";

import type { GPSLocation } from "../../services/location";

import { styles } from "./map.styles";

type Props = {
  fix: GPSLocation | null;
  gpsError: string;
  preview: boolean;
  myLocation: GPSLocation | null;
  progress: NavigationProgress | null;
  status: string;
  roomCode: string;
  retryNow: () => void;
  retryGPS: () => void;
};

export function NavigationBanner({
  fix,
  gpsError,
  preview,
  myLocation,
  progress,
  status,
  roomCode,
  retryNow,
  retryGPS,
}: Props) {
  const next = progress?.nextStep;

  const arrived = progress?.hasArrived;

  // Main banner text

  const banner = !fix
    ? gpsError ||
      (preview
        ? "Last known location"
        : myLocation
          ? "GPS signal lost"
          : "Finding your location…")
    : arrived
      ? "Destination reached"
      : progress
        ? formatDistance(
            progress.distanceToNextTurn
          )
        : status;

  // Navigation instruction

  const instruction = arrived
    ? "Route complete"
    : progress
      ? next?.type === "arrive" || !next
        ? "Continue to destination"
        : next.instruction
      : !fix
        ? "Waiting for GPS · Tap to retry"
        : "SyncFleet · " + roomCode;

  return (
    <Pressable
      style={styles.turnCard}
      onPress={fix ? retryNow : retryGPS}
    >
      <Text style={styles.turnArrow}>
        {arrived
          ? "⚑"
          : progress
            ? getManeuverIcon(next ?? null)
            : "◎"}
      </Text>

      <View style={{ flex: 1 }}>
        <Text
          style={styles.turnDistance}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {banner}
        </Text>

        <Text
          style={styles.turnInstruction}
          numberOfLines={2}
        >
          {instruction}
        </Text>
      </View>
    </Pressable>
  );
}