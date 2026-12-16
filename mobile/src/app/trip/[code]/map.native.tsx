import { useLocalSearchParams } from "expo-router";

import TripMapScreen from "../../../features/trip-map/TripMapScreen";

export default function TripMapRoute() {
  const { code } = useLocalSearchParams<{
    code?: string | string[];
  }>();

  const roomCode =
    (Array.isArray(code) ? code[0] : code) ?? "";

  return (
    <TripMapScreen
      key={roomCode}
      roomCode={roomCode}
    />
  );
}