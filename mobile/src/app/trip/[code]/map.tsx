import { useEffect, useState, type ComponentType } from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

type TripMap = ComponentType<{ code: string }>;

// Android and iOS use map.native.tsx. Leaflet needs a browser DOM.
export default function TripMapScreen() {
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const code = (
    Array.isArray(params.code) ? params.code[0] : params.code
  )?.trim();
  const [MapComponent, setMapComponent] = useState<TripMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!code) return;
    let active = true;
    setFailed(false);
    import("../../../components/TripLeafletMap")
      .then(({ default: Map }) => {
        if (active) setMapComponent(() => Map);
      })
      .catch((error) => {
        if (!active) return;
        console.error("Could not load TripLeafletMap", error);
        setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [code, attempt]);

  return (
    <View style={{ flex: 1, minHeight: 500, backgroundColor: "#f8fafc" }}>
      <Stack.Screen options={{ title: "Trip map" }} />
      {code && MapComponent ? (
        <MapComponent key={code} code={code} />
      ) : (
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            gap: 12,
          }}
        >
          {!code ? (
            <Text>Trip code is missing.</Text>
          ) : failed ? (
            <>
              <Text>Could not load the trip map.</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAttempt((n) => n + 1)}
              >
                <Text style={{ padding: 12, color: "#00664b" }}>Try again</Text>
              </Pressable>
            </>
          ) : (
            <>
              <ActivityIndicator size="large" />
              <Text>Loading SyncFleet map…</Text>
            </>
          )}
        </View>
      )}
    </View>
  );
}
