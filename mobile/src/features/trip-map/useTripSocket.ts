import {
  useState,
  useEffect,
  useRef,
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

export function useTripSocket(
  roomCode: string,
  fix: GPSLocation | null,
  now: number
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

    const handleRoomUsers = (
      users: RoomMember[] = []
    ) => {
      if (!active || !Array.isArray(users)) {
        return;
      }

      setError("");
      setRoomJoined(true);

      const updated: Record<string, RoomMember> =
        {};

      for (const user of users) {
        if (!user?.socketId) continue;

        updated[user.socketId] = {
          ...user,
          username: user.username || "Trip member",
          online: true,
        };
      }

      setRoomMembers(updated);
    };

    // ======================================
    // MEMBER JOINED
    // ======================================

    const handleUserJoined = (
      user: RoomMember
    ) => {
      if (!user?.socketId) return;

      setRoomMembers((previous) => ({
        ...previous,

        [user.socketId]: {
          ...user,
          online: true,
        },
      }));
    };

    // ======================================
    // MEMBER LEFT
    // ======================================

    const handleUserLeft = (
      user: { socketId: string }
    ) => {
      if (!user?.socketId) return;

      setRoomMembers((previous) => {
        const updated = { ...previous };

        delete updated[user.socketId];

        return updated;
      });

      setMemberLocations((previous) => {
        const updated = { ...previous };

        delete updated[user.socketId];

        return updated;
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
      };

      setMemberLocations((previous) => ({
        ...previous,
        [member.socketId]: member,
      }));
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

    const handleDisconnect = () => {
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
  }, [roomCode]);

  // ========================================
  // SEND GPS LOCATION TO BACKEND
  // ========================================

  useEffect(() => {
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

    // Prevent excessive location transmissions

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
  ]);

  // ========================================
  // MERGE LOCATIONS AND GEOFENCE STATUS
  // ========================================

  const memberLocations: Record<
    string,
    MemberLocation
  > = {};

  for (const [id, member] of Object.entries(
    positions
  )) {
    memberLocations[id] = {
      ...member,

      isOutside:
        fence.outside[member.userId ?? ""] === true,
    };
  }

  // Only show online members with locations

  const others = Object.values(
    memberLocations
  ).filter(
    (member) =>
      member.socketId !== socket.id &&
      roomMembers[member.socketId]?.online
  );

  const onlineCount = Object.values(
    roomMembers
  ).filter(
    (member) => member.online
  ).length;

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
    sosUsers,
    error,
  };
}

// Shared type for UI components

export type TripSession =
  ReturnType<typeof useTripSocket>;