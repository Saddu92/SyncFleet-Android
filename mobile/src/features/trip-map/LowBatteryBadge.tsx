import {
  memo,
  useEffect,
  useState,
} from "react";
import { View, StyleSheet } from "react-native";
import { Marker } from "react-native-maps";

type Props = {
  latitude: number;
  longitude: number;
};

function LowBatteryBadgeComponent({
  latitude,
  longitude,
}: Props) {
  const [bright, setBright] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => {
      setBright((previous) => !previous);
    }, 800);

    return () => clearInterval(timer);
  }, []);

  return (
    <Marker
      coordinate={{ latitude, longitude }}
      anchor={{ x: 0, y: 1 }}
      zIndex={150}
      tappable={false}
      tracksViewChanges={false}
      opacity={bright ? 1 : 0.25}
    >
      <View style={styles.wrapper} collapsable={false}>
        <View style={styles.badge}>
          <View style={styles.battery}>
            <View style={styles.charge} />
          </View>

          <View style={styles.terminal} />
        </View>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: 29,
    height: 29,
    alignItems: "flex-end",
    justifyContent: "flex-start",
  },

  badge: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#DC2626",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },

  battery: {
    width: 11,
    height: 7,
    borderWidth: 1.3,
    borderColor: "#FFFFFF",
    borderRadius: 2,
    justifyContent: "center",
    paddingLeft: 1,
  },

  charge: {
    width: 2,
    height: 3,
    backgroundColor: "#FFFFFF",
  },

  terminal: {
    width: 1.5,
    height: 3,
    backgroundColor: "#FFFFFF",
    marginLeft: 0.5,
  },
});

export const LowBatteryBadge = memo(
  LowBatteryBadgeComponent
);