import * as GPS from "expo-location";
import { Stack, router } from "expo-router";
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
import MapView, {
  Circle,
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
} from "react-native-maps";
import { useMemo } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { getRoomByCode } from "../../../services/room";
import {
  getDirections,
  prepareRoute,
  getNavigationProgress,
  formatDistance,
  formatDuration,
  getArrivalTime,
  getManeuverIcon,
  calculateDistance,
  getCameraConfig,
  smoothHeading,
  calculateBearing,
  getForwardCoordinate,
  getRemainingRoute,
  type NavigationProgress,
  type PreparedRoute,
  type Coordinate,
} from "../../../services/navigation";
import {
  watchCurrentLocation,
  type GPSLocation,
} from "../../../services/location";
import {
  getUser,
  getToken,
} from "../../../services/storage";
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
}
// ==========================================
// LEADERSHIP TYPES
// ==========================================

type LeadershipPhase =
  | "ACTIVE"
  | "RECONNECTING"
  | "STABILIZING"
  | "PAUSED";

type LeadershipState = {
  roomCode: string;

  leaderId: string | null;

  originalLeaderId: string;

  isTemporary: boolean;

  phase: LeadershipPhase;

  deadline: number | null;
};

// ==========================================
// GEOFENCE SNAPSHOT TYPE
// ==========================================

// ==========================================
// GEOFENCE SNAPSHOT
// ==========================================

type GeofenceSnapshot = {
  roomCode: string;

  version: number;

  leaderId: string | null;

  radius: number;

  members: Record<
    string,
    "inside" | "outside"
  >;

  sequences: Record<string, number>;
};

// ==========================================
// GEOFENCE RESET EVENT
// ==========================================

type GeofenceReset = {
  roomCode: string;

  version: number;

  radius: number;

  leaderId: string | null;

  isTemporary: boolean;

  phase: LeadershipPhase;

  center: {
    lat: number;
    lng: number;
  } | null;

  timestamp: number;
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
// Step 6. The destination belongs to the room. Each rider has a different origin.
function useTripNavigation(
  destination: Location | undefined,
  fix: GPSLocation | null,
) {
  const [route, setRoute] = useState<PreparedRoute | null>(null);
  const [progress, setProgress] = useState<NavigationProgress | null>(null);
  const [status, setStatus] = useState("Finding route…");
  const [retry, setRetry] = useState(0);
  const session = useRef({
    last: 0,
    misses: 0,
    stamp: 0,
    previous: undefined as number | undefined,
    request: null as AbortController | null,
  });

  useEffect(() => {
    const state = (session.current = {
      last: 0,
      misses: 0,
      stamp: 0,
      previous: undefined as number | undefined,
      request: null as AbortController | null,
    });
    setRoute(null);
    setProgress(null);
    setStatus("Finding route…");
    return () => state.request?.abort();
  }, [destination]);

  useEffect(() => {
    const state = session.current;
    if (!destination || !fix || Date.now() - fix.timestamp >= 15000) {
      state.misses = 0;
      setProgress(null);
      return;
    }
    const end = { latitude: destination.lat, longitude: destination.lon };
    if (calculateDistance(fix, end) < 20 && !route) {
      setStatus("At destination");
      setProgress(null);
      return;
    }
    if (state.request) return;
    if (route) {
      // Keep the previous matched distance so crossings cannot easily skip turns.
      const match = getNavigationProgress(fix, route, state.previous);
      if (!match.isOffRoute) {
        state.previous = match.distanceTravelled;
        state.misses = 0;
        setProgress(match);
        setStatus("");
        return;
      }
      setProgress(null);
      if (state.stamp !== fix.timestamp) {
        state.stamp = fix.timestamp;
        state.misses++;
      }
      setStatus("Checking route…");
      if (state.misses < 3) return;
    }
    // Wait at least 20 seconds between requests, including after provider errors.
    if (Date.now() - state.last < 20000) return;
    const controller = new AbortController();
    state.request = controller;
    state.last = Date.now();
    setStatus(route ? "Rerouting…" : "Finding route…");
    setProgress(null);
    setRoute(null);
    getDirections(
      { latitude: fix.latitude, longitude: fix.longitude },
      end,
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        const prepared = prepareRoute(data);
        state.previous = 0;
        state.misses = 0;
        state.stamp = 0;
        state.request = null;
        setRoute(prepared);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        state.request = null;
        setStatus("Route unavailable · Tap to retry");
      });
  }, [destination, fix, route, retry]);
  const retryNow = () => {
    if (!session.current.request && status.startsWith("Route unavailable")) {
      session.current.last = 0;
      setRetry((v) => v + 1);
    }
  };
  return { route, progress: fix ? progress : null, status, retryNow };
}

