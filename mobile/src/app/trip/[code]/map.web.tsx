// import { useEffect, useState, type ComponentType } from "react";
// import { Stack, useLocalSearchParams } from "expo-router";
// import { ActivityIndicator, Pressable, Text, View } from "react-native";

// type TripMap = ComponentType<{ code: string }>;

// // Android and iOS use map.native.tsx. Leaflet needs a browser DOM.
// export default function TripMapScreen() {
//   const params = useLocalSearchParams<{ code?: string | string[] }>();
//   const code = (
//     Array.isArray(params.code) ? params.code[0] : params.code
//   )?.trim();
//   const [MapComponent, setMapComponent] = useState<TripMap | null>(null);
//   const [failed, setFailed] = useState(false);
//   const [attempt, setAttempt] = useState(0);

//   useEffect(() => {
//     if (!code) return;
//     let active = true;
//     setFailed(false);
//     import("../../../components/TripLeafletMap")
//       .then(({ default: Map }) => {
//         if (active) setMapComponent(() => Map);
//       })
//       .catch((error) => {
//         if (!active) return;
//         console.error("Could not load TripLeafletMap", error);
//         setFailed(true);
//       });
//     return () => {
//       active = false;
//     };
//   }, [code, attempt]);

//   return (
//     <View style={{ flex: 1, minHeight: 500, backgroundColor: "#f8fafc" }}>
//       <Stack.Screen options={{ title: "Trip map" }} />
//       {code && MapComponent ? (
//         <MapComponent key={code} code={code} />
//       ) : (
//         <View
//           style={{
//             flex: 1,
//             justifyContent: "center",
//             alignItems: "center",
//             gap: 12,
//           }}
//         >
//           {!code ? (
//             <Text>Trip code is missing.</Text>
//           ) : failed ? (
//             <>
//               <Text>Could not load the trip map.</Text>
//               <Pressable
//                 accessibilityRole="button"
//                 onPress={() => setAttempt((n) => n + 1)}
//               >
//                 <Text style={{ padding: 12, color: "#00664b" }}>Try again</Text>
//               </Pressable>
//             </>
//           ) : (
//             <>
//               <ActivityIndicator size="large" />
//               <Text>Loading SyncFleet map…</Text>
//             </>
//           )}
//         </View>
//       )}
//     </View>
//   );
// }



import {
  useEffect,
  useState,
  type ComponentType,
} from "react";

import {
  router,
  Stack,
  useLocalSearchParams,
} from "expo-router";

import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type GoogleMapComponent = ComponentType<{
  code: string;
}>;

export default function TripMapScreen() {
  const params = useLocalSearchParams<{
    code?: string | string[];
  }>();

  const code = Array.isArray(params.code)
    ? params.code[0]
    : params.code;

  const [MapComponent, setMapComponent] =
    useState<GoogleMapComponent | null>(null);

  const [loadError, setLoadError] =
    useState("");

  // ==========================================
  // LOAD GOOGLE MAPS IN BROWSER
  // ==========================================

  useEffect(() => {
    let active = true;

    async function loadMap() {
      try {
        const module = await import(
          "../../../components/TripGoogleMap.web"
        );

        if (!active) return;

        setMapComponent(() => module.default);
      } catch (error) {
        console.error(
          "Could not load Google Maps:",
          error
        );

        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load Google Maps."
          );
        }
      }
    }

    void loadMap();

    return () => {
      active = false;
    };
  }, []);

  // ==========================================
  // INVALID ROOM
  // ==========================================

  if (!code) {
    return (
      <View style={{ padding: 20 }}>
        <Text>Invalid room code.</Text>

        <TouchableOpacity
          onPress={() => router.back()}
        >
          <Text
            style={{
              color: "#2563EB",
              marginTop: 15,
            }}
          >
            Go Back
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ==========================================
  // WEB MAP SCREEN
  // ==========================================

  return (
    <View
      style={{
        flex: 1,
        minHeight: 600,
        backgroundColor: "#F8FAFC",
      }}
    >
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />

      {/* TOP BAR */}

      <View
        style={{
          paddingHorizontal: 18,
          paddingVertical: 12,
          backgroundColor: "#FFFFFF",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderBottomColor: "#E2E8F0",
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
        >
          <Text
            style={{
              color: "#047857",
              fontWeight: "700",
              fontSize: 15,
            }}
          >
            ← Back to Trip
          </Text>
        </TouchableOpacity>

        <Text
          style={{
            fontWeight: "700",
            color: "#0F172A",
          }}
        >
          SyncFleet Live Dashboard
        </Text>

        <Text
          style={{
            color: "#64748B",
            fontWeight: "600",
          }}
        >
          {code}
        </Text>
      </View>

      {/* ERROR */}

      {loadError ? (
        <View
          style={{
            padding: 25,
          }}
        >
          <Text
            style={{
              color: "#DC2626",
              fontWeight: "700",
              fontSize: 17,
            }}
          >
            Could not load Google Maps
          </Text>

          <Text
            style={{
              marginTop: 12,
              color: "#475569",
            }}
          >
            {loadError}
          </Text>

          <TouchableOpacity
            onPress={() =>
              window.location.reload()
            }
            style={{
              marginTop: 20,
              padding: 12,
              backgroundColor: "#047857",
              borderRadius: 10,
              alignSelf: "flex-start",
            }}
          >
            <Text style={{ color: "white" }}>
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      ) : MapComponent ? (
        <MapComponent code={code} />
      ) : (
        <View
          style={{
            flex: 1,
            minHeight: 500,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ActivityIndicator
            size="large"
            color="#047857"
          />

          <Text
            style={{
              marginTop: 15,
              color: "#475569",
              fontSize: 16,
              fontWeight: "600",
            }}
          >
            Loading Google Maps…
          </Text>
        </View>
      )}
    </View>
  );
}