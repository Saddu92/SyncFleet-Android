import { useEffect, useRef, useState } from "react";

import {
  ActivityIndicator,
  Pressable,
   Animated,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { WebView } from "react-native-webview";

import { useLocalSearchParams } from "expo-router";

import { getRoomByCode } from "../../../services/room";

import { api } from "../../../services/api";

import {
  watchCurrentLocation,
  type GPSLocation,
} from "../../../services/location";

import { getUser } from "../../../services/storage";

import { socket } from "../../../services/socket";

type Location = {
  displayName: string;

  lat: number;

  lon: number;
};

type Trip = {
  name: string;

  code: string;

  source?: Location;

  destination?: Location;
};

type DirectionsResponse = {
  route: [number, number][];

  distance: number;

  duration: number;
};

type MemberLocation = {
  socketId: string;
  userId?: string;

  username: string;

  coords: {
    lat: number;

    lng: number;
  };

  isCreator?: boolean;
  isOutside?: boolean;
};

type RoomMember = {
  socketId: string;
  userId?: string;

  username: string;

  isCreator?: boolean;

  online: boolean;
};

export default function TripMapScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();

  const roomCode = Array.isArray(code) ? code[0] : code;

  const webViewRef = useRef<WebView>(null);

  const currentUserIdRef = useRef<string | null>(null);

  const [trip, setTrip] = useState<Trip | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [routeCoordinates, setRouteCoordinates] = useState<[number, number][]>(
    [],
  );

  const [myLocation, setMyLocation] = useState<GPSLocation | null>(null);

  const [mapLoaded, setMapLoaded] = useState(false);

  const [socketConnected, setSocketConnected] = useState(false);

  const [roomJoined, setRoomJoined] = useState(false);

  const [showMembers, setShowMembers] = useState(false);
  const [showGeofenceControls, setShowGeofenceControls] = useState(false);
  const geofenceViolationsRef = useRef<Record<string, boolean>>({});
  const [geofence, setGeofence] = useState<{
    lat: number;
    lng: number;
    radius: number;
  } | null>(null);

  const [memberLocations, setMemberLocations] = useState<
    Record<string, MemberLocation>
  >({});

  const [roomMembers, setRoomMembers] = useState<Record<string, RoomMember>>(
    {},
  );

  const [geofenceAlert, setGeofenceAlert] = useState<{
  userId: string;
  username: string;
  message: string;
  distance?: number;
} | null>(null);

const warningOpacity = useRef(new Animated.Value(1)).current;

useEffect(() => {
  const animation = Animated.loop(
    Animated.sequence([
      Animated.timing(warningOpacity, {
        toValue: 0.35,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(warningOpacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ])
  );

  if (geofenceAlert) {
    animation.start();
  } else {
    animation.stop();
    warningOpacity.setValue(1);
  }

  return () => animation.stop();
}, [geofenceAlert, warningOpacity]);

  // Load trip and road directions

  useEffect(() => {
    let active = true;

    async function loadTrip() {
      try {
        setLoading(true);

        setError("");

        if (!roomCode) {
          throw new Error("Trip code is missing.");
        }

        const data = await getRoomByCode(roomCode);

        const loadedTrip: Trip = data.room ?? data;

        if (!loadedTrip.source || !loadedTrip.destination) {
          throw new Error("Trip locations are unavailable.");
        }

        if (!active) return;

        setTrip(loadedTrip);

        try {
          const response = await api.get<DirectionsResponse>(
            "/ors/directions",

            {
              params: {
                startLat: loadedTrip.source.lat,

                startLng: loadedTrip.source.lon,

                endLat: loadedTrip.destination.lat,

                endLng: loadedTrip.destination.lon,
              },
            },
          );

          if (active) {
            setRouteCoordinates(response.data.route ?? []);
          }
        } catch (routeError: any) {
          console.log(
            "DIRECTIONS ERROR:",

            routeError.response?.data || routeError.message,
          );
        }
      } catch (err: any) {
        if (active) {
          setError(
            err.response?.data?.message ||
              err.response?.data?.error ||
              err.message ||
              "Could not load trip.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTrip();

    return () => {
      active = false;
    };
  }, [roomCode]);

  // Track this phone's GPS position

  useEffect(() => {
    let active = true;

    let subscription: { remove: () => void } | undefined;

    async function startTracking() {
      try {
        const locationSubscription = await watchCurrentLocation(
          (location) => {
            if (active) setMyLocation(location);
          },

          (trackingError) => {
            console.log(
              "GPS TRACKING ERROR:",

              trackingError.message,
            );
          },
        );

        if (active) {
          subscription = locationSubscription;
        } else {
          locationSubscription.remove();
        }
      } catch (trackingError) {
        console.log("COULD NOT START GPS:", trackingError);
      }
    }

    void startTracking();

    return () => {
      active = false;

      subscription?.remove();
    };
  }, []);

  // Join the Socket.IO trip room

  useEffect(() => {
    let active = true;

    if (!roomCode) {
      console.log("SOCKET: Missing trip code");

      return;
    }

    const handleConnect = async () => {
      try {
        const user = await getUser();

        if (!active) return;

        if (!user?.id || !user?.name) {
          console.log("SOCKET: User details missing. Please log in again.");

          return;
        }

        currentUserIdRef.current = user.id;

        socket.emit("join-room", {
          roomCode,

          username: user.name,

          userId: user.id,
        });

        console.log("SOCKET: Joining trip room", roomCode);
      } catch (err) {
        console.log("SOCKET: Could not load user details", err);
      }
    };

    const handleRoomUsers = (users: any[] = []) => {
      setRoomJoined(true);

      setRoomMembers((previous) => {
        const updated = { ...previous };

        // Mark currently connected members as online.

        users.forEach((user) => {
          if (!user?.socketId) return;

          updated[user.socketId] = {
            socketId: user.socketId,
            userId: user.userId,

            username: user.username || "Trip member",

            isCreator: user.isCreator ?? false,

            online: true,
          };
        });

        // Keep previously known members who are no longer in the room.

        Object.keys(updated).forEach((id) => {
          if (!users.some((user) => user.socketId === id)) {
            updated[id] = { ...updated[id], online: false };
          }
        });

        return updated;
      });
    };

    const handleUserJoined = (user: any) => {
      if (!user?.socketId) return;

      setRoomMembers((previous) => ({
        ...previous,

        [user.socketId]: {
          socketId: user.socketId,
          userId: user.userId,

          username: user.username || "Trip member",

          isCreator: user.isCreator ?? false,

          online: true,
        },
      }));
    };

    const handleUserLeft = (user: any) => {
      if (!user?.socketId) return;

      setRoomMembers((previous) => {
        const member = previous[user.socketId];

        if (!member) return previous;

        return {
          ...previous,

          [user.socketId]: {
            ...member,

            online: false,
          },
        };
      });
    };

    const handleLocationUpdate = (payload: any) => {
      console.log("📍 MOBILE RECEIVED LOCATION:", payload);

      if (!payload?.socketId || !payload?.coords) return;

      // Ignore this phone's own location echo.

      // Ignore this account's other active sessions as well as this socket,

      // so the local green pin remains the only pin for the current user.

      if (
        payload.socketId === socket.id ||
        (payload.userId && payload.userId === currentUserIdRef.current)
      )
        return;

      // Accept either common coordinate naming convention.

      const lat = payload.coords.lat ?? payload.coords.latitude;

      const lng =
        payload.coords.lng ?? payload.coords.lon ?? payload.coords.longitude;

      if (
        typeof lat !== "number" ||
        typeof lng !== "number" ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) {
        console.log("SOCKET: Invalid member coordinates", payload);

        return;
      }

      const member: MemberLocation = {
        socketId: payload.socketId,
        userId: payload.userId,

        username: payload.username || "Trip member",

        coords: { lat, lng },

        isCreator: payload.isCreator,
      };

      setMemberLocations((previous) => {
        const updated = {
          ...previous,

          [member.socketId]: {
            ...member,
            isOutside: member.userId
              ? geofenceViolationsRef.current[member.userId] ?? previous[member.socketId]?.isOutside ?? false
              : previous[member.socketId]?.isOutside ?? false,
          },
        };

        console.log(
          "📍 MEMBER LOCATIONS STATE:",

          Object.keys(updated).length,

          updated,
        );

        return updated;
      });

      console.log("SOCKET: Member location received", member);
    };

    // Receive the geofence center and radius from the backend.
    // Supports center: { lat, lng }, coords: { lat, lng }, or top-level lat/lng.
    const handleGeofenceStateUpdate = (payload: any) => {
      console.log("GEOFENCE: State received", payload);
      if (!payload) return;

      const center =
        payload.center ?? payload.coords ?? payload.creatorLocation ?? payload;
      const lat = Number(center?.lat ?? center?.latitude);
      const lng = Number(center?.lng ?? center?.lon ?? center?.longitude);
      const radius = Number(
        payload.radius ?? payload.radiusMeters ?? payload.geofenceRadius,
      );

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        !Number.isFinite(radius) ||
        radius <= 0
      ) {
        console.log("GEOFENCE: Invalid center/radius payload", payload);
        return;
      }

      setGeofence({ lat, lng, radius });
    };

    const handleConnectError = (err: Error) => {
      console.log("SOCKET: Connection error", err.message);
    };
    const handleAnomalyAlert = (payload: any) => {
  if (payload?.type !== "geofence" && payload?.type !== "outside") {
    return;
  }

  console.warn("⚠️ GEOFENCE ALERT RECEIVED:", payload);

  setGeofenceAlert({
    userId: payload.userId,
    username: payload.username || "Trip member",
    message:
      payload.message ||
      `${payload.username || "Trip member"} is outside the geofence radius!`,
    distance: payload.distance,
  });
};

const handleGeofenceUpdate = (payload: any) => {
  if (!payload?.userId || typeof payload.isOutside !== "boolean") return;
  geofenceViolationsRef.current[payload.userId] = payload.isOutside;
  setMemberLocations((previous) => {
    let changed = false;
    const updated = { ...previous };
    Object.entries(previous).forEach(([socketId, member]) => {
      if (member?.userId !== payload.userId) return;
      updated[socketId] = { ...member, isOutside: payload.isOutside };
      changed = true;
    });
    return changed ? updated : previous;
  });
  if (!payload.isOutside) {
    setGeofenceAlert((current) => current?.userId === payload.userId ? null : current);
  }
};



    const handleDisconnect = () => {
      setSocketConnected(false);

      setRoomJoined(false);

      console.log("SOCKET: Disconnected");
    };

    const handleConnected = () => {
      setSocketConnected(true);
    };

    socket.on("connect", handleConnect);

    socket.on("connect", handleConnected);

    socket.on("room-users", handleRoomUsers);

    socket.on("user-joined", handleUserJoined);

    socket.on("user-left", handleUserLeft);

    socket.on("location-update", handleLocationUpdate);
    socket.on("geofence-state-update", handleGeofenceStateUpdate);

    socket.on("connect_error", handleConnectError);
    socket.on("anomaly-alert", handleAnomalyAlert);
socket.on("geofence-update", handleGeofenceUpdate);

    socket.on("disconnect", handleDisconnect);

    if (socket.connected) {
      setSocketConnected(true);

      void handleConnect();
    } else {
      socket.connect();
    }

    return () => {
      active = false;

      socket.off("connect", handleConnect);

      socket.off("connect", handleConnected);

      socket.off("room-users", handleRoomUsers);

      socket.off("user-joined", handleUserJoined);

      socket.off("user-left", handleUserLeft);

      socket.off("location-update", handleLocationUpdate);
      socket.off("geofence-state-update", handleGeofenceStateUpdate);

      socket.off("connect_error", handleConnectError);
      socket.off("anomaly-alert", handleAnomalyAlert);
socket.off("geofence-update", handleGeofenceUpdate);

      socket.off("disconnect", handleDisconnect);

      socket.disconnect();
    };
  }, [roomCode]);

  // Update this phone's green marker

  useEffect(() => {
    if (!mapLoaded || !myLocation || !webViewRef.current) return;

    const { latitude, longitude } = myLocation;

    webViewRef.current.injectJavaScript(`

      if (typeof updateMyLocation === "function") {

        updateMyLocation(${latitude}, ${longitude});

      }

      true;

    `);
  }, [myLocation, mapLoaded]);

  // Send this phone's GPS location to the backend

  useEffect(() => {
    if (
      !myLocation ||
      !roomCode ||
      !socket.connected ||
      !socketConnected ||
      !roomJoined
    ) {
      return;
    }

    socket.emit("location-update", {
      roomCode,

      coords: {
        lat: myLocation.latitude,

        lng: myLocation.longitude,
      },
    });

    console.log("SOCKET: Location sent", {
      roomCode,

      lat: myLocation.latitude,

      lng: myLocation.longitude,
    });
  }, [myLocation, roomCode, socketConnected, roomJoined]);

  // Render other members' markers in Leaflet

  useEffect(() => {
    if (!mapLoaded || !webViewRef.current) return;

    const members = Object.values(memberLocations);

    console.log("🗺️ SENDING MEMBERS TO WEBVIEW:", members);

    const safeMembers = JSON.stringify(members).replace(/</g, "\\\u003c");

    webViewRef.current.injectJavaScript(`

    console.log("WEBVIEW: Updating member markers");

    if (typeof window.updateMemberLocations === "function") {

      window.updateMemberLocations(${safeMembers});

    } else {

      console.log("WEBVIEW ERROR: updateMemberLocations is missing");

    }

    true;

  `);
  }, [memberLocations, mapLoaded]);

  // Draw/update the geofence circle in Leaflet whenever the backend sends its state.
  useEffect(() => {
    if (!mapLoaded || !webViewRef.current || !geofence) return;

    webViewRef.current.injectJavaScript(`
      if (typeof window.updateGeofence === "function") {
        window.updateGeofence(${geofence.lat}, ${geofence.lng}, ${geofence.radius});
      } else {
        console.log("WEBVIEW: updateGeofence is missing");
      }
      true;
    `);
  }, [geofence, mapLoaded]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563EB" />

        <Text style={styles.message}>Loading map...</Text>
      </View>
    );
  }

  if (error || !trip?.source || !trip?.destination) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>
          {error || "Trip locations are unavailable."}
        </Text>
      </View>
    );
  }

  const source = trip.source;

  const destination = trip.destination;

  const mapHtml = `

    <!DOCTYPE html>

    <html>

      <head>

        <meta

          name="viewport"

          content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"

        />



        <link

          rel="stylesheet"

          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"

        />



        <style>

          html, body, #map {

            width: 100%;

            height: 100%;

            margin: 0;

            padding: 0;

            overflow: hidden;

          }



          body {
            background: #e2e8f0;
          }

          .member-marker-icon { background: transparent; border: 0; }
          .member-marker-dot { display: block; width: 18px; height: 18px; border: 3px solid white; border-radius: 50%; box-shadow: 0 1px 5px #334155; position: absolute; left: 4px; top: 8px; }
          .member-warning { position: absolute; right: 0; top: 0; color: #facc15; font: bold 20px/20px sans-serif; -webkit-text-stroke: 1px #854d0e; text-shadow: 0 1px 3px #422006; animation: warning-blink 0.8s infinite; }
          @keyframes warning-blink { 50% { opacity: 0.25; } }

        </style>

      </head>



      <body>

        <div id="map"></div>



        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>



        <script>

          const start = [${source.lat}, ${source.lon}];

          const end = [${destination.lat}, ${destination.lon}];

          const roadRoute = ${JSON.stringify(routeCoordinates)};



          const map = L.map("map", {

            zoomControl: true

          });



          L.tileLayer(

            "https://tile.openstreetmap.org/{z}/{x}/{y}.png",

            {

              maxZoom: 19,

              attribution: "&copy; OpenStreetMap contributors"

            }

          ).addTo(map);



          L.marker(start)

            .addTo(map)

            .bindPopup("Starting Point");



          L.marker(end)

            .addTo(map)

            .bindPopup("Destination");



          const routeLine = L.polyline(

            roadRoute.length > 0 ? roadRoute : [start, end],

            {

              color: "#2563EB",

              weight: 5,

              opacity: 0.9

            }

          ).addTo(map);



          map.fitBounds(routeLine.getBounds(), {

            padding: [35, 35]

          });



let creatorMarker = null;

let geofenceCircle = null;



window.updateGeofence = function(lat, lon, radius) {

  const center = [Number(lat), Number(lon)];

  const radiusMeters = Number(radius);



  if (

    !Number.isFinite(center[0]) ||

    !Number.isFinite(center[1]) ||

    !Number.isFinite(radiusMeters) ||

    radiusMeters <= 0

  ) {

    return;

  }



  if (!creatorMarker) {

    creatorMarker = L.circleMarker(center, {

      radius: 8,

      color: "#FFFFFF",

      weight: 2,

      fillColor: "#7C3AED",

      fillOpacity: 1

    })

    .addTo(map)

    .bindPopup("Trip Creator");

  } else {

    creatorMarker.setLatLng(center);

  }



  if (!geofenceCircle) {

    geofenceCircle = L.circle(center, {

      radius: radiusMeters,

      color: "#7C3AED",

      weight: 2,

      fillColor: "#8B5CF6",

      fillOpacity: 0.12

    }).addTo(map);

  } else {

    geofenceCircle.setLatLng(center);

    geofenceCircle.setRadius(radiusMeters);

  }

};



          let myMarker = null;

          const memberMarkers = {};



          // Green marker for this phone

          window.updateMyLocation = function(lat, lon) {

            const position = [lat, lon];



            if (!myMarker) {

              myMarker = L.circleMarker(position, {

                radius: 9,

                color: "#FFFFFF",

                weight: 3,

                fillColor: "#16A34A",

                fillOpacity: 1

              })

              .addTo(map)

              .bindPopup("My Location");

            } else {

              myMarker.setLatLng(position);

            }

          };



          // Blue/purple markers for other members

          window.updateMemberLocations = function(members) {

            const activeIds = new Set();



            members.forEach(function(member) {

              if (

                !member ||

                !member.socketId ||

                !member.coords ||

                typeof member.coords.lat !== "number" ||

                typeof member.coords.lng !== "number"

              ) {

                return;

              }



              const id = member.socketId;

              const position = [

                member.coords.lat,

                member.coords.lng

              ];



              activeIds.add(id);

              const markerColor = member.isCreator ? "#7C3AED" : "#2563EB";
              const warning = member.isOutside
                ? '<span class="member-warning" aria-label="Outside geofence">&#9888;</span>'
                : "";
              const memberIcon = L.divIcon({
                className: "member-marker-icon",
                html: '<span class="member-marker-dot" style="background:' + markerColor + '"></span>' + warning,
                iconSize: [30, 34],
                iconAnchor: [15, 17]
              });



              if (!memberMarkers[id]) {

                memberMarkers[id] = L.marker(position, { icon: memberIcon }).addTo(map);

              } else {

                memberMarkers[id].setLatLng(position);
                memberMarkers[id].setIcon(memberIcon);

              }



              memberMarkers[id].bindPopup(

                member.username +

                (member.isCreator ? " (Trip creator)" : "")

              );

            });



            Object.keys(memberMarkers).forEach(function(id) {

              if (!activeIds.has(id)) {

                map.removeLayer(memberMarkers[id]);

                delete memberMarkers[id];

              }

            });

          };

          window.focusMemberLocation = function(socketId, lat, lng) {

  const marker =

    socketId === "SELF" ? myMarker : memberMarkers[socketId];



  map.setView([lat, lng], 16);



  if (marker) {

    marker.openPopup();

  }

};

        </script>

      </body>

    </html>

  `;

  const focusMemberOnMap = (member: RoomMember) => {
    if (!mapLoaded || !webViewRef.current) return;

    const isSelf = member.socketId === socket.id;

    const coords = isSelf
      ? myLocation
        ? {
            lat: myLocation.latitude,

            lng: myLocation.longitude,
          }
        : null
      : memberLocations[member.socketId]?.coords;

    if (!coords) {
      console.log("No location available for", member.username);

      return;
    }

    const markerId = isSelf ? "SELF" : member.socketId;

    webViewRef.current.injectJavaScript(`

    if (typeof window.focusMemberLocation === "function") {

      window.focusMemberLocation(

        ${JSON.stringify(markerId)},

        ${coords.lat},

        ${coords.lng}

      );

    }

    true;

  `);
  };

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        style={styles.map}
        source={{ html: mapHtml }}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={["*"]}
        onLoadEnd={() => setMapLoaded(true)}
        onError={(event) =>
          console.log("MAP WEBVIEW ERROR:", event.nativeEvent)
        }
      />
      {geofenceAlert && (
  <Animated.View
    style={[
      styles.geofenceWarning,
      { opacity: warningOpacity },
    ]}
  >
    <Text style={styles.geofenceWarningIcon}>⚠️</Text>

    <View style={styles.geofenceWarningContent}>
      <Text style={styles.geofenceWarningTitle}>
        GEOFENCE WARNING
      </Text>

      <Text style={styles.geofenceWarningMessage}>
        {geofenceAlert.message}
      </Text>

      {typeof geofenceAlert.distance === "number" && (
        <Text style={styles.geofenceWarningDistance}>
          Distance from center: {Math.round(geofenceAlert.distance)} m
        </Text>
      )}
    </View>

    <Pressable onPress={() => setGeofenceAlert(null)}>
      <Text style={styles.geofenceWarningClose}>✕</Text>
    </Pressable>
  </Animated.View>
)}

      <Pressable
        style={styles.membersToggle}
        onPress={() => setShowMembers((visible) => !visible)}
      >
        <Text style={styles.membersToggleText}>
          {showMembers
            ? "Hide Members"
            : `Members (${Object.keys(roomMembers).length})`}
        </Text>
      </Pressable>

      {geofence && (
        <View style={styles.geofenceBadge}>
          <View style={styles.geofenceDot} />
          <Text style={styles.geofenceBadgeText}>
            Geofence ·{" "}
            {geofence.radius >= 1000
              ? `${(geofence.radius / 1000).toFixed(1)} km`
              : `${Math.round(geofence.radius)} m`}
          </Text>
        </View>
      )}

      {Object.values(roomMembers).some(
        (member) => member.socketId === socket.id && member.isCreator,
      ) && (
        <View style={styles.geofenceControls}>
          <Pressable
            style={styles.geofenceControlButton}
            onPress={() => setShowGeofenceControls((visible) => !visible)}
          >
            <Text style={styles.geofenceControlText}>Adjust fence</Text>
          </Pressable>
          {showGeofenceControls && geofence && (
            <View style={styles.radiusAdjuster}>
              <Pressable style={styles.radiusButton} onPress={() => {
                const radius = Math.max(50, geofence.radius - 50);
                setGeofence({ ...geofence, radius });
                socket.emit("geofence-radius-update", { roomCode, radius });
              }}><Text style={styles.radiusButtonText}>−</Text></Pressable>
              <Text style={styles.radiusValue}>{Math.round(geofence.radius)} m</Text>
              <Pressable style={styles.radiusButton} onPress={() => {
                const radius = Math.min(5000, geofence.radius + 50);
                setGeofence({ ...geofence, radius });
                socket.emit("geofence-radius-update", { roomCode, radius });
              }}><Text style={styles.radiusButtonText}>+</Text></Pressable>
            </View>
          )}
        </View>
      )}

      {showMembers && (
        <View style={styles.membersPanel}>
          <Text style={styles.membersTitle}>
            Trip Members ({Object.keys(roomMembers).length})
          </Text>
          <ScrollView
            style={styles.membersList}
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
            {Object.values(roomMembers)
              .sort((a, b) => Number(b.isCreator) - Number(a.isCreator))
              .map((member) => {
                const hasLocation =
                  member.socketId === socket.id
                    ? !!myLocation
                    : !!memberLocations[member.socketId];

                return (
                  <Pressable
                    key={member.socketId}
                    style={styles.memberRow}
                    onPress={() => focusMemberOnMap(member)}
                  >
                    <View style={styles.memberInfo}>
                      <Text style={styles.memberName}>
                        {member.username}
                        {member.socketId === socket.id ? " (You)" : ""}
                      </Text>
                      {member.isCreator && (
                        <Text style={styles.creatorBadge}>TRIP CREATOR</Text>
                      )}
                    </View>
                    <View style={styles.memberStatus}>
                      <View
                        style={[
                          styles.statusDot,
                          {
                            backgroundColor: member.online
                              ? "#16A34A"
                              : "#94A3B8",
                          },
                        ]}
                      />
                      <Text style={styles.statusText}>
                        {member.online
                          ? hasLocation
                            ? "Online"
                            : "Waiting for GPS"
                          : "Offline"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            {Object.keys(roomMembers).length === 0 && (
              <Text style={styles.emptyMembers}>
                Waiting for trip members...
              </Text>
            )}
          </ScrollView>
        </View>
      )}

      <View style={styles.locationPanel}>
        <Text style={styles.locationText}>
          {myLocation
            ? `GPS active • ${myLocation.latitude.toFixed(5)}, ${myLocation.longitude.toFixed(5)}`
            : "Waiting for GPS location..."}
        </Text>

        <Text style={styles.connectionText}>
          {!socketConnected
            ? "Connecting to SyncFleet..."
            : !roomJoined
              ? "Joining trip..."
              : "Connected to trip"}
        </Text>

        <Text style={styles.memberCount}>
          Other members detected: {Object.keys(memberLocations).length}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,

    backgroundColor: "#FFFFFF",
  },

  map: {
    flex: 1,

    width: "100%",
  },

  center: {
    flex: 1,

    alignItems: "center",

    justifyContent: "center",

    padding: 24,

    backgroundColor: "#FFFFFF",
  },

  message: {
    marginTop: 12,

    color: "#64748B",
  },

  error: {
    color: "#DC2626",

    textAlign: "center",

    fontSize: 16,
  },

  locationPanel: {
    position: "absolute",

    bottom: 24,

    left: 16,

    right: 16,

    backgroundColor: "#FFFFFF",

    padding: 14,

    borderRadius: 12,

    elevation: 5,
  },

  locationText: {
    color: "#1E293B",

    fontSize: 13,
  },

  connectionText: {
    marginTop: 5,

    color: "#2563EB",

    fontSize: 12,

    fontWeight: "600",
  },

  memberCount: {
    marginTop: 4,

    color: "#64748B",

    fontSize: 12,
  },

  membersToggle: {
    position: "absolute",
    top: 16,
    right: 12,
    backgroundColor: "#1D4ED8",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 24,
    elevation: 8,
    zIndex: 10,
  },
  membersToggleText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  geofenceBadge: {
    position: "absolute",
    top: 64,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    elevation: 5,
    zIndex: 9,
  },
  geofenceDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#7C3AED",
    marginRight: 7,
  },
  geofenceBadgeText: {
    color: "#5B21B6",
    fontSize: 12,
    fontWeight: "700",
  },
  geofenceControls: {
    position: "absolute",
    top: 106,
    right: 12,
    alignItems: "flex-end",
    zIndex: 10,
  },
  geofenceControlButton: {
    backgroundColor: "#5B21B6",
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 18,
    elevation: 5,
  },
  geofenceControlText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  radiusAdjuster: {
    marginTop: 7,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    padding: 6,
    borderRadius: 22,
    elevation: 5,
  },
  radiusButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#EDE9FE",
    alignItems: "center",
    justifyContent: "center",
  },
  radiusButtonText: { color: "#5B21B6", fontSize: 22, fontWeight: "700" },
  radiusValue: { color: "#334155", fontSize: 13, fontWeight: "700", paddingHorizontal: 10 },
  membersPanel: {
    position: "absolute",

    top: 62,

    left: 12,

    right: 12,

    maxHeight: 280,

    backgroundColor: "#FFFFFF",

    borderRadius: 14,

    padding: 12,

    elevation: 6,

    shadowColor: "#000000",

    shadowOffset: { width: 0, height: 2 },

    shadowOpacity: 0.15,

    shadowRadius: 5,
  },

  membersTitle: {
    fontSize: 16,

    fontWeight: "700",

    color: "#0F172A",

    marginBottom: 8,
  },

  membersList: {
    flexGrow: 0,
  },

  memberRow: {
    minHeight: 56,

    flexDirection: "row",

    alignItems: "center",

    justifyContent: "space-between",

    paddingVertical: 8,

    borderTopWidth: 1,

    borderTopColor: "#E2E8F0",
  },

  memberInfo: {
    flex: 1,

    marginRight: 8,
  },

  memberName: {
    fontSize: 14,

    fontWeight: "600",

    color: "#1E293B",
  },

  creatorBadge: {
    marginTop: 3,

    fontSize: 9,

    fontWeight: "800",

    color: "#7C3AED",
  },

  memberStatus: {
    flexDirection: "row",

    alignItems: "center",

    gap: 5,
  },

  statusDot: {
    width: 8,

    height: 8,

    borderRadius: 4,
  },

  statusText: {
    fontSize: 11,

    color: "#475569",
  },

  emptyMembers: {
    paddingVertical: 12,

    fontSize: 13,

    color: "#64748B",
  },
  geofenceWarning: {
  position: "absolute",
  top: 112,
  left: 12,
  right: 12,
  zIndex: 20,
  elevation: 12,
  flexDirection: "row",
  alignItems: "center",
  backgroundColor: "#FEF3C7",
  borderColor: "#EAB308",
  borderWidth: 2,
  borderRadius: 14,
  padding: 12,
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.2,
  shadowRadius: 5,
},
geofenceWarningIcon: {
  fontSize: 28,
  marginRight: 10,
},
geofenceWarningContent: {
  flex: 1,
},
geofenceWarningTitle: {
  color: "#92400E",
  fontSize: 13,
  fontWeight: "900",
},
geofenceWarningMessage: {
  color: "#78350F",
  fontSize: 13,
  fontWeight: "700",
  marginTop: 3,
},
geofenceWarningDistance: {
  color: "#92400E",
  fontSize: 11,
  marginTop: 3,
},
geofenceWarningClose: {
  color: "#92400E",
  fontSize: 18,
  fontWeight: "800",
  paddingHorizontal: 5,
},
});
