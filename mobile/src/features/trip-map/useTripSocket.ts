import {
  useState,
  useEffect,
  useRef,
  useMemo,
} from "react";

import {
  LOCAL_GPS_STALE_MS,
  LOCATION_EMIT_INTERVAL,
  validCoordinates,
} from "./map.config";

import type {
  RoomMember,
  MemberLocation,
} from "./map.types";

import type {
  GPSLocation,
} from "../../services/location";

import {
  getUser,
  getToken,
} from "../../services/storage";

import { socket } from "../../services/socket";

import { useGeofence } from "./useGeofence";

import {
  createLocationSender,
  type GPSReceiver,
} from "../../services/locationSender";

export function useTripSocket(
  roomCode: string,
  fix: GPSLocation | null,
  now: number,

  gpsSenderRef?: {
    current: GPSReceiver | null;
  }
) {
  // ========================================
  // SOCKET STATES
  // ========================================

  const [error, setError] = useState("");

  const currentUserIdRef =
    useRef<string | null>(null);

  const sent = useRef(0);

  const [socketConnected, setSocketConnected] =
    useState(false);

  const [roomJoined, setRoomJoined] =
    useState(false);

  const [currentUserId, setCurrentUserId] =
    useState<string | null>(null);

  const [positions, setMemberLocations] =
    useState<Record<string, MemberLocation>>({});

  const [roomMembers, setRoomMembers] =
    useState<Record<string, RoomMember>>({});

  const [sosUsers, setSosUsers] =
    useState<Record<string, boolean>>({});

  // ========================================
  // GEOFENCE INTEGRATION
  // ========================================

  const fence = useGeofence(
    roomCode,
    currentUserId,
    currentUserIdRef,
    socketConnected && roomJoined,
    now
  );

  // ========================================
  // SOCKET CONNECTION
  // ========================================

  useEffect(() => {
    let active = true;

    if (!roomCode) return;

    // ==========================================
// DIRECT LOCATION SENDER
// ==========================================

const locationSender =
  createLocationSender(roomCode);

if (gpsSenderRef) {
  gpsSenderRef.current =
    locationSender.push;
}

    const gpsOrder: Record<string, number> = {};

    setRoomJoined(false);
    setMemberLocations({});
    setRoomMembers({});
    setSosUsers({});

    // ======================================
    // AUTHENTICATED JOIN
    // ======================================

    const handleConnect = async () => {
      const connection = socket.id;

      try {
        setSocketConnected(true);

        const [user, token] = await Promise.all([
          getUser(),
          getToken(),
        ]);

        // Ignore old or disconnected sessions

        if (
          !active ||
          !socket.connected ||
          connection !== socket.id
        ) {
          return;
        }

        if (!user?.id || !token) {
          setError(
            "Session unavailable. Please log in again."
          );

          return;
        }

        const id = String(user.id);

        currentUserIdRef.current = id;

        setCurrentUserId(id);

        socket.emit("join-room", {
          roomCode,
          token,
        });
      } catch (err) {
        console.error("Trip join failed:", err);

        if (active) {
          setError(
            "Unable to authenticate your session."
          );
        }
      }
    };

    // ======================================
    // CONNECTION ERRORS
    // ======================================

    const handleJoinError = (
      payload: { message?: string }
    ) => {
      if (!active) return;
       locationSender.disconnected();

      setRoomJoined(false);

      setError(
        payload?.message ||
        "Unable to join this trip."
      );
    };
   

    const handleConnectError = () => {
      setSocketConnected(false);
    };

    // ======================================
    // RECEIVE ROOM MEMBERS
    // ======================================

  // ==========================================
// SYNC ROOM MEMBERS
// Preserve disconnected users
// ==========================================

const handleRoomUsers = (
  users: RoomMember[] = []
) => {
  if (!active || !Array.isArray(users)) {
    return;
  }

  // Confirm current socket belongs to room

  const isMember = users.some(
    (member) =>
      member.socketId === socket.id &&
      String(member.userId) ===
        currentUserIdRef.current
  );

  if (!isMember) {
    locationSender.disconnected();

    setRoomJoined(false);

    return;
  }

  setError("");

  setRoomJoined(true);

  // Enable GPS transmission

  locationSender.joined();
  setRoomMembers((previous) => {
    const updated: Record<string, RoomMember> =
      {};

    const onlineUserIds = new Set(
      users
        .filter((user) => user.userId)
        .map((user) => String(user.userId))
    );

    // Preserve previously disconnected members

    for (const member of Object.values(previous)) {
      if (
        !member.online &&
        member.userId &&
        !onlineUserIds.has(
          String(member.userId)
        )
      ) {
        updated[member.socketId] = member;
      }
    }

    // Add currently connected users

    for (const user of users) {
      if (!user?.socketId) continue;

      updated[user.socketId] = {
        ...user,

        username:
          user.username || "Trip member",

        online: true,

        disconnectedAt: undefined,
      }
    }

    return updated;
  });
};

    // ======================================
    // MEMBER JOINED
    // ======================================

    // ==========================================
// MEMBER JOINED OR RECONNECTED
// ==========================================

const handleUserJoined = (
  user: RoomMember
) => {
  if (!user?.socketId) return;

  console.log(
    "Member joined:",
    user.username
  );

  setRoomMembers((previous) => {
    const updated = { ...previous };

    // Remove previous socket entry

    for (const [id, member] of Object.entries(
      updated
    )) {
      if (
        user.userId &&
        member.userId === user.userId &&
        id !== user.socketId
      ) {
        delete updated[id];
      }
    }

    updated[user.socketId] = {
      ...user,

      online: true,

      disconnectedAt: undefined,
    };

    return updated;
  });

  // Transfer cached coordinates to new socket

  setMemberLocations((previous) => {
    const updated = { ...previous };

    for (const [id, member] of Object.entries(
      previous
    )) {
      if (
        user.userId &&
        member.userId === user.userId &&
        id !== user.socketId
      ) {
        delete updated[id];

        if (!updated[user.socketId]) {
          updated[user.socketId] = {
            ...member,

            socketId: user.socketId,

            // Keep grey until fresh GPS arrives

            isDisconnected: true,
          };
        }
      }
    }

    return updated;
  });
};

   // ==========================================
// MEMBER DISCONNECTED
// Preserve last known location
// ==========================================

const handleUserLeft = (user: {
  socketId: string;
  userId?: string;
  username?: string;
}) => {
  if (!user?.socketId) return;

  const disconnectedAt = Date.now();

  console.log(
    "Member disconnected:",
    user.username || user.userId
  );

  // Preserve member information

  setRoomMembers((previous) => {
    const existing = previous[user.socketId];

    if (!existing) return previous;

    return {
      ...previous,

      [user.socketId]: {
        ...existing,

        online: false,

        disconnectedAt,
      },
    };
  });

  // Preserve last known GPS coordinates

  setMemberLocations((previous) => {
    const existing = previous[user.socketId];

    if (!existing) return previous;

    return {
      ...previous,

      [user.socketId]: {
        ...existing,

        isDisconnected: true,

        disconnectedAt,

        lastSeen: existing.receivedAt,

        isOutside: false,
      },
    };
  });

  delete gpsOrder[user.socketId];
};

    // ======================================
    // RECEIVE LIVE GPS LOCATIONS
    // ======================================

    const handleLocationUpdate = (
      payload: Pick<
        MemberLocation,
        | "socketId"
        | "username"
        | "userId"
        | "coords"
        | "isCreator"
        | "timestamp"
      > & {
        serverNow?: number;
      }
    ) => {
      if (
        !active ||
        !payload?.socketId ||
        !payload?.coords
      ) {
        return;
      }

      // Ignore own GPS echo

      if (
        payload.socketId === socket.id ||
        (
          payload.userId &&
          String(payload.userId) ===
            currentUserIdRef.current
        )
      ) {
        return;
      }

      const lat = payload.coords.lat;
      const lng = payload.coords.lng;

      if (!validCoordinates(lat, lng)) {
        return;
      }

      const timestamp = Number(payload.timestamp);

      // Ignore old location updates

      if (Number.isFinite(timestamp)) {
        if (
          timestamp <=
          (gpsOrder[payload.socketId] ?? 0)
        ) {
          return;
        }

        gpsOrder[payload.socketId] = timestamp;
      }

      const userId = payload.userId
        ? String(payload.userId)
        : undefined;

      // Calculate location age

      const age =
        Number.isFinite(payload.serverNow) &&
        Number.isFinite(timestamp)
          ? Math.max(
              0,
              Number(payload.serverNow) - timestamp
            )
          : 0;

     const member: MemberLocation = {
  socketId: payload.socketId,

  userId,

  username:
    payload.username || "Trip member",

  coords: {
    lat,
    lng,
  },

  isCreator: payload.isCreator,

  timestamp,

  receivedAt: Date.now() - age,

  lastSeen: Date.now() - age,

  isDisconnected: false,

  disconnectedAt: undefined,
};
     setMemberLocations((previous) => {
  const updated = { ...previous };

  // Remove old socket markers for same user

  if (member.userId) {
    for (const [id, existing] of Object.entries(
      updated
    )) {
      if (
        existing.userId === member.userId &&
        id !== member.socketId
      ) {
        delete updated[id];
      }
    }
  }

  updated[member.socketId] = member;

  return updated;
});
    };

    // ======================================
    // INITIAL SOS SNAPSHOT
    // ======================================

    const handleSosUsers = (
      payload: {
        roomCode: string;
        ids: string[];
      }
    ) => {
      if (
        payload?.roomCode !== roomCode ||
        !Array.isArray(payload.ids)
      ) {
        return;
      }

      const updated: Record<string, boolean> =
        {};

      for (const id of payload.ids) {
        updated[String(id)] = true;
      }

      setSosUsers(updated);
    };

    // ======================================
    // RECEIVE SOS
    // ======================================

    const handleSOS = (
      payload: { userId: string }
    ) => {
      if (!payload?.userId) return;

      setSosUsers((previous) => ({
        ...previous,
        [payload.userId]: true,
      }));
    };

    // ======================================
    // CLEAR SOS
    // ======================================

    const handleSOSCleared = (
      payload: { userId: string }
    ) => {
      if (!payload?.userId) return;

      setSosUsers((previous) => ({
        ...previous,
        [payload.userId]: false,
      }));
    };

    // ======================================
    // DISCONNECTION HANDLING
    // ======================================

   const handleDisconnect = (reason: string) => {
  console.log(
    "🔴 Mobile socket disconnected",
    "| Reason:",
    reason,
    "| Auto reconnect:",
    socket.active,
    "| Time:",
    new Date().toLocaleTimeString()
  );
      locationSender.disconnected();
      setSocketConnected(false);
      setRoomJoined(false);

      setRoomMembers({});
      setMemberLocations({});
      setSosUsers({});

      sent.current = 0;

      for (const key of Object.keys(gpsOrder)) {
        delete gpsOrder[key];
      }
    };

    // ======================================
    // REGISTER SOCKET LISTENERS
    // ======================================

    socket.on("connect", handleConnect);

    socket.on(
      "connect_error",
      handleConnectError
    );

    socket.on("join-error", handleJoinError);

    socket.on("room-users", handleRoomUsers);

    socket.on("user-joined", handleUserJoined);

    socket.on("user-left", handleUserLeft);

    socket.on(
      "location-update",
      handleLocationUpdate
    );

    socket.on("sos-users", handleSosUsers);

    socket.on("user-sos", handleSOS);

    socket.on(
      "user-sos-cleared",
      handleSOSCleared
    );

    socket.on("disconnect", handleDisconnect);

    // Connect socket or reuse existing connection

    if (socket.connected) {
      void handleConnect();
    } else {
      socket.connect();
    }

    // ======================================
    // CLEANUP SOCKET LISTENERS
    // ======================================

    return () => {
      active = false;
      locationSender.stop();

if (
  gpsSenderRef &&
  gpsSenderRef.current === locationSender.push
) {
  gpsSenderRef.current = null;
}

      socket.off("connect", handleConnect);

      socket.off(
        "connect_error",
        handleConnectError
      );

      socket.off("join-error", handleJoinError);

      socket.off("room-users", handleRoomUsers);

      socket.off(
        "user-joined",
        handleUserJoined
      );

      socket.off("user-left", handleUserLeft);

      socket.off(
        "location-update",
        handleLocationUpdate
      );

      socket.off("sos-users", handleSosUsers);

      socket.off("user-sos", handleSOS);

      socket.off(
        "user-sos-cleared",
        handleSOSCleared
      );

      socket.off("disconnect", handleDisconnect);

      socket.disconnect();
    };
  }, [roomCode,gpsSenderRef]);

  // ========================================
  // SEND GPS LOCATION TO BACKEND
  // ========================================

 // ========================================
// LOCATION TRANSMISSION FALLBACK
// ========================================

useEffect(() => {
  // Android already uses direct GPS sender

  if (gpsSenderRef) return;

  // Preserve existing fallback

  if (!socketConnected || !roomJoined) {
    sent.current = 0;

    return;
  }

  if (
    !fix ||
    !roomCode ||
    !socket.connected ||
    Date.now() - fix.timestamp >
      LOCAL_GPS_STALE_MS
  ) {
    return;
  }

  if (
    Date.now() - sent.current <
    LOCATION_EMIT_INTERVAL
  ) {
    return;
  }

  sent.current = Date.now();

  socket.volatile.emit("location-update", {
    roomCode,

    coords: {
      lat: fix.latitude,
      lng: fix.longitude,
    },
  });
}, [
  fix,
  roomCode,
  socketConnected,
  roomJoined,
  gpsSenderRef,
]);

 // ==========================================
// OPTIMIZED MEMBER LOCATIONS
// ==========================================

const outside = fence.outside;

const memberLocations = useMemo(() => {
  const result: Record<
    string,
    MemberLocation
  > = {};

  for (const [id, member] of Object.entries(
    positions
  )) {
    result[id] = {
      ...member,

      isOutside:
        outside[member.userId ?? ""] === true,
    };
  }

  return result;
}, [positions, outside]);

// ==========================================
// MEMOIZED VISIBLE MEMBERS
// ==========================================

const currentSocketId = socket.id;

const others = useMemo(() => {
  return Object.values(
    memberLocations
  ).filter((member) => {
    // Exclude current socket

    if (
      member.socketId === currentSocketId
    ) {
      return false;
    }

    // Exclude current user

    if (
      member.userId &&
      member.userId === currentUserId
    ) {
      return false;
    }

    // Preserve disconnected member markers

    return (
      roomMembers[member.socketId]?.online ||
      member.isDisconnected === true
    );
  });
}, [
  memberLocations,
  roomMembers,
  currentUserId,
  currentSocketId,
]);

// ==========================================
// MEMOIZED MEMBER STATISTICS
// ==========================================

const {
  onlineCount,
  offlineCount,
} = useMemo(() => {
  let online = 0;

  let offline = 0;

  for (const member of Object.values(
    roomMembers
  )) {
    if (member.online) {
      online++;
    } else {
      offline++;
    }
  }

  return {
    onlineCount: online,
    offlineCount: offline,
  };
}, [roomMembers]);

  // ========================================
  // EXPOSE SOCKET AND GEOFENCE STATE
  // ========================================

return {
  ...fence,

  roomMembers,

  memberLocations,

  socketConnected,

  roomJoined,

  currentUserId,

  others,

  onlineCount,

  offlineCount,

  sosUsers,

  error,
};
}

// Shared type for UI components

export type TripSession =
  ReturnType<typeof useTripSocket>;