export default function TripMapScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const roomCode = Array.isArray(code) ? code[0] : code;
  const mapRef = useRef<MapView>(null);
  const [follow, setFollow] = useState(true);
  const [gpsError, setGpsError] = useState("");
  const lastHeading = useRef(0);
  const sent = useRef(0);
  const insets = useSafeAreaInsets();
  const currentUserIdRef = useRef<string | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [myLocation, setMyLocation] = useState<GPSLocation | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);

const [leadership, setLeadership] =
  useState<LeadershipState | null>(null);

const [currentUserId, setCurrentUserId] =
  useState<string | null>(null);
  const [roomJoined, setRoomJoined] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [showGeofenceControls, setShowGeofenceControls] = useState(false);
  const geofenceViolationsRef = useRef<Record<string, boolean>>({});
  // ==========================================
// GEOFENCE VERSION TRACKING
// ==========================================

const geofenceVersionRef = useRef(0);

const geofenceSequencesRef = useRef<
  Record<string, number>
>({});

const [amIOutside, setAmIOutside] =
  useState(false);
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
      ]),
    );
    if (geofenceAlert) {
      animation.start();
    } else {
      animation.stop();
      warningOpacity.setValue(1);
    }
    return () => animation.stop();
  }, [geofenceAlert, warningOpacity]);
  // Only load trip metadata here. Routing waits for a fresh GPS fix.
  useEffect(() => {
    let active = true;
    async function loadTrip() {
      try {
        setTrip(null);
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
        setLoading(false);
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
  const [preview, setPreview] = useState<GPS.LocationObject | null>(null);
  const [attempt, retryGPS] = useState(0);
  // Track this phone's GPS position
  useEffect(() => {
    let active = true;
    let subscription: { remove: () => void } | undefined;
    let received = false;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const slow = setTimeout(() => {
      if (active && !received)
        setGpsError((old) => old || "Waiting for precise GPS");
    }, 12000);
    async function startTracking() {
      try {
        if (!(await GPS.hasServicesEnabledAsync()))
          throw Error("Turn on phone location");
        const permission = await GPS.requestForegroundPermissionsAsync();
        if (!permission.granted) throw Error("Allow Expo Go location access");
        if (!active) return;
        if (permission.android?.accuracy === "coarse")
          setGpsError("Enable precise location for Expo Go");
        // Cached positions stay local. Only the live watcher can trigger routing or sharing.
        void GPS.getLastKnownPositionAsync({
          maxAge: 90000,
          requiredAccuracy: 100,
        })
          .then((p) => {
            if (!p || received || !active) return;
            setPreview(p);
            expiry = setTimeout(
              () => setPreview(null),
              Math.max(0, 90000 + p.timestamp - Date.now()),
            );
          })
          .catch(() => {});
        const locationSubscription = await watchCurrentLocation(
          (location) => {
            if (active) {
              received = true;
              setPreview(null);
              setGpsError("");
              setMyLocation((previous) =>
                previous && previous.timestamp > location.timestamp
                  ? previous
                  : location,
              );
            }
          },
          (trackingError) => {
            if (active) setGpsError(trackingError.message);
          },
        );
        if (active) {
          subscription = locationSubscription;
        } else {
          locationSubscription.remove();
        }
      } catch (e) {
        if (active)
          setGpsError(e instanceof Error ? e.message : "Check GPS permission");
      }
    }
    void startTracking();
    return () => {
      active = false;
      clearTimeout(slow);
      clearTimeout(expiry);
      subscription?.remove();
    };
  }, [attempt]);
  // Join the Socket.IO trip room
  useEffect(() => {
    let active = true;
    if (!roomCode) {
      return;
    }
  const handleConnect = async () => {
  try {
    const [user, token] = await Promise.all([
      getUser(),
      getToken(),
    ]);

    if (!active || !socket.connected) {
      return;
    }

    if (!user?.id || !token) {
      setError(
        "Your session is unavailable. Please log in again."
      );

      return;
    }

    currentUserIdRef.current = String(user.id);

setCurrentUserId(String(user.id));

    socket.emit("join-room", {
      roomCode,
      token,
    });

    console.log("Joining authenticated trip:", roomCode);
  } catch (error) {
    console.error(
      "Unable to join trip:",
      error
    );

    if (active) {
      setError("Unable to authenticate your session.");
    }
  }
};

const handleJoinError = (payload: {
  message: string;
}) => {
  if (!active) return;

  setRoomJoined(false);

  setError(
    payload?.message ||
      "Unable to join the trip."
  );
};
// ==========================================
// RECEIVE LEADERSHIP CHANGES
// ==========================================

const handleLeadershipState = (
  payload: LeadershipState
) => {
  if (
    !active ||
    !payload ||
    payload.roomCode !== roomCode
  ) {
    return;
  }
if (
  payload.phase === "ACTIVE" &&
  socket.connected
) {
  socket.emit("get-geofence-state", {
    roomCode,
  });
}

  setLeadership(payload);

  // Hide inactive geofence information
if (
  payload.phase === "RECONNECTING" ||
  payload.phase === "PAUSED" ||
  payload.phase === "STABILIZING"
) {
  setGeofence(null);

  setGeofenceAlert(null);

  setAmIOutside(false);
}
  const isCurrentLeader =
    payload.leaderId !== null &&
    payload.leaderId === currentUserIdRef.current;

  const canAdjust =
    isCurrentLeader &&
    (
      payload.phase === "ACTIVE" ||
      payload.phase === "STABILIZING"
    );

  // Close controls if leadership is lost
  if (!canAdjust) {
    setShowGeofenceControls(false);
  }

  console.log("👑 Leadership state received:", {
    leaderId: payload.leaderId,
    originalLeaderId: payload.originalLeaderId,
    isTemporary: payload.isTemporary,
    phase: payload.phase,
  });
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
              ? (geofenceViolationsRef.current[member.userId] ??
                previous[member.socketId]?.isOutside ??
                false)
              : (previous[member.socketId]?.isOutside ?? false),
          },
        };
        return updated;
      });
    };

    // ==========================================
// RECEIVE INITIAL GEOFENCE SNAPSHOT
// ==========================================

// ==========================================
// VALIDATE AND APPLY GEOFENCE VERSION
// ==========================================

const acceptGeofenceVersion = (
  version: number
): boolean => {

  if (
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    return false;
  }

  // Ignore older configuration
  if (version < geofenceVersionRef.current) {
    return false;
  }

  // Existing configuration
  if (version === geofenceVersionRef.current) {
    return true;
  }

  // New configuration received
  geofenceVersionRef.current = version;

  // Remove previous member statuses
  geofenceSequencesRef.current = {};

  geofenceViolationsRef.current = {};

  setAmIOutside(false);

  setGeofenceAlert(null);

  setGeofence(null);

  // Clear previous warning markers
  setMemberLocations((previous) => {
    const updated = { ...previous };

    for (const [socketId, member] of Object.entries(
      previous
    )) {
      updated[socketId] = {
        ...member,
        isOutside: false,
      };
    }

    return updated;
  });

  console.log(
    "🔄 New geofence version accepted:",
    version
  );

  return true;
};

// ==========================================
// HANDLE GEOFENCE RESET
// ==========================================

const handleGeofenceReset = (
  payload: GeofenceReset
) => {

  if (
    !active ||
    !payload ||
    payload.roomCode !== roomCode
  ) {
    return;
  }

  // Ignore duplicate or outdated resets
  if (
    payload.version <= geofenceVersionRef.current
  ) {
    return;
  }

  if (!acceptGeofenceVersion(payload.version)) {
    return;
  }

  const center = payload.center;

  if (
    !center ||
    payload.phase === "PAUSED" ||
    payload.phase === "RECONNECTING"
  ) {
    setGeofence(null);
    return;
  }

  if (
    !Number.isFinite(center.lat) ||
    !Number.isFinite(center.lng) ||
    Math.abs(center.lat) > 90 ||
    Math.abs(center.lng) > 180 ||
    !Number.isFinite(payload.radius) ||
    payload.radius < 50 ||
    payload.radius > 5000
  ) {
    return;
  }

  setGeofence({
    lat: center.lat,
    lng: center.lng,
    radius: payload.radius,
  });

  console.log("🔄 Geofence reset received:", {
    version: payload.version,
    radius: payload.radius,
    leaderId: payload.leaderId,
  });
};

// ==========================================
// RECEIVE VERSIONED GEOFENCE SNAPSHOT
// ==========================================

const handleGeofenceInit = (
  snapshot: GeofenceSnapshot
) => {

  if (
    !active ||
    !snapshot ||
    snapshot.roomCode !== roomCode ||
    !snapshot.members ||
    !snapshot.sequences
  ) {
    return;
  }

  if (!acceptGeofenceVersion(snapshot.version)) {
    return;
  }

  const violations = {
    ...geofenceViolationsRef.current,
  };

  for (const [userId, status] of Object.entries(
    snapshot.members
  )) {

    if (
      status !== "inside" &&
      status !== "outside"
    ) {
      continue;
    }

    const incomingSeq =
      snapshot.sequences[userId];

    if (
      !Number.isSafeInteger(incomingSeq) ||
      incomingSeq < 1
    ) {
      continue;
    }

    const currentSeq =
      geofenceSequencesRef.current[userId] ?? 0;

    // Preserve newer live updates
    if (incomingSeq <= currentSeq) {
      continue;
    }

    geofenceSequencesRef.current[userId] =
      incomingSeq;

    violations[userId] =
      status === "outside";
  }

  geofenceViolationsRef.current = violations;

  const myId = currentUserIdRef.current;

  setAmIOutside(
    myId !== null &&
    violations[myId] === true
  );

  setMemberLocations((previous) => {
    const updated = { ...previous };

    for (const [socketId, member] of Object.entries(
      previous
    )) {
      updated[socketId] = {
        ...member,

        isOutside: member.userId
          ? violations[member.userId] === true
          : false,
      };
    }

    return updated;
  });

  setGeofenceAlert((current) =>
    current && violations[current.userId]
      ? current
      : null
  );

  console.log(
    "📍 Geofence snapshot synchronized:",
    snapshot.version
  );
};
    // Receive the geofence center and radius from the backend.
    // Supports center: { lat, lng }, coords: { lat, lng }, or top-level lat/lng.
   // ==========================================
// SYNCHRONIZE SHARED GEOFENCE CIRCLE
// ==========================================

const handleGeofenceStateUpdate = (payload: {
  roomCode: string;
  version: number;
  radius: number;
  leaderId: string | null;

  center: {
    lat: number;
    lng: number;
  } | null;

  phase?: LeadershipPhase;
}) => {

  if (
    !active ||
    !payload ||
    payload.roomCode !== roomCode
  ) {
    return;
  }

  if (!acceptGeofenceVersion(payload.version)) {
    return;
  }

  if (
    !payload.center ||
    payload.phase === "PAUSED" ||
    payload.phase === "RECONNECTING"
  ) {
    setGeofence(null);
    return;
  }

  const { lat, lng } = payload.center;

  const radius = payload.radius;

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180 ||
    !Number.isFinite(radius) ||
    radius < 50 ||
    radius > 5000
  ) {
    return;
  }

  setGeofence({
    lat,
    lng,
    radius,
  });
};
    const handleConnectError = () => setSocketConnected(false);
    // ==========================================
// HANDLE CONFIRMED GEOFENCE EXIT ALERTS
// ==========================================

const handleAnomalyAlert = (payload: {
  roomCode: string;
  type: string;
  event: "EXIT" | "RETURN";
  userId: string;
  username?: string;
  message?: string;
  distance?: number;
  version: number;
  seq: number;
}) => {

  if (
    !active ||
    payload?.roomCode !== roomCode ||
    payload.type !== "geofence" ||
    payload.event !== "EXIT"
  ) {
    return;
  }

  // Ignore outdated configurations
  if (
    payload.version !== geofenceVersionRef.current
  ) {
    return;
  }

  // Ignore delayed member alerts
  if (
    payload.seq !==
    geofenceSequencesRef.current[payload.userId]
  ) {
    return;
  }

  // Ensure member is still outside
  if (
    geofenceViolationsRef.current[payload.userId]
      !== true
  ) {
    return;
  }

  const isMe =
    payload.userId === currentUserIdRef.current;

  setGeofenceAlert({
    userId: payload.userId,

    username:
      payload.username || "Trip member",

    message: isMe
      ? "You are outside the group geofence."
      : payload.message ||
        `${payload.username || "Trip member"} is outside the geofence.`,

    distance: payload.distance,
  });
};
    // ==========================================
// REAL-TIME GEOFENCE STATUS UPDATE
// ==========================================

const handleGeofenceUpdate = (payload: {
  roomCode: string;
  userId: string;
  isOutside: boolean;
  distance?: number;
  radius?: number;
 version: number;
seq: number;
}) => {

  if (
    !active ||
    !payload?.userId ||
    payload.roomCode !== roomCode ||
    typeof payload.isOutside !== "boolean"
  ) {
    return;
  }

  const userId = String(payload.userId);
  // Validate member update sequence
if (
  !Number.isSafeInteger(payload.seq) ||
  payload.seq < 1
) {
  return;
}

// Reject outdated geofence configurations
if (!acceptGeofenceVersion(payload.version)) {
  return;
}

const previousSeq =
  geofenceSequencesRef.current[userId] ?? 0;

// Ignore duplicated or older updates
if (payload.seq <= previousSeq) {
  return;
}

// Store latest accepted sequence
geofenceSequencesRef.current[userId] =
  payload.seq;

  // Store latest geofence status
  geofenceViolationsRef.current[userId] =
    payload.isOutside;

  // Update current user's status
  if (userId === currentUserIdRef.current) {
    setAmIOutside(payload.isOutside);
  }

  // Update other member markers
  setMemberLocations((previous) => {

    let changed = false;

    const updated = { ...previous };

    for (const [socketId, member] of Object.entries(
      previous
    )) {

      if (member.userId !== userId) {
        continue;
      }

      if (member.isOutside === payload.isOutside) {
        continue;
      }

      updated[socketId] = {
        ...member,
        isOutside: payload.isOutside,
      };

      changed = true;
    }

    return changed ? updated : previous;
  });

  // Remove warning after confirmed return
  if (!payload.isOutside) {
    setGeofenceAlert((current) =>
      current?.userId === userId
        ? null
        : current
    );
  }
};
  // ==========================================
// HANDLE SOCKET DISCONNECTION
// ==========================================

const handleDisconnect = () => {
  setSocketConnected(false);

  setRoomJoined(false);

  setRoomMembers({});

  setMemberLocations({});

  setGeofence(null);

  setLeadership(null);

  setShowGeofenceControls(false);

  setGeofenceAlert(null);
  setAmIOutside(false);

geofenceVersionRef.current = 0;

geofenceSequencesRef.current = {};

  console.log("🔌 Trip socket disconnected");
};
    const handleConnected = () => {
      setSocketConnected(true);
    };
    socket.on("connect", handleConnect);
    socket.on("join-error", handleJoinError);
    socket.on("connect", handleConnected);
    socket.on("room-users", handleRoomUsers);
    socket.on(
  "leadership-state",
  handleLeadershipState
);
    socket.on("user-joined", handleUserJoined);
    socket.on("user-left", handleUserLeft);
    socket.on("location-update", handleLocationUpdate);
    socket.on(
  "geofence-init",
  handleGeofenceInit
);
socket.on(
  "geofence-reset",
  handleGeofenceReset
);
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
      socket.off("join-error", handleJoinError);
      socket.off("connect", handleConnected);
      socket.off("room-users", handleRoomUsers);
      socket.off(
  "leadership-state",
  handleLeadershipState
);
      socket.off("user-joined", handleUserJoined);
      socket.off("user-left", handleUserLeft);
      socket.off("location-update", handleLocationUpdate);
      socket.off(
  "geofence-init",
  handleGeofenceInit
);socket.off(
  "geofence-reset",
  handleGeofenceReset
);
      socket.off("geofence-state-update", handleGeofenceStateUpdate);
      socket.off("connect_error", handleConnectError);
      socket.off("anomaly-alert", handleAnomalyAlert);
      socket.off("geofence-update", handleGeofenceUpdate);
      socket.off("disconnect", handleDisconnect);
      socket.disconnect();
    };
  }, [roomCode]);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!myLocation) return;
    setExpired(false);
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, myLocation.timestamp + 15000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [myLocation]);
  const fix = expired ? null : myLocation;
  useEffect(() => {
    if (mapLoaded && follow && preview && !fix)
      mapRef.current?.animateCamera(
        {
          center: {
            latitude: preview.coords.latitude,
            longitude: preview.coords.longitude,
          },
          zoom: 16,
          pitch: 40,
        },
        { duration: 350 },
      );
  }, [mapLoaded, follow, preview, fix]);
  const { route, progress, status, retryNow } = useTripNavigation(
    trip?.destination,
    fix,
  );
  const road = useMemo(() => route?.coordinates ?? [], [route]);
  // Determine which portion of the route to display
  const visibleRoad = useMemo(() => {
    if (!route) return [];

    // Show complete route in overview mode
    if (!follow) {
      return route.coordinates;
    }

    // Wait for valid navigation progress
    if (!progress || progress.isOffRoute) {
      return [];
    }

    // Show only the upcoming road
    return getRemainingRoute(route, progress);
  }, [route, progress, follow]);
  const next = progress?.nextStep;
  const arrived = progress?.hasArrived;
  const banner = !fix
    ? gpsError ||
      (preview
        ? "Last known location"
        : expired
          ? "GPS signal lost"
          : "Finding your location…")
    : arrived
      ? "End of driving route"
      : progress
        ? formatDistance(progress.distanceToNextTurn)
        : status;
  const instruction = arrived
    ? "Route complete"
    : progress
      ? next?.type === "arrive" || !next
        ? "Continue to destination"
        : next.instruction
      : !fix
        ? "Waiting for live GPS · Tap to retry"
        : "SyncFleet · " + roomCode;
  // ==========================================
  // SMART DRIVING CAMERA
  // ==========================================

  const [heading, setHeading] = useState(0);

  const hasHeading = useRef(false);

  const smoothedSpeed = useRef(0);
  const lastSpeedTimestamp = useRef<number | null>(null);

  useEffect(() => {
    if (!fix) return;

    const currentSpeed = Math.max(0, fix.speed ?? 0);

    // Smooth incoming speed readings
    if (lastSpeedTimestamp.current !== fix.timestamp) {
      smoothedSpeed.current =
        lastSpeedTimestamp.current === null
          ? currentSpeed
          : smoothedSpeed.current * 0.6 + currentSpeed * 0.4;

      lastSpeedTimestamp.current = fix.timestamp;
    }

    let targetHeading = lastHeading.current;

    // Prefer GPS heading when moving
    if (currentSpeed > 1.5 && fix.heading !== null && fix.heading >= 0) {
      targetHeading = fix.heading;
    }

    // Otherwise use upcoming road direction
    else if (visibleRoad.length >= 2 && follow) {
      const nextRoadPoint = visibleRoad.find(
        (point) => calculateDistance(visibleRoad[0], point) >= 10,
      );

      if (nextRoadPoint) {
        targetHeading = calculateBearing(visibleRoad[0], nextRoadPoint);
      }
    }

    // Smooth the rotation
    const newHeading = hasHeading.current
      ? smoothHeading(lastHeading.current, targetHeading)
      : targetHeading;

    hasHeading.current = true;

    lastHeading.current = newHeading;

    setHeading(newHeading);

    if (!mapLoaded || !follow) return;

    // Get speed-based camera settings
    const cameraConfig = getCameraConfig(
      smoothedSpeed.current,
      progress?.distanceToNextTurn ?? Infinity,
    );

    // Determine how far ahead the camera should look
    const speedKmh = currentSpeed * 3.6;

    let lookAheadDistance = 20;

    if (speedKmh > 80) {
      lookAheadDistance = 100;
    } else if (speedKmh > 50) {
      lookAheadDistance = 70;
    } else if (speedKmh > 20) {
      lookAheadDistance = 45;
    }

    // Reduce look-ahead near a turn
    if (progress && progress.distanceToNextTurn < 120) {
      lookAheadDistance = Math.min(lookAheadDistance, 20);
    }

    const cameraCenter = getForwardCoordinate(
      {
        latitude: fix.latitude,
        longitude: fix.longitude,
      },
      newHeading,
      lookAheadDistance,
    );

    // Animate camera smoothly
    mapRef.current?.animateCamera(
      {
        center: cameraCenter,

        heading: newHeading,

        pitch: cameraConfig.pitch,

        zoom: cameraConfig.zoom,
      },
      {
        duration: 1000,
      },
    );
  }, [fix, follow, mapLoaded, progress, visibleRoad]);
  // GPS updates drive the camera independently of network broadcasts.
  useEffect(() => {
    if (!socketConnected || !roomJoined) {
      sent.current = 0;
      return;
    }
    if (
      !fix ||
      !roomCode ||
      !socket.connected ||
      Date.now() - fix.timestamp > 15000
    )
      return;
    if (Date.now() - sent.current < 2900) return;
    sent.current = Date.now();
    socket.volatile.emit("location-update", {
      roomCode,
      coords: { lat: fix.latitude, lng: fix.longitude },
    });
  }, [fix, roomCode, socketConnected, roomJoined]);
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
  const start = { latitude: source.lat, longitude: source.lon };
  const end = { latitude: destination.lat, longitude: destination.lon };
  // ==========================================
