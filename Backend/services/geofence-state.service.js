import redis from "../utils/redis.js";

import {
  evaluateGeofence,
  isLocationFresh,
  isValidRadius,
  GEOFENCE_CONFIG,
} from "./geofence.service.js";

// ==========================================
// REDIS KEY GENERATORS
// ==========================================

const getFenceKey = (roomCode) =>
  `room:${roomCode}:fence:v2`;

const getMemberField = (userId) =>
  `m:${userId}`;

// ==========================================
// ATOMIC COMPARE AND SET
// Prevent concurrent updates from
// overwriting newer geofence states
// ==========================================

const COMPARE_AND_SET = `
  local currentConfig =
    redis.call("HGET", KEYS[1], "config") or ""

  if currentConfig ~= ARGV[1] then
    return 0
  end

  local currentState =
    redis.call("HGET", KEYS[1], ARGV[2]) or ""

  if currentState ~= ARGV[3] then
    return 0
  end

  redis.call(
    "HSET",
    KEYS[1],
    ARGV[2],
    ARGV[4]
  )

  return 1
`;

// ==========================================
// SAVE STATE ATOMICALLY
// ==========================================

async function saveState(
  roomCode,
  expectedConfig,
  field,
  previousState,
  newState
) {
  const result = await redis.eval(
    COMPARE_AND_SET,
    1,
    getFenceKey(roomCode),
    expectedConfig ?? "",
    field,
    previousState ?? "",
    JSON.stringify(newState)
  );

  return result === 1;
}

// ==========================================
// GET CURRENT GEOFENCE CONFIGURATION
// ==========================================

export async function getGeofenceConfig(roomCode) {
  const raw = await redis.hget(
    getFenceKey(roomCode),
    "config"
  );

  return raw ? JSON.parse(raw) : null;
}

// ==========================================
// INITIALIZE OR CHANGE ACTIVE LEADER
// Called only by server-side leadership logic
// ==========================================

export async function setGeofenceLeader(
  roomCode,
  leaderId,
  expectedVersion
) {
  const raw = await redis.hget(
    getFenceKey(roomCode),
    "config"
  );

  const previous = raw ? JSON.parse(raw) : null;

  // Reject outdated leadership changes
  if ((previous?.version ?? 0) !== expectedVersion) {
    return null;
  }

  // Avoid unnecessary version increment
  if (previous && previous.leaderId === leaderId) {
    return previous;
  }

  // Preserve existing radius from old implementation
  const radius =
    previous?.radius ??
    Number(
      await redis.get(
        `room:${roomCode}:geofence:radius`
      )
    );

  const newConfig = {
    leaderId,

    radius: isValidRadius(radius)
      ? radius
      : GEOFENCE_CONFIG.DEFAULT_RADIUS,

    version: expectedVersion + 1,
  };

  const saved = await saveState(
    roomCode,
    raw,
    "config",
    raw,
    newConfig
  );

  return saved ? newConfig : null;
}

// ==========================================
// UPDATE GEOFENCE RADIUS
// Only active leader can modify radius
// ==========================================

export async function updateGeofenceRadius(
  roomCode,
  actorId,
  radius
) {
  if (!isValidRadius(radius)) {
    throw new Error(
      "Geofence radius must be between 50 and 5000 metres."
    );
  }

  const raw = await redis.hget(
    getFenceKey(roomCode),
    "config"
  );

  const currentConfig = raw
    ? JSON.parse(raw)
    : null;

  // Verify active leadership
  if (
    !actorId ||
    currentConfig?.leaderId !== actorId
  ) {
    throw new Error(
      "Only the active leader can modify the geofence."
    );
  }

  // Skip identical radius updates
  if (currentConfig.radius === radius) {
    return currentConfig;
  }

  const updatedConfig = {
    ...currentConfig,

    radius,

    version: currentConfig.version + 1,
  };

  const saved = await saveState(
    roomCode,
    raw,
    "config",
    raw,
    updatedConfig
  );

  return saved ? updatedConfig : null;
}

// ==========================================
// GET INDIVIDUAL MEMBER GEOFENCE STATE
// ==========================================

export async function getMemberGeofenceState(
  roomCode,
  userId
) {
  const [configRaw, memberRaw] = await redis.hmget(
    getFenceKey(roomCode),
    "config",
    getMemberField(userId)
  );

  if (!configRaw || !memberRaw) {
    return null;
  }

  const config = JSON.parse(configRaw);

  const state = JSON.parse(memberRaw);

  // Ignore previous leadership configurations
 // Ignore previous geofence configurations
if (state.version !== config.version) {
  return null;
}

// Ignore stale evaluations
if (
  !Number.isFinite(state.checkedAt) ||
  Date.now() - state.checkedAt >
    GEOFENCE_CONFIG.GPS_STALE_MS
) {
  return null;
}

// Active leader cannot be outside
// their own geofence
if (String(userId) === config.leaderId) {
  return null;
}

return state;
}


// ==========================================
// BATCH FETCH MEMBER GEOFENCE STATES
// ==========================================

export async function getFenceBatch(
  roomCode,
  ids
) {
  if (
    !Array.isArray(ids) ||
    ids.length === 0
  ) {
    return new Map();
  }

  // Generate Redis hash field names
  const fields = ids.map(getMemberField);

  // Fetch configuration and all requested
  // member states in one Redis command
  const [configRaw, ...rows] =
    await redis.hmget(
      getFenceKey(roomCode),
      "config",
      ...fields
    );

  // Preserve raw Redis values for atomic CAS
  return new Map(
    ids.map((id, index) => [
      id,
      [
        configRaw,
        rows[index],
      ],
    ])
  );
}

