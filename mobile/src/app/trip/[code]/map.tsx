
import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

type LeafletMapComponent = React.ComponentType<{ code: string }>;

export default function TripMapScreen() {
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const code = Array.isArray(params.code) ? params.code[0] : params.code;

  const [MapComponent, setMapComponent] =
    useState<LeafletMapComponent | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    // Import Leaflet only after this screen mounts in the browser.
    import("../../../components/TripLeafletMap")
      .then((module) => {
        if (active) setMapComponent(() => module.default);
      })
      .catch((error) => {
        console.error("Failed to load Leaflet map:", error);
        if (active) setLoadError("Could not load the map. Check the browser console.");
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={{ flex: 1, minHeight: 500, backgroundColor: "#F8FAFC" }}>
      <View style={{ padding: 12, backgroundColor: "#FFFFFF" }}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: "#2563EB", fontWeight: "600" }}>← Back</Text>
        </TouchableOpacity>
      </View>

      {loadError ? (
        <View style={{ padding: 20 }}>
          <Text>{loadError}</Text>
        </View>
      ) : MapComponent && code ? (
        <MapComponent code={code} />
      ) : (
        <View
          style={{
            flex: 1,
            minHeight: 400,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ActivityIndicator size="large" />
          <Text style={{ marginTop: 12, color: "#475569" }}>
            Loading SyncFleet map…
          </Text>
        </View>
      )}
    </View>
  );
}
