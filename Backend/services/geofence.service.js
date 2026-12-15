import haversine from "haversine-distance";

// ==========================================
// GEOFENCE CONFIGURATION
// ==========================================

export const GEOFENCE_CONFIG = {
  DEFAULT_RADIUS: 300,

  MIN_RADIUS: 50,

  MAX_RADIUS: 5000,

  MAX_BUFFER: 20,

  BUFFER_PERCENTAGE: 0.1,

  REQUIRED_READINGS: 2,

  GPS_STALE_MS: 30000,

  ALERT_REMINDER_MS: 120000,
};

// ==========================================
// VALIDATE GPS COORDINATES
// ==========================================

export function isValidCoordinate(coords) {
  return Boolean(
    coords &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng) &&
      coords.lat >= -90 &&
      coords.lat <= 90 &&
      coords.lng >= -180 &&
      coords.lng <= 180
  );
}

// ==========================================
// VALIDATE GEOFENCE RADIUS
// ==========================================

export function isValidRadius(radius) {
  return (
    Number.isFinite(radius) &&
    radius >= GEOFENCE_CONFIG.MIN_RADIUS &&
    radius <= GEOFENCE_CONFIG.MAX_RADIUS
  );
}

// ==========================================
// CHECK GPS FRESHNESS
// Timestamp must be assigned by the server
// ==========================================

export function isLocationFresh(
  location,
  now = Date.now()
) {
  if (!isValidCoordinate(location)) {
    return false;
  }

  if (!Number.isFinite(location.ts)) {
    return false;
  }

  const age = now - location.ts;

  return (
    age >= 0 &&
    age <= GEOFENCE_CONFIG.GPS_STALE_MS
  );
}

// ==========================================
// CALCULATE DISTANCE IN METRES
// ==========================================

export function calculateDistance(
  leaderCoords,
  memberCoords
) {
  if (
    !isValidCoordinate(leaderCoords) ||
    !isValidCoordinate(memberCoords)
  ) {
    throw new Error("Invalid GPS coordinates");
  }

  return haversine(leaderCoords, memberCoords);
}

// ==========================================
// CALCULATE DYNAMIC GEOFENCE BUFFER
// ==========================================

export function getGeofenceBuffer(radius) {
  if (!isValidRadius(radius)) {
    throw new Error("Invalid geofence radius");
  }

  return Math.min(
    GEOFENCE_CONFIG.MAX_BUFFER,
    radius * GEOFENCE_CONFIG.BUFFER_PERCENTAGE
  );
}

// ==========================================
// CALCULATE ENTRY AND EXIT THRESHOLDS
// ==========================================

export function getGeofenceThresholds(radius) {
  const buffer = getGeofenceBuffer(radius);

  return {
    radius,

    buffer,

    exitThreshold: radius + buffer,

    entryThreshold: radius - buffer,
  };
}

// ==========================================
// MAIN GEOFENCE EVALUATION ENGINE
// ==========================================

export function evaluateGeofence({
  center,
  member,
  radius,
  version,
  seq,
  previous = null,
}) {
  // Validate GPS coordinates
  if (
    !isValidCoordinate(center) ||
    !isValidCoordinate(member)
  ) {
    throw new Error("Invalid GPS coordinates");
  }

  // Validate radius
  if (!isValidRadius(radius)) {
    throw new Error("Invalid geofence radius");
  }

  // Validate geofence version and update sequence
  if (
    !Number.isSafeInteger(version) ||
    version < 1 ||
    !Number.isSafeInteger(seq) ||
    seq < 1
  ) {
    throw new Error("Invalid geofence sequence");
  }

  // Ignore duplicate or outdated updates
  if (
    previous &&
    (
      version < previous.version ||
      (
        version === previous.version &&
        seq <= previous.seq
      )
    )
  ) {
    return null;
  }

  // Check whether geofence configuration changed
  const sameVersion =
    previous?.version === version;

  // Preserve outside status only for the same version
  const wasOutside =
    sameVersion && previous.isOutside === true;

  // Calculate geographical distance
  const distance = calculateDistance(
    center,
    member
  );

  // Calculate dynamic thresholds
  const {
    buffer,
    exitThreshold,
    entryThreshold,
  } = getGeofenceThresholds(radius);

  // Check whether member is crossing the boundary
  const isCrossing = wasOutside
    ? distance < entryThreshold
    : distance > exitThreshold;

  // Track consecutive boundary violations
  const previousPending = sameVersion
    ? previous.pending ?? 0
    : 0;

  const pending = isCrossing
    ? previousPending + 1
    : 0;

  // Confirm transition after consecutive readings
  const hasChanged =
    pending >= GEOFENCE_CONFIG.REQUIRED_READINGS;

  // Determine final confirmed state
  const isOutside = hasChanged
    ? !wasOutside
    : wasOutside;

  // Generate event only when state changes
  let event = null;

  if (hasChanged) {
    event = isOutside ? "EXIT" : "RETURN";
  }

  // Return updated geofence state
  return {
    state: {
      version,

      seq,

      isOutside,

      pending: hasChanged ? 0 : pending,

      distance: Math.round(distance),

      radius,

      buffer,
    },

    event,

    hasChanged,

    distance: Math.round(distance),

    exceededBy: Math.max(
      0,
      Math.round(distance - radius)
    ),

    thresholds: {
      exitThreshold,
      entryThreshold,
    },
  };
}