// ==========================================
// EVALUATE AND SAVE MEMBER GEOFENCE STATE
// ==========================================

export async function processMemberGeofence(
  roomCode,
  userId,
  center,
  member,
  version,
    initialRead = null
) {
  const field = getMemberField(userId);

  // Retry if another update modifies Redis
 // Retry if another update modifies Redis
for (let attempt = 0; attempt < 3; attempt++) {

  // Use batch data for the first attempt.
  // Fetch fresh Redis data on conflict.
  const [configRaw, memberRaw] =
    attempt === 0 && initialRead
      ? initialRead
      : await redis.hmget(
          getFenceKey(roomCode),
          "config",
          field
        );

  if (!configRaw) return null;

  const config = JSON.parse(configRaw);

    // Ignore outdated GPS readings
    if (
      !isLocationFresh(center) ||
      !isLocationFresh(member)
    ) {
      return null;
    }

    // Ignore outdated configuration
    if (config.version !== version) {
      return null;
    }

    // Geofence paused
    if (!config.leaderId) {
      return null;
    }

    // Verify geofence centre belongs to active leader
    if (config.leaderId !== center.userId) {
      return null;
    }

    // Leader cannot violate their own geofence
    if (userId === config.leaderId) {
      return null;
    }

    // Verify member identity
    if (member.userId !== userId) {
      return null;
    }

    const storedState = memberRaw
      ? JSON.parse(memberRaw)
      : null;

    // Reset evaluation for new configuration
    const previous =
      storedState?.version === version
        ? storedState
        : null;

        // ==========================================
// PRESERVE CONFIRMED OUTSIDE STATUS
// ACROSS CONFIGURATION CHANGES
// ==========================================

const stateAge =
  Date.now() - storedState?.checkedAt;

const carryOutside =
  storedState?.version < version &&
  storedState.isOutside === true &&
  Number.isFinite(storedState.checkedAt) &&
  stateAge >= 0 &&
  stateAge <= GEOFENCE_CONFIG.GPS_STALE_MS;

// Preserve confirmed outside status,
// but reset incomplete confirmations.
const evaluationPrevious = carryOutside
  ? {
      version,
      seq: 0,
      isOutside: true,
      pending: 0,
    }
  : previous;
    // Ignore duplicate and outdated GPS updates
    if (
      previous &&
      (
        center.ts < previous.ct ||
        member.ts < previous.mt ||
        (
          center.ts === previous.ct &&
          member.ts === previous.mt
        )
      )
    ) {
      return null;
    }

    // Reset incomplete confirmations after GPS gaps
    if (
      previous &&
      Date.now() - previous.checkedAt >
        GEOFENCE_CONFIG.GPS_STALE_MS
    ) {
      previous.pending = 0;
    }

    // Generate next sequence number
    const seq = (previous?.seq ?? 0) + 1;

    // Call our previous geofence calculation engine
  const result = evaluateGeofence({
  center,

  member,

  radius: config.radius,

  version,

  seq,

  previous: evaluationPrevious,
});

    if (!result) return null;

    // Add timestamps for duplicate detection
    const updatedState = {
      ...result.state,

      ct: center.ts,

      mt: member.ts,

      checkedAt: Date.now(),
    };

    const saved = await saveState(
      roomCode,
      configRaw,
      field,
      memberRaw,
      updatedState
    );

    // Return event only after successful Redis update
    if (saved) {
      return {
        ...result,

        state: updatedState,
      };
    }
  }

  throw new Error(
    "Geofence state changed during evaluation."
  );
}

// ==========================================
// GET ALL CURRENT GEOFENCE STATES
// Useful when a new member joins
// ==========================================

export async function getRoomGeofenceState(
  roomCode
) {
  const data = await redis.hgetall(
    getFenceKey(roomCode)
  );

  if (!data?.config) {
    return {
      config: null,
      members: {},
    };
  }

  const config = JSON.parse(data.config);

  const members = Object.create(null);

  for (const [field, value] of Object.entries(data)) {
    if (!field.startsWith("m:")) continue;

    const userId = field.slice(2);

    const state = JSON.parse(value);

    // Ignore outdated configuration
    if (state.version !== config.version) {
      continue;
    }

    // Ignore stale evaluations
   // Ignore invalid or stale evaluations
if (
  !Number.isFinite(state.checkedAt) ||
  Date.now() - state.checkedAt >
    GEOFENCE_CONFIG.GPS_STALE_MS
) {
  continue;
}

// Exclude the active leader
if (userId === config.leaderId) {
  continue;
}

members[userId] = state;
  }

  return {
    config,
    members,
  };
}

// ==========================================
// DELETE MEMBER STATE
// For permanent room departure
// ==========================================

export async function removeMemberGeofenceState(
  roomCode,
  userId
) {
  return redis.hdel(
    getFenceKey(roomCode),
    getMemberField(userId)
  );
}

// ==========================================
// CLEAR GEOFENCE STATE
// For permanent room deletion
// ==========================================

export async function clearRoomGeofenceState(
  roomCode
) {
  return redis.del(getFenceKey(roomCode));
}