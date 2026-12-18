import {
  View,
  Text,
  StyleSheet,
} from "react-native";

import { Marker } from "react-native-maps";

import type { Hazard } from "./useHazards";

const hazardIcons = {
  Pothole: "🕳️",
  Accident: "🚧",
  Roadblock: "⛔",
  Traffic: "🚦",
};

type Props = {
  hazard: Hazard;
};

export function HazardMarker({
  hazard,
}: Props) {
  return (
    <Marker
      coordinate={{
        latitude: hazard.lat,
        longitude: hazard.lng,
      }}
      title={`⚠️ ${hazard.type}`}
      description={`Reported by ${hazard.sender}`}
      anchor={{
        x: 0.5,
        y: 0.5,
      }}
      zIndex={80}
      tracksViewChanges={false}
    >
      <View
        collapsable={false}
        style={styles.marker}
      >
        <Text style={styles.icon}>
          {hazardIcons[hazard.type]}
        </Text>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  marker: {
    width: 38,
    height: 38,

    borderRadius: 19,

    backgroundColor: "#FEF3C7",

    borderWidth: 2,
    borderColor: "#F59E0B",

    alignItems: "center",
    justifyContent: "center",

    elevation: 5,
  },

  icon: {
    fontSize: 20,
  },
});