// LEADERSHIP PERMISSIONS
// ==========================================

const isCurrentLeader =
  leadership?.roomCode === roomCode &&
  currentUserId !== null &&
  leadership?.leaderId === currentUserId;

const isTemporaryLeader =
  isCurrentLeader &&
  leadership?.isTemporary === true;

const canAdjustGeofence =
  socketConnected &&
  roomJoined &&
  isCurrentLeader &&
  (
    leadership?.phase === "ACTIVE" ||
    leadership?.phase === "STABILIZING"
  );
  const others = Object.values(memberLocations).filter(
    (m) => m.socketId !== socket.id && roomMembers[m.socketId]?.online,
  );
  const focusMemberOnMap = (member: RoomMember) => {
    if (!member.online || !mapLoaded) return;
    const self = member.socketId === socket.id;
    const coords = memberLocations[member.socketId]?.coords;
    if (self) {
      if (!fix) return;
      setFollow(true);
    } else if (coords) {
      setFollow(false);
      mapRef.current?.animateCamera(
        {
          center: { latitude: coords.lat, longitude: coords.lng },
          pitch: 0,
          heading: 0,
          zoom: 16,
        },
        { duration: 650 },
      );
    } else return;
    setShowMembers(false);
  };
  function overview() {
    setFollow(false);
    const points = [
      start,
      end,
      ...road,
      ...others.map((m) => ({
        latitude: m.coords.lat,
        longitude: m.coords.lng,
      })),
    ];
    if (fix) points.push({ latitude: fix.latitude, longitude: fix.longitude });
    mapRef.current?.fitToCoordinates(points, {
      edgePadding: { top: 140, left: 45, right: 45, bottom: 165 },
      animated: true,
    });
  }
  return (
    <View style={[styles.container, { marginTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={styles.map}
        initialRegion={{
          latitude: fix?.latitude ?? preview?.coords.latitude ?? start.latitude,
          longitude:
            fix?.longitude ?? preview?.coords.longitude ?? start.longitude,
          latitudeDelta: 0.025,
          longitudeDelta: 0.025,
        }}
        onMapReady={() => setMapLoaded(true)}
        onPanDrag={() => setFollow(false)}
        onRegionChangeComplete={(_, details) => {
          if (details?.isGesture) setFollow(false);
        }}
        mapPadding={{ top: 96, left: 0, right: 0, bottom: 135 + insets.bottom }}
        customMapStyle={[
          { featureType: "poi", stylers: [{ visibility: "off" }] },
          { featureType: "transit", stylers: [{ visibility: "off" }] },
        ]}
        toolbarEnabled={false}
        showsCompass={false}
        zoomControlEnabled={false}
      >
        {visibleRoad.length > 1 && (
          <>
            <Polyline
              coordinates={visibleRoad}
              strokeWidth={11}
              strokeColor="#FFFFFF"
              zIndex={1}
            />

            {/* Main navigation route */}
            <Polyline
              coordinates={visibleRoad}
              strokeWidth={7}
              strokeColor="#2563EB"
              zIndex={2}
            />
          </>
        )}
       {geofence && leadership?.phase === "ACTIVE" && (
          <Circle
            center={{ latitude: geofence.lat, longitude: geofence.lng }}
            radius={geofence.radius}
            fillColor="#00806012"
            strokeColor="#00806099"
            strokeWidth={2}
          />
        )}
        {!follow && (
          <Marker
            coordinate={start}
            title="Trip start"
            description={source.displayName}
            pinColor="green"
          />
        )}
        <Marker
          coordinate={end}
          title="Destination"
          description={destination.displayName}
        />
        {others.map((m) => (
          <Marker
            key={m.socketId}
            coordinate={{ latitude: m.coords.lat, longitude: m.coords.lng }}
            title={m.username}
            description={
              m.isOutside
                ? "Outside geofence"
                : m.isCreator
                  ? "Trip leader"
                  : "Trip member"
            }
            pinColor={m.isOutside ? "red" : m.isCreator ? "purple" : "orange"}
          />
        ))}
        {preview && !fix && (
          <Marker
            coordinate={{
              latitude: preview.coords.latitude,
              longitude: preview.coords.longitude,
            }}
            title="Last known position"
            pinColor="gray"
          />
        )}
        {fix && (
          <Marker
            coordinate={{
              latitude: fix.latitude,
              longitude: fix.longitude,
            }}
            anchor={{ x: 0.5, y: 0.5 }}
            flat={false}
            rotation={follow ? 0 : heading}
            zIndex={100}
            title="You"
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                backgroundColor: "#2563EB",
                borderWidth: 3,
                borderColor: "#FFFFFF",
                justifyContent: "center",
                alignItems: "center",
                elevation: 6,
              }}
            >
              <Text
                style={{
                  fontSize: 27,
                  color: "#FFFFFF",
                  fontWeight: "bold",
                  textAlign: "center",
                  lineHeight: 32,
                }}
              >
                ▲
              </Text>
            </View>
          </Marker>
        )}
      </MapView>
      <Pressable
        accessibilityRole={
          !fix || status.startsWith("Route unavailable") ? "button" : undefined
        }
        onPress={() => {
          if (fix) retryNow();
          else {
            setGpsError("");
            setPreview(null);
            retryGPS((n) => n + 1);
          }
        }}
        style={styles.turnCard}
      >
        <Text style={styles.arrow}>
          {arrived ? "⚑" : progress ? getManeuverIcon(next ?? null) : "◎"}
        </Text>
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            style={styles.turnDistance}
          >
            {banner}
          </Text>
          <Text numberOfLines={2} style={styles.turnLabel}>
            {instruction}
          </Text>
        </View>
      </Pressable>
      {geofenceAlert && (
        <Animated.View
          style={[styles.geofenceWarning, { opacity: warningOpacity }]}
        >
          <Text style={styles.geofenceWarningIcon}>⚠️</Text>
          <View style={styles.geofenceWarningContent}>
            <Text style={styles.geofenceWarningTitle}>GEOFENCE WARNING</Text>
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
        accessibilityLabel="Leave drive"
        onPress={() => router.back()}
        style={{
          position: "absolute",
          top: 112,
          left: 12,
          borderRadius: 24,
          backgroundColor: "white",
          padding: 14,
          elevation: 5,
        }}
      >
        <Text style={{ fontWeight: "700" }}>‹ Exit</Text>
      </Pressable>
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
      {showMembers && (
        <View style={styles.membersPanel}>
          <Text style={styles.membersTitle}>
            Trip Members ({Object.keys(roomMembers).length})
          </Text>
          {leadership && (
  <View
    style={{
      backgroundColor:
        leadership.phase === "ACTIVE"
          ? "#DCFCE7"
          : "#FEF3C7",

      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 12,
      marginBottom: 12,
    }}
  >
    <Text
      style={{
        fontSize: 13,
        fontWeight: "700",

        color:
          leadership.phase === "ACTIVE"
            ? "#166534"
            : "#92400E",
      }}
    >
      {leadership.phase === "RECONNECTING"
        ? "⏳ Waiting for leader to reconnect"

        : leadership.phase === "PAUSED"
        ? "📡 Waiting for leader GPS"

        : leadership.phase === "STABILIZING"
        ? "🔄 Updating geofence"

        : isTemporaryLeader
        ? "🛡️ You are the temporary leader"

        : isCurrentLeader
        ? "👑 You are the trip leader"

        : "🟢 Group tracking active"}
    </Text>
  </View>
)}
          {geofence && (
            <View style={{ paddingVertical: 8 }}>
              <View style={styles.geofenceDot} />
              <Text style={styles.geofenceBadgeText}>
                Geofence ·{" "}
                {geofence.radius >= 1000
                  ? `${(geofence.radius / 1000).toFixed(1)} km`
                  : `${Math.round(geofence.radius)} m`}
              </Text>
            </View>
          )}
          {amIOutside &&
  leadership?.phase === "ACTIVE" &&
  !isCurrentLeader && (
    <View
      style={{
        backgroundColor: "#FEF3C7",
        borderColor: "#F59E0B",
        borderWidth: 1,
        padding: 12,
        borderRadius: 12,
        marginBottom: 12,
      }}
    >
      <Text
        style={{
          color: "#92400E",
          fontSize: 14,
          fontWeight: "700",
        }}
      >
        ⚠️ You are outside the group geofence
      </Text>

      <Text
        style={{
          color: "#A16207",
          fontSize: 12,
          marginTop: 4,
        }}
      >
        Check your distance from the group leader.
      </Text>
    </View>
  )}
         {canAdjustGeofence && (
            <View style={{ alignItems: "flex-start", marginBottom: 8 }}>
              <Pressable
                style={styles.geofenceControlButton}
                onPress={() => setShowGeofenceControls((visible) => !visible)}
              >
                <Text style={styles.geofenceControlText}>Adjust fence</Text>
              </Pressable>
              {showGeofenceControls && geofence && (
                <View style={styles.radiusAdjuster}>
                  <Pressable
                    style={styles.radiusButton}
                   onPress={() => {
  if (
    !canAdjustGeofence ||
    !socket.connected
  ) {
    return;
  }

  const radius = Math.max(
    50,
    geofence.radius - 50
  );

  if (radius === geofence.radius) return;

  socket.emit("geofence-radius-update", {
    roomCode,
    radius,
  });
}}
                  >
                    <Text style={styles.radiusButtonText}>−</Text>
                  </Pressable>
                  <Text style={styles.radiusValue}>
                    {Math.round(geofence.radius)} m
                  </Text>
                  <Pressable
                    style={styles.radiusButton}
                    onPress={() => {
  if (
    !canAdjustGeofence ||
    !socket.connected
  ) {
    return;
  }

  const radius = Math.min(
    5000,
    geofence.radius + 50
  );

  if (radius === geofence.radius) return;

  socket.emit("geofence-radius-update", {
    roomCode,
    radius,
  });
}}
                  >
                    <Text style={styles.radiusButtonText}>+</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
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
      <View
        style={[
          styles.locationPanel,
          {
            bottom: insets.bottom + 12,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800", fontSize: 20, color: "#075947" }}>
            {fix?.speed != null ? Math.round(fix.speed * 3.6) : "—"} km/h
          </Text>
          <Text style={styles.connectionText}>
            {!socketConnected
              ? "Offline"
              : !roomJoined
                ? "Joining trip…"
                : "Connected · " + others.length + " others on map"}
          </Text>
          <Text
            numberOfLines={2}
            style={{ color: "#075947", fontSize: 16, fontWeight: "700" }}
          >
            {progress && !arrived
              ? formatDuration(progress.remainingDuration) +
                " · " +
                formatDistance(progress.remainingDistance) +
                " · ETA " +
                getArrivalTime(progress.remainingDuration)
              : arrived
                ? "Route complete"
                : trip.destination.displayName}
          </Text>
        </View>
        <Pressable
          disabled={!mapLoaded}
          onPress={follow ? overview : () => setFollow(true)}
          style={{
            backgroundColor: "#00684e",
            borderRadius: 24,
            paddingHorizontal: 14,
            minHeight: 48,
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "white", fontWeight: "700" }}>
            {follow ? "Overview" : "Recenter"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  turnCard: {
    position: "absolute",
    top: 8,
    left: 10,
    right: 10,
    height: 94,
    backgroundColor: "#00664b",
    borderRadius: 19,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 17,
    gap: 15,
    elevation: 6,
  },
  arrow: { fontSize: 37, fontWeight: "800", color: "white" },
  turnDistance: { fontSize: 22, fontWeight: "800", color: "white" },
  turnLabel: { fontSize: 16, fontWeight: "600", color: "white" },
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
    top: 112,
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
    top: 160,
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
    top: 202,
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
  radiusValue: {
    color: "#334155",
    fontSize: 13,
    fontWeight: "700",
    paddingHorizontal: 10,
  },
  membersPanel: {
    position: "absolute",
    top: 158,
    left: 12,
    right: 12,
    maxHeight: "45%",
    zIndex: 15,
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
    top: 210,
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
