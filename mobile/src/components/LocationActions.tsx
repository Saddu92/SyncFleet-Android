import {
  useRef,
  useState,
} from "react";

import {
  Alert,
  Modal,
  Pressable,
  Text,
  View,
  Keyboard,
} from "react-native";

import { SafeAreaView } from
  "react-native-safe-area-context";

import MapView, {
  type LatLng,
} from "react-native-maps";

import * as GPS from "expo-location";

import { Ionicons } from "@expo/vector-icons";

// ==========================================
// TYPES
// ==========================================

type Place = {
  lat: number;
  lon: number;
  displayName: string;
};

type Props = {
  value: Place | null;
  disabled: boolean;
  onPick: (place: Place) => void;
  label: string;
};

// ==========================================
// LOCATION ACTIONS
// ==========================================

export default function LocationActions({
  value,
  disabled,
  onPick,
  label,
}: Props) {
  const map = useRef<MapView>(null);

  const [center, setCenter] =
    useState<LatLng | null>(null);

  const [busy, setBusy] = useState("");

  const [ready, setReady] =
    useState(false);

  // ==========================================
  // SELECT LOCATION
  // ==========================================

  async function select(gps: boolean) {
    if (busy || disabled) return;

    Keyboard.dismiss();

    setBusy(
      gps ? "Locating…" : "Saving pin…"
    );

    try {
      let point: LatLng;

      // USE CURRENT GPS LOCATION

      if (gps) {
        const permission =
          await GPS.requestForegroundPermissionsAsync();

        const enabled =
          await GPS.hasServicesEnabledAsync();

        if (!permission.granted || !enabled) {
          Alert.alert(
            "GPS unavailable",
            "Allow location access and turn on GPS, or choose on map."
          );

          return;
        }

        const location =
          await GPS.getCurrentPositionAsync({
            accuracy: GPS.Accuracy.High,
          });

        point = location.coords;
      } else {
        // GET MAP CENTRE COORDINATES

        const camera =
          await map.current?.getCamera();

        if (!camera) {
          throw new Error("Map unavailable");
        }

        point = camera.center;
      }

      const lat = point.latitude;
      const lon = point.longitude;

      // FALLBACK IF ADDRESS IS UNAVAILABLE

      let displayName =
        `${lat.toFixed(5)}, ${lon.toFixed(5)}`;

      // ==========================================
      // REVERSE GEOCODING
      // ==========================================

      try {
        const permission =
          await GPS.getForegroundPermissionsAsync();

        if (permission.granted) {
          const [address] =
            await GPS.reverseGeocodeAsync({
              latitude: lat,
              longitude: lon,
            });

          const parts = [
            address?.name,
            address?.street,
            address?.district,
            address?.city,
            address?.region,
          ];

          displayName =
            [...new Set(parts.filter(Boolean))]
              .join(", ") || displayName;
        }
      } catch {
        // Keep coordinates if address lookup fails
      }

      // SEND SELECTED LOCATION TO FORM

      onPick({
        lat,
        lon,
        displayName,
      });

      setCenter(null);
    } catch {
      Alert.alert(
        "Location unavailable",
        "Try again or search for a place."
      );
    } finally {
      setBusy("");
    }
  }

  const action = {
    color: "#047857",
    fontWeight: "700",
  } as const;

  // ==========================================
  // LOCATION BUTTONS
  // ==========================================

  return (
    <>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 16,
          marginVertical: 10,
        }}
      >
        {/* CURRENT LOCATION */}

        <Pressable
          disabled={disabled || !!busy}
          onPress={() => select(true)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingVertical: 8,
          }}
        >
          <Ionicons
            name="locate-outline"
            size={20}
            color="#047857"
          />

          <Text style={action}>
            {busy && !center
              ? busy
              : "Use current location"}
          </Text>
        </Pressable>

        {/* CHOOSE ON MAP */}

        <Pressable
          disabled={disabled || !!busy}
          onPress={() => {
            Keyboard.dismiss();

            setReady(false);

            setCenter({
              latitude: value?.lat ?? 19.076,
              longitude: value?.lon ?? 72.8777,
            });
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingVertical: 8,
          }}
        >
          <Ionicons
            name="map-outline"
            size={20}
            color="#047857"
          />

          <Text style={action}>
            Choose on map
          </Text>
        </Pressable>
      </View>

      {/* FULL SCREEN MAP */}

      {center && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => {
            if (!busy) {
              setCenter(null);
            }
          }}
        >
          <SafeAreaView
            style={{
              flex: 1,
              backgroundColor: "#FFFFFF",
            }}
          >
            {/* HEADER */}

            <View
              style={{
                padding: 18,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Pressable
                disabled={!!busy}
                onPress={() => setCenter(null)}
              >
                <Text style={action}>
                  Cancel
                </Text>
              </Pressable>

              <Text
                style={{
                  fontWeight: "700",
                  fontSize: 17,
                  color: "#0F172A",
                }}
              >
                {label}
              </Text>
            </View>

            {/* MAP */}

            <View
              style={{ flex: 1 }}
              pointerEvents={
                busy ? "none" : "auto"
              }
            >
              <MapView
                ref={map}
                style={{ flex: 1 }}
                initialRegion={{
                  ...center,

                  latitudeDelta: value
                    ? 0.008
                    : 0.12,

                  longitudeDelta: value
                    ? 0.008
                    : 0.12,
                }}
                onMapReady={() =>
                  setReady(true)
                }
                onRegionChange={() =>
                  setReady(false)
                }
                onRegionChangeComplete={() =>
                  setReady(true)
                }
              />

              {/* FIXED CENTRE PIN */}

              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  marginLeft: -21,
                  marginTop: -42,
                }}
              >
                <Ionicons
                  name="location"
                  size={42}
                  color="#047857"
                  style={{
                    lineHeight: 42,
                  }}
                />
              </View>
            </View>

            {/* CONFIRMATION PANEL */}

            <View
              style={{
                padding: 18,
                gap: 14,
                backgroundColor: "#FFFFFF",
              }}
            >
              <Text
                style={{
                  textAlign: "center",
                  fontSize: 15,
                  color: "#64748B",
                }}
              >
                Move the map under the pin
              </Text>

              <Pressable
                disabled={!ready || !!busy}
                onPress={() => select(false)}
                style={{
                  padding: 17,
                  borderRadius: 16,

                  backgroundColor: ready
                    ? "#047857"
                    : "#64748B",
                }}
              >
                <Text
                  style={{
                    textAlign: "center",
                    fontWeight: "700",
                    fontSize: 17,
                    color: "#FFFFFF",
                  }}
                >
                  {busy || "Confirm location"}
                </Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}