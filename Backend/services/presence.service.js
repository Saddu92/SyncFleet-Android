import {
  isLocationFresh,
  isValidCoordinate,
} from "./geofence.service.js";

import {
  registerMemberJoin,
  selectActiveLeader,
  LEADERSHIP_CONFIG,
} from "./leadership.service.js";

import {
  getGeofenceConfig,
  setGeofenceLeader,
} from "./geofence-state.service.js";

// ==========================================
// CREATE PRESENCE MANAGER FOR A ROOM
// ==========================================

export function createPresence(
  io,
  roomCode,
  ownerId,
  onActive = null
) {
  const originalLeaderId = String(ownerId);

  // Connected members of this room
  const users = new Map();

  // Current active leader
  let leaderId = null;

  // Previous valid geofence centre
  let center = null;

  // Disconnect grace period deadline
  let disconnectDeadline = 0;

  // Leadership stabilisation deadline
  let stabilizationUntil = 0;

  // Scheduled leadership evaluation
  let timer = null;

  // Sequential operation queue
  let queue = Promise.resolve();

  // Prevent duplicate leadership broadcasts
  let lastStatus = "";

  // ==========================================
  // SERIALIZE ROOM OPERATIONS
  // ==========================================

  function runSequentially(operation) {
    const job = queue.then(operation);

    queue = job.catch((error) => {
      console.error(
        "Presence operation failed:",
        roomCode,
        error.message
      );
    });

    return job;
  }

  // ==========================================
  // GET MEMBERS WITH FRESH GPS
  // ==========================================

  function getOnlineMembers() {
    const now = Date.now();

    const onlineMembers = new Map();

    for (const [userId, user] of users) {
      if (
        user.location &&
        isLocationFresh(user.location, now)
      ) {
        onlineMembers.set(
          userId,
          user.location
        );
      }
    }

    return onlineMembers;
  }

  // ==========================================
  // GET CURRENT LEADERSHIP STATUS
  // ==========================================

  function getStatus() {
    const activeLocation =
      users.get(leaderId)?.location;

    const hasFreshGPS =
      activeLocation &&
      isLocationFresh(activeLocation);

    let phase = "ACTIVE";

    if (disconnectDeadline) {
      phase = "RECONNECTING";
    } else if (!hasFreshGPS) {
      phase = "PAUSED";
    } else if (
      Date.now() < stabilizationUntil
    ) {
      phase = "STABILIZING";
    }

    return {
      roomCode,

      leaderId,

      originalLeaderId,

      isTemporary:
        Boolean(leaderId) &&
        leaderId !== originalLeaderId,

      phase,

      deadline: disconnectDeadline || null,
    };
  }

 // ==========================================
// BROADCAST LEADERSHIP CHANGES
// ==========================================

function broadcastStatus() {
  const status = getStatus();

  const serializedStatus =
    JSON.stringify(status);

  // Prevent duplicate broadcasts
  if (serializedStatus === lastStatus) {
    return;
  }

  lastStatus = serializedStatus;

  // Notify all connected members
  io.to(roomCode).emit(
    "leadership-state",
    status
  );

  console.log(
    "👑 Leadership status changed:",
    {
      roomCode,
      leaderId: status.leaderId,
      phase: status.phase,
      isTemporary: status.isTemporary,
    }
  );

  // Trigger geofence evaluation when
  // leadership becomes active.
  if (
    status.phase === "ACTIVE" &&
    status.leaderId &&
    typeof onActive === "function"
  ) {
    try {
      onActive(status);

    } catch (error) {
      console.error(
        "Leadership callback failed:",
        roomCode,
        error
      );
    }
  }
}

  // ==========================================
  // SCHEDULE NEXT LEADERSHIP CHECK
  // ==========================================

  function scheduleCheck(delay) {
    clearTimeout(timer);

    timer = setTimeout(() => {
      runSequentially(evaluateLeadership);
    }, Math.max(1, delay));

    timer.unref?.();
  }

  // ==========================================
  // MAIN LEADERSHIP EVALUATION
  // ==========================================

  async function evaluateLeadership() {
    clearTimeout(timer);

    try {
      const onlineMembers =
        getOnlineMembers();

      const originalLeaderAvailable =
        onlineMembers.has(originalLeaderId);

      // Cancel grace period when current
      // leader reconnects with fresh GPS
      if (onlineMembers.has(leaderId)) {
        disconnectDeadline = 0;
      }

      // Wait for reconnecting leader
      if (
        disconnectDeadline > Date.now() &&
        !originalLeaderAvailable
      ) {
        broadcastStatus();

        scheduleCheck(
          disconnectDeadline - Date.now()
        );

        return;
      }

      // Grace period completed
      disconnectDeadline = 0;

      const currentLeaderUnavailable =
        !onlineMembers.has(leaderId);

      const restoreOriginalLeader =
        originalLeaderAvailable &&
        leaderId !== originalLeaderId;

      // Trigger election only when necessary
      if (
        currentLeaderUnavailable ||
        restoreOriginalLeader
      ) {
        const currentConfig =
          await getGeofenceConfig(roomCode);

        const decision =
          await selectActiveLeader({
            roomCode,

            originalLeaderId,

            currentConfig,

            onlineMembers,

            previousCenter: center,
          });

        const nextLeaderId =
          decision.leaderId;

        // Ensure selected GPS is still fresh
        if (
          nextLeaderId &&
          !isLocationFresh(
            onlineMembers.get(nextLeaderId)
          )
        ) {
          scheduleCheck(1);

          return;
        }

        // Save leadership change in Redis
        if (decision.changed) {
          const savedConfig =
            await setGeofenceLeader(
              roomCode,
              nextLeaderId,
              currentConfig?.version ?? 0
            );

          // Another update changed Redis
          if (!savedConfig) {
            scheduleCheck(250);

            return;
          }
        }

        // Update local leadership state
        if (leaderId !== nextLeaderId) {
          const hadPreviousLeader =
            Boolean(currentConfig?.leaderId);

          const leadershipChanged =
            currentConfig?.leaderId !==
            nextLeaderId;

          if (
            nextLeaderId &&
            hadPreviousLeader &&
            leadershipChanged
          ) {
            stabilizationUntil =
              Date.now() +
              LEADERSHIP_CONFIG.STABILIZATION_MS;
          } else {
            stabilizationUntil = 0;
          }

          leaderId = nextLeaderId;

          console.log(
            "👑 Leadership updated:",
            {
              roomCode,
              leaderId,
              reason: decision.reason,
            }
          );
        }
      }

      // Update geofence centre
      center =
        onlineMembers.get(leaderId) ?? null;

      // Notify connected members
      broadcastStatus();

      // Automatically detect stale leader GPS
      if (center) {
        const gpsExpiration =
          center.ts +
          LEADERSHIP_CONFIG.GPS_STALE_MS +
          1;

        const nextCheck = Math.min(
          gpsExpiration,

          stabilizationUntil > Date.now()
            ? stabilizationUntil
            : Infinity
        );

        scheduleCheck(
          nextCheck - Date.now()
        );
      }
    } catch (error) {
      // Retry after temporary Redis failure
      scheduleCheck(2000);

      throw error;
    }
  }

  // ==========================================
  // REGISTER CONNECTED MEMBER
  // ==========================================

  function join(userId, socketId) {
    const id = String(userId);

    return runSequentially(async () => {
      // Preserve original joining order
      await registerMemberJoin(
        roomCode,
        id
      );

      const existingUser = users.get(id);

      // Ignore duplicate registration
      if (
        existingUser?.socketId === socketId
      ) {
        return getStatus();
      }

      // Handle socket replacement
      if (
        id === leaderId &&
        !disconnectDeadline
      ) {
        disconnectDeadline =
          Date.now() +
          LEADERSHIP_CONFIG.DISCONNECT_GRACE_MS;
      }

      users.set(id, {
        socketId,

        location: null,
      });

      await evaluateLeadership();

      return getStatus();
    });
  }

  // ==========================================
  // UPDATE MEMBER GPS LOCATION
  // ==========================================

  function updateLocation(
    userId,
    socketId,
    coords
  ) {
    const id = String(userId);

    // Use server-generated timestamps
    const timestamp = Date.now();

    return runSequentially(async () => {
      const user = users.get(id);

      // Ignore unknown users
      if (!user) {
        return null;
      }

      // Ignore outdated socket connections
      if (user.socketId !== socketId) {
        return null;
      }

      // Validate incoming coordinates
      if (!isValidCoordinate(coords)) {
        return null;
      }

      const location = {
        userId: id,

        lat: coords.lat,

        lng: coords.lng,

        ts: timestamp,
      };

      // Ignore stale or duplicate updates
      if (
        !isLocationFresh(location) ||
        timestamp <=
          (user.location?.ts ?? 0)
      ) {
        return null;
      }

      user.location = location;

      // Re-evaluate when:
      // 1. No leader exists
      // 2. Active leader moves
      // 3. Original leader returns
      if (
        !leaderId ||
        id === leaderId ||
        id === originalLeaderId
      ) {
        await evaluateLeadership();
      }

      return location;
    });
  }

  // ==========================================
  // HANDLE MEMBER DISCONNECTION
  // ==========================================

  function leave(userId, socketId) {
    const id = String(userId);

    return runSequentially(async () => {
      const user = users.get(id);

      // Ignore disconnect from an old socket
      if (
        !user ||
        user.socketId !== socketId
      ) {
        return false;
      }

      users.delete(id);

      // Start leader reconnection grace period
      if (
        id === leaderId &&
        !disconnectDeadline
      ) {
        disconnectDeadline =
          Date.now() +
          LEADERSHIP_CONFIG.DISCONNECT_GRACE_MS;

        console.log(
          "⏳ Waiting for leader reconnection:",
          roomCode
        );
      }

      await evaluateLeadership();

      return true;
    });
  }

  // ==========================================
  // GET CURRENT ACTIVE LEADER LOCATION
  // ==========================================

  function getLeaderLocation() {
    const location =
      users.get(leaderId)?.location;

    if (!location || !isLocationFresh(location)) {
      return null;
    }

    return { ...location };
  }

  // ==========================================
  // CHECK CURRENT LEADERSHIP
  // ==========================================

  function isActiveLeader(userId) {
    const status = getStatus();

    return (
      status.leaderId === String(userId) &&
      (
        status.phase === "ACTIVE" ||
        status.phase === "STABILIZING"
      )
    );
  }

  // ==========================================
  // CHECK IF GEOFENCE ALERTS ARE ALLOWED
  // ==========================================

  function canEvaluateGeofence() {
    return getStatus().phase === "ACTIVE";
  }

  // ==========================================
  // GET CONNECTED MEMBER COUNT
  // ==========================================

  function getMemberCount() {
    return users.size;
  }

  // ==========================================
  // CLEANUP ROOM RESOURCES
  // Call after pending operations complete
  // ==========================================

  function destroy() {
    return runSequentially(async () => {
      clearTimeout(timer);

      users.clear();

      leaderId = null;

      center = null;

      disconnectDeadline = 0;

      stabilizationUntil = 0;

      lastStatus = "";
    });
  }

  // ==========================================
  // PUBLIC METHODS
  // ==========================================

  return {
    join,

    leave,

    updateLocation,

    getStatus,

    getOnlineMembers,

    getLeaderLocation,

    isActiveLeader,

    canEvaluateGeofence,

    getMemberCount,

    destroy,
  };
}