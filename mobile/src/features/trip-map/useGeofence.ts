import {
  useState,
  useEffect,
  useRef,
  type RefObject,
} from "react";

import {
  GPS_STALE_MS,
  MIN_RADIUS,
  MAX_RADIUS,
  validCoordinates,
} from "./map.config";

import type {
  LeadershipState,
  Geofence,
  GeofenceUpdate,
  GeofenceSnapshot,
  GeofenceState,
  GeofenceAlert,
  Notice,
} from "./map.types";

import { socket } from "../../services/socket";

export function useGeofence(
  roomCode: string,
  currentUserId: string | null,
  currentUserIdRef: RefObject<string | null>,
  connected: boolean,
  now: number
) {
  // ========================================
  // GEOFENCE REFERENCES
  // ========================================

  const geofenceViolationsRef =
    useRef<Record<string, boolean>>({});

  const geofenceVersionRef = useRef(0);

  const geofenceSequencesRef =
    useRef<Record<string, number>>({});

  const centerTimestampRef = useRef(0);

  const latestLeadershipRef =
    useRef<LeadershipState | null>(null);

  const pendingRadiusRef =
    useRef<number | null>(null);

  const radiusTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  // ========================================
  // GEOFENCE STATES
  // ========================================

  const [checkedAt, setCheckedAt] =
    useState<Record<string, number>>({});

  const [leadership, setLeadership] =
    useState<LeadershipState | null>(null);

  const [geofence, setGeofence] =
    useState<Geofence | null>(null);

  const [outside, setOutside] =
    useState<Record<string, boolean>>({});

  const [
    showGeofenceControls,
    setShowGeofenceControls,
  ] = useState(false);

  const [radiusUpdating, setRadiusUpdating] =
    useState(false);

  const [notices, setNotices] =
    useState<Notice[]>([]);

  // ========================================
  // FINISH RADIUS UPDATE
  // ========================================

  function finishRadiusUpdate() {
    if (radiusTimerRef.current) {
      clearTimeout(radiusTimerRef.current);
      radiusTimerRef.current = null;
    }

    pendingRadiusRef.current = null;
    setRadiusUpdating(false);
  }

  // ========================================
  // GEOFENCE SOCKET LISTENERS
  // ========================================

  useEffect(() => {
    let active = true;

    if (!roomCode) return;

    const announced: Record<string, number> = {};

    // Reset state when entering or leaving a room

    const clearFence = () => {
      geofenceVersionRef.current = 0;
      geofenceSequencesRef.current = {};
      geofenceViolationsRef.current = {};
      centerTimestampRef.current = 0;
      latestLeadershipRef.current = null;

      setCheckedAt({});
      setLeadership(null);
      setGeofence(null);
      setNotices([]);
      setOutside({});
      setShowGeofenceControls(false);

      finishRadiusUpdate();

      for (const key of Object.keys(announced)) {
        delete announced[key];
      }
    };

    clearFence();

    // ======================================
    // LEADERSHIP MANAGEMENT
    // ======================================

    const handleLeadershipState = (
      payload: LeadershipState
    ) => {
      if (
        !active ||
        payload?.roomCode !== roomCode
      ) {
        return;
      }

      const previous = latestLeadershipRef.current;

      latestLeadershipRef.current = payload;

      setLeadership(payload);

      const isLeader =
        payload.leaderId !== null &&
        payload.leaderId === currentUserIdRef.current;

      const canAdjust =
        isLeader &&
        (
          payload.phase === "ACTIVE" ||
          payload.phase === "STABILIZING"
        );

      // Remove permissions when leadership changes

      if (!canAdjust) {
        setShowGeofenceControls(false);
        finishRadiusUpdate();
      }

      // Hide inactive geofence

      if (payload.phase !== "ACTIVE") {
        setGeofence(null);
        setNotices([]);
        setOutside({});
      }

      // Request fresh state after leadership recovery

      if (
        previous &&
        payload.phase === "ACTIVE" &&
        (
          previous.phase !== "ACTIVE" ||
          previous.leaderId !== payload.leaderId
        ) &&
        socket.connected
      ) {
        socket.emit("get-geofence-state", {
          roomCode,
        });
      }
    };

    // ======================================
    // CONFIGURATION VERSION CONTROL
    // ======================================

    const acceptGeofenceVersion = (
      version: number
    ) => {
      if (
        !Number.isSafeInteger(version) ||
        version < 1
      ) {
        return false;
      }

      // Ignore outdated configurations

      if (version < geofenceVersionRef.current) {
        return false;
      }

      if (version === geofenceVersionRef.current) {
        return true;
      }

      // New configuration

      geofenceVersionRef.current = version;
      geofenceSequencesRef.current = {};
      geofenceViolationsRef.current = {};
      centerTimestampRef.current = 0;

      setCheckedAt({});
      setOutside({});
      setGeofence(null);
      setNotices([]);

      return true;
    };

    // ======================================
    // INITIAL GEOFENCE SNAPSHOT
    // ======================================

    const handleGeofenceInit = (
      snapshot: GeofenceSnapshot
    ) => {
      if (
        !active ||
        snapshot?.roomCode !== roomCode ||
        !snapshot.members ||
        !snapshot.sequences
      ) {
        return;
      }

      if (
        !acceptGeofenceVersion(snapshot.version)
      ) {
        return;
      }

      const times: Record<string, number> = {};

      const violations = {
        ...geofenceViolationsRef.current,
      };

      for (const [id, status] of Object.entries(
        snapshot.members
      )) {
        const seq = snapshot.sequences[id];

        if (
          !Number.isSafeInteger(seq) ||
          seq < 1 ||
          seq <=
            (geofenceSequencesRef.current[id] ?? 0)
        ) {
          continue;
        }

        if (
          status !== "inside" &&
          status !== "outside"
        ) {
          continue;
        }

        geofenceSequencesRef.current[id] = seq;

        violations[id] = status === "outside";

        const checked = snapshot.checkedAt?.[id];

        const age =
          checked !== undefined &&
          snapshot.serverNow !== undefined
            ? Math.max(
                0,
                snapshot.serverNow - checked
              )
            : 0;

        times[id] = Date.now() - age;
      }

      setCheckedAt((old) => ({
        ...old,
        ...times,
      }));

      geofenceViolationsRef.current = {
        ...violations,
      };

      setOutside(violations);
    };

    // ======================================
    // SHARED GEOFENCE CIRCLE
    // ======================================

    const handleGeofenceStateUpdate = (
      payload: GeofenceState
    ) => {
      if (
        !active ||
        payload?.roomCode !== roomCode
      ) {
        return;
      }

      if (
        !acceptGeofenceVersion(payload.version)
      ) {
        return;
      }

      // Ignore delayed center coordinates

      if (
        payload.centerTs &&
        payload.centerTs <
          centerTimestampRef.current
      ) {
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
        !validCoordinates(lat, lng) ||
        !Number.isFinite(radius) ||
        radius < MIN_RADIUS ||
        radius > MAX_RADIUS
      ) {
        return;
      }

      if (payload.centerTs) {
        centerTimestampRef.current =
          payload.centerTs;
      }

      // Confirm pending radius request

      if (pendingRadiusRef.current === radius) {
        finishRadiusUpdate();
      }

      setGeofence({
        lat,
        lng,
        radius,
      });
    };

    // ======================================
    // GEOFENCE RESET
    // ======================================

    const handleGeofenceReset = (
      payload: GeofenceState
    ) => {
      if (
        !active ||
        payload?.roomCode !== roomCode ||
        payload.version <=
          geofenceVersionRef.current
      ) {
        return;
      }

      handleGeofenceStateUpdate(payload);
    };

    // ======================================
    // LIVE MEMBER GEOFENCE UPDATES
    // ======================================

    const handleGeofenceUpdate = (
      payload: GeofenceUpdate
    ) => {
      if (
        !active ||
        payload?.roomCode !== roomCode ||
        !payload.userId ||
        typeof payload.isOutside !== "boolean"
      ) {
        return;
      }

      const id = String(payload.userId);

      if (
        !Number.isSafeInteger(payload.seq) ||
        payload.seq < 1
      ) {
        return;
      }

      if (
        !acceptGeofenceVersion(payload.version)
      ) {
        return;
      }

      const previousSeq =
        geofenceSequencesRef.current[id] ?? 0;

      // Ignore duplicate member updates

      if (payload.seq <= previousSeq) {
        return;
      }

      geofenceSequencesRef.current[id] =
        payload.seq;

      geofenceViolationsRef.current[id] =
        payload.isOutside;

      // Calculate age using backend timestamps

      const age =
        payload.serverNow !== undefined &&
        payload.checkedAt !== undefined
          ? Math.max(
              0,
              payload.serverNow - payload.checkedAt
            )
          : 0;

      const time = Date.now() - age;

      setCheckedAt((old) => ({
        ...old,
        [id]: time,
      }));

      setOutside((old) => ({
        ...old,
        [id]: payload.isOutside,
      }));

      // Remove previous EXIT warning after return

      if (!payload.isOutside) {
        setNotices((previous) =>
          previous.filter(
            (notice) =>
              notice.userId !== id ||
              notice.kind !== "EXIT"
          )
        );
      }
    };

    // ======================================
    // EXIT AND RETURN NOTIFICATIONS
    // ======================================

    const handleAnomalyAlert = (
      payload: GeofenceAlert
    ) => {
      if (
        !active ||
        payload?.roomCode !== roomCode ||
        payload.type !== "geofence" ||
        latestLeadershipRef.current?.phase !==
          "ACTIVE"
      ) {
        return;
      }

      if (
        payload.event !== "EXIT" &&
        payload.event !== "RETURN"
      ) {
        return;
      }

      // Validate alert configuration and sequence

      if (
        payload.version !==
          geofenceVersionRef.current ||
        payload.seq !==
          geofenceSequencesRef.current[
            payload.userId
          ]
      ) {
        return;
      }

      const key =
        payload.version + "-" + payload.userId;

      // Prevent duplicate notifications

      if ((announced[key] ?? 0) >= payload.seq) {
        return;
      }

      const isOutside = payload.event === "EXIT";

      if (
        geofenceViolationsRef.current[
          payload.userId
        ] !== isOutside
      ) {
        return;
      }

      announced[key] = payload.seq;

      const isMe =
        payload.userId === currentUserIdRef.current;

      const username =
        payload.username || "Trip member";

      const message = isMe
        ? isOutside
          ? "You are outside the group geofence."
          : "You are back inside the group geofence."
        : payload.message ||
          (
            isOutside
              ? username + " left the geofence."
              : username + " returned to the group."
          );

      setNotices((previous) => [
        ...previous.filter(
          (notice) =>
            notice.userId !== payload.userId
        ),
        {
          userId: payload.userId,
          kind: payload.event,
          message,
        },
      ]);
    };

    // ======================================
    // GEOFENCE ERROR HANDLING
    // ======================================

    const handleGeofenceError = (
      payload: { message?: string }
    ) => {
      finishRadiusUpdate();

      setNotices((previous) => [
        ...previous,
        {
          userId: "",
          kind: "ERROR",
          message:
            payload?.message ||
            "Unable to update geofence.",
        },
      ]);
    };

    // ======================================
    // REGISTER LISTENERS
    // ======================================

    socket.on(
      "leadership-state",
      handleLeadershipState
    );

    socket.on(
      "geofence-init",
      handleGeofenceInit
    );

    socket.on(
      "geofence-reset",
      handleGeofenceReset
    );

    socket.on(
      "geofence-state-update",
      handleGeofenceStateUpdate
    );

    socket.on(
      "geofence-update",
      handleGeofenceUpdate
    );

    socket.on(
      "geofence-error",
      handleGeofenceError
    );

    socket.on(
      "anomaly-alert",
      handleAnomalyAlert
    );

    socket.on("disconnect", clearFence);

    // ======================================
    // CLEANUP LISTENERS
    // ======================================

    return () => {
      active = false;

      socket.off("disconnect", clearFence);

      socket.off(
        "leadership-state",
        handleLeadershipState
      );

      socket.off(
        "geofence-init",
        handleGeofenceInit
      );

      socket.off(
        "geofence-reset",
        handleGeofenceReset
      );

      socket.off(
        "geofence-state-update",
        handleGeofenceStateUpdate
      );

      socket.off(
        "geofence-update",
        handleGeofenceUpdate
      );

      socket.off(
        "geofence-error",
        handleGeofenceError
      );

      socket.off(
        "anomaly-alert",
        handleAnomalyAlert
      );

      if (radiusTimerRef.current) {
        clearTimeout(radiusTimerRef.current);
      }

      pendingRadiusRef.current = null;
    };
  }, [roomCode, currentUserIdRef]);

  // ========================================
  // LEADERSHIP PERMISSIONS
  // ========================================

  const isCurrentLeader =
    leadership?.roomCode === roomCode &&
    currentUserId !== null &&
    leadership?.leaderId === currentUserId;

  const isTemporaryLeader =
    isCurrentLeader &&
    leadership?.isTemporary === true;

  const canAdjustGeofence =
    connected &&
    isCurrentLeader &&
    (
      leadership?.phase === "ACTIVE" ||
      leadership?.phase === "STABILIZING"
    );

  // ========================================
  // CURRENT USER GEOFENCE STATUS
  // ========================================

  const mineOutside =
    outside[currentUserId ?? ""] === true &&
    leadership?.phase === "ACTIVE" &&
    !isCurrentLeader &&
    now - (checkedAt[currentUserId ?? ""] ?? 0)
      <= GPS_STALE_MS;

  // ========================================
  // CHANGE GEOFENCE RADIUS
  // ========================================

  function changeRadius(delta: number) {
    if (
      !canAdjustGeofence ||
      !socket.connected ||
      !geofence ||
      pendingRadiusRef.current !== null
    ) {
      return;
    }

    const radius = Math.max(
      MIN_RADIUS,
      Math.min(
        MAX_RADIUS,
        geofence.radius + delta
      )
    );

    if (radius === geofence.radius) {
      return;
    }

    pendingRadiusRef.current = radius;

    setRadiusUpdating(true);

    socket.emit("geofence-radius-update", {
      roomCode,
      radius,
    });

    // Recover if backend confirmation is delayed

    radiusTimerRef.current = setTimeout(() => {
      finishRadiusUpdate();

      if (socket.connected) {
        socket.emit("get-geofence-state", {
          roomCode,
        });
      }

      setNotices((previous) => [
        ...previous,
        {
          userId: "",
          kind: "ERROR",
          message:
            "Radius confirmation delayed. Checking latest state.",
        },
      ]);
    }, 6000);
  }

  // ========================================
  // EXPOSE GEOFENCE FUNCTIONALITY
  // ========================================

  return {
    outside,
    leadership,
    geofence,
    mineOutside,
    checkedAt,
    notices,
    setNotices,
    showGeofenceControls,
    setShowGeofenceControls,
    radiusUpdating,
    changeRadius,
    canAdjustGeofence,
    isTemporaryLeader,
    isCurrentLeader,
  };
}