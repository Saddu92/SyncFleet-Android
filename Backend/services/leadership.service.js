import redis from "../utils/redis.js";

import {
  isLocationFresh,
  isValidRadius,
  calculateDistance,
} from "./geofence.service.js";

// ==========================================
// LEADERSHIP CONFIGURATION
// ==========================================

export const LEADERSHIP_CONFIG = {
  DISCONNECT_GRACE_MS: 15000,

  GPS_STALE_MS: 30000,

  STABILIZATION_MS: 10000,
};

// ==========================================
// REDIS KEY GENERATORS
// ==========================================

const getJoinOrderKey = (roomCode) =>
  `room:${roomCode}:joinOrder`;

const getJoinCounterKey = (roomCode) =>
  `room:${roomCode}:joinCounter`;

// ==========================================
// ATOMIC MEMBER REGISTRATION
// Preserve joining order during reconnection
// ==========================================

const REGISTER_MEMBER_SCRIPT = `
  local existingScore = redis.call(
    "ZSCORE",
    KEYS[1],
    ARGV[1]
  )

  if existingScore then
    return tonumber(existingScore)
  end

  local sequence = redis.call(
    "INCR",
    KEYS[2]
  )

  redis.call(
    "ZADD",
    KEYS[1],
    sequence,
    ARGV[1]
  )

  return sequence
`;

// ==========================================
// REGISTER MEMBER JOINING ORDER
// ==========================================

export async function registerMemberJoin(
  roomCode,
  userId
) {
  if (!roomCode || !userId) {
    throw new Error(
      "Room code and user ID are required."
    );
  }

  const joiningOrder = await redis.eval(
    REGISTER_MEMBER_SCRIPT,
    2,
    getJoinOrderKey(roomCode),
    getJoinCounterKey(roomCode),
    String(userId)
  );

  return Number(joiningOrder);
}

// ==========================================
// GET MEMBERS IN ORIGINAL JOINING ORDER
// ==========================================

export async function getJoiningOrder(roomCode) {
  return redis.zrange(
    getJoinOrderKey(roomCode),
    0,
    -1
  );
}

// ==========================================
// GET INDIVIDUAL MEMBER JOINING ORDER
// ==========================================

export async function getMemberJoiningOrder(
  roomCode,
  userId
) {
  const score = await redis.zscore(
    getJoinOrderKey(roomCode),
    String(userId)
  );

  return score === null
    ? null
    : Number(score);
}

// ==========================================
// CHECK LEADERSHIP ELIGIBILITY
// ==========================================

export function isEligibleLeader(
  userId,
  onlineMembers,
  now = Date.now()
) {
  if (!userId) return false;

  const location = onlineMembers.get(
    String(userId)
  );

  // Member must be connected
  if (!location) {
    return false;
  }

  // Location must belong to the same user
  if (location.userId !== String(userId)) {
    return false;
  }

  // Member must have fresh GPS coordinates
  if (!isLocationFresh(location, now)) {
    return false;
  }

  return true;
}

// ==========================================
// CHECK WHETHER MEMBER IS INSIDE GEOFENCE
// ==========================================

export function isInsideGeofence(
  center,
  member,
  radius
) {
  if (!isValidRadius(radius)) {
    return false;
  }

  if (
    !isLocationFresh(center) ||
    !isLocationFresh(member)
  ) {
    return false;
  }

  const distance = calculateDistance(
    center,
    member
  );

  return distance <= radius;
}

// ==========================================
// SELECT NEXT ACTIVE LEADER
// ==========================================

export async function selectActiveLeader({
  roomCode,
  originalLeaderId,
  currentConfig,
  onlineMembers,
  previousCenter = null,
}) {
  if (!roomCode || !originalLeaderId) {
    throw new Error(
      "Room code and original leader ID are required."
    );
  }

  if (!(onlineMembers instanceof Map)) {
    throw new Error(
      "Online members must be provided as a Map."
    );
  }

  const creatorId = String(originalLeaderId);

  const currentLeaderId =
    currentConfig?.leaderId ?? null;

  const joiningOrder =
    await getJoiningOrder(roomCode);

  const now = Date.now();

  // ----------------------------------------
  // PRIORITY 1: Original room creator
  // ----------------------------------------

  if (
    isEligibleLeader(
      creatorId,
      onlineMembers,
      now
    )
  ) {
    return {
      leaderId: creatorId,

      isTemporary: false,

      reason:
        currentLeaderId === creatorId
          ? "ORIGINAL_LEADER_ACTIVE"
          : currentLeaderId
            ? "ORIGINAL_LEADER_RESTORED"
            : "ORIGINAL_LEADER_SELECTED",

      changed: currentLeaderId !== creatorId,
    };
  }

  // ----------------------------------------
  // PRIORITY 2: Existing temporary leader
  // ----------------------------------------

  if (
    currentLeaderId &&
    isEligibleLeader(
      currentLeaderId,
      onlineMembers,
      now
    )
  ) {
    return {
      leaderId: currentLeaderId,

      isTemporary: true,

      reason: "TEMPORARY_LEADER_RETAINED",

      changed: false,
    };
  }

  // ----------------------------------------
  // FILTER ELIGIBLE MEMBERS
  // ----------------------------------------

  const eligibleMembers = joiningOrder.filter(
    (userId) =>
      isEligibleLeader(
        userId,
        onlineMembers,
        now
      )
  );

  // ----------------------------------------
  // NO ELIGIBLE MEMBER AVAILABLE
  // ----------------------------------------

  if (eligibleMembers.length === 0) {
    return {
      leaderId: null,

      isTemporary: false,

      reason: "NO_ELIGIBLE_MEMBER",

      changed: currentLeaderId !== null,
    };
  }

  // ----------------------------------------
  // PRIORITY 3: Earliest eligible member
  // inside previous geofence
  // ----------------------------------------

  const radius = currentConfig?.radius;

  const hasValidPreviousCenter =
    currentLeaderId &&
    previousCenter?.userId === currentLeaderId &&
    isValidRadius(radius) &&
    isLocationFresh(previousCenter, now);

  if (hasValidPreviousCenter) {
    const insideMember = eligibleMembers.find(
      (userId) => {
        const memberLocation =
          onlineMembers.get(userId);

        return isInsideGeofence(
          previousCenter,
          memberLocation,
          radius
        );
      }
    );

    if (insideMember) {
      return {
        leaderId: insideMember,

        isTemporary: true,

        reason: "EARLIEST_INSIDE_MEMBER",

        changed: currentLeaderId !== insideMember,
      };
    }
  }

  // ----------------------------------------
  // PRIORITY 4: Earliest eligible member
  // ----------------------------------------

  const fallbackLeader = eligibleMembers[0];

  return {
    leaderId: fallbackLeader,

    isTemporary: true,

    reason: "EARLIEST_AVAILABLE_MEMBER",

    changed: currentLeaderId !== fallbackLeader,
  };
}

// ==========================================
// REMOVE MEMBER FROM JOINING ORDER
// Only for permanent room departure
// ==========================================

export async function removeMemberJoiningOrder(
  roomCode,
  userId
) {
  if (!roomCode || !userId) {
    throw new Error(
      "Room code and user ID are required."
    );
  }

  return redis.zrem(
    getJoinOrderKey(roomCode),
    String(userId)
  );
}

// ==========================================
// CLEAR LEADERSHIP DATA
// Only for permanent room deletion
// ==========================================

export async function clearLeadershipState(
  roomCode
) {
  return redis.del(
    getJoinOrderKey(roomCode),
    getJoinCounterKey(roomCode)
  );
}