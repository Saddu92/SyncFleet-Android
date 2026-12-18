import { socket } from "./socket";

import type {
  GPSLocation,
} from "./location";

import {
  LOCATION_EMIT_INTERVAL,
  LOCAL_GPS_STALE_MS,
  validCoordinates,
} from "../features/trip-map/map.config";
import type {
  GPSInterval,
} from "./adaptiveWatch";

// ==========================================
// OPTIMIZATION TYPES
// ==========================================

export type TrackingMode = {
  low: boolean;

  urgent: boolean;
};

export type GPSReceiver = (
  location: GPSLocation,

  mode?: TrackingMode,

  updateSampling?: (
    interval: GPSInterval
  ) => void
) => boolean;
// ==========================================
// CREATE LOCATION SENDER
// ==========================================

export function createLocationSender(
  roomCode: string
) {
  let active = true;

  let joinedSocketId: string | undefined;

  let latest: GPSLocation | undefined;

  let anchor: GPSLocation | undefined;

  let newestTimestamp = 0;

  let lastSentAt = 0;

  let lastUIUpdate = 0;

  // ==========================================
  // TRANSMIT GPS LOCATION
  // ==========================================

  function flush(interval: number) {
    if (
      !active ||
      !latest ||
      !joinedSocketId ||
      !socket.connected ||
      socket.id !== joinedSocketId
    ) {
      return;
    }

    const now = Date.now();

    const age = now - latest.timestamp;

    // Reject stale or future locations

    if (
      age < 0 ||
      age > LOCAL_GPS_STALE_MS
    ) {
      latest = undefined;

      return;
    }

    // Adaptive transmission interval

    if (
      lastSentAt &&
      now - lastSentAt < interval
    ) {
      return;
    }

    socket.volatile.emit(
      "location-update",
      {
        roomCode,

        coords: {
          lat: latest.latitude,
          lng: latest.longitude,
        },
      }
    );

    lastSentAt = now;

    latest = undefined;
  }

  // ==========================================
  // RECEIVE AND PROCESS GPS READING
  // ==========================================

function push(
  location: GPSLocation,

  mode?: TrackingMode,

  updateSampling?: (
    interval: GPSInterval
  ) => void
): boolean {
    const now = Date.now();

    const age = now - location.timestamp;

    // ==========================================
    // GPS VALIDATION
    // ==========================================

    if (
      !active ||

      !validCoordinates(
        location.latitude,
        location.longitude
      ) ||

      location.accuracy == null ||

      !Number.isFinite(location.accuracy) ||

      location.accuracy < 0 ||

      location.accuracy > 40 ||

      !Number.isFinite(age) ||

      age < 0 ||

      age > LOCAL_GPS_STALE_MS ||

      location.timestamp <= newestTimestamp
    ) {
      return false;
    }

    const gap =
      location.timestamp - newestTimestamp;

    newestTimestamp = location.timestamp;

    // Keep only the latest valid reading

    latest = location;

    const lowBattery = mode?.low === true;

    let stationary = false;

    // ==========================================
    // MOVEMENT DETECTION
    // ==========================================

    if (
      mode?.urgent ||

      location.speed == null ||

      !(
        location.speed >= 0 &&
        location.speed < 0.5
      ) ||

      location.accuracy > 15 ||

      gap > 10000
    ) {
      // Moving, SOS or uncertain GPS

      anchor = undefined;
    } else if (!anchor) {
      // Start observing stationary behaviour

      anchor = location;
    } else {
      // Approximate short-distance calculation

      const longitudeDifference =
        (location.longitude -
          anchor.longitude) *
        Math.cos(
          (location.latitude * Math.PI) / 180
        );

      const distance =
        111320 *
        Math.hypot(
          location.latitude -
            anchor.latitude,

          longitudeDifference
        );

      // Movement beyond 8 metres

      if (distance >= 8) {
        anchor = location;
      } else {
        // Confirm stationary behaviour
        // for at least 20 seconds

        stationary =
          location.timestamp -
            anchor.timestamp >=
          20000;
      }
    }

    // ==========================================
// ADAPTIVE GPS SAMPLING
// ==========================================

const gpsInterval: GPSInterval =
  stationary
    ? lowBattery
      ? 4500
      : 3000
    : 1500;

// Request GPS frequency adjustment

updateSampling?.(gpsInterval);

    // ==========================================
    // ADAPTIVE NETWORK INTERVAL
    // ==========================================

    const networkInterval = stationary
      ? lowBattery
        ? 9000
        : 6000
      : LOCATION_EMIT_INTERVAL;

    flush(networkInterval);

    // ==========================================
    // REDUCE UNNECESSARY MAP STATE UPDATES
    // ==========================================

    const uiInterval = lowBattery
      ? 6000
      : 3000;

    if (
      stationary &&
      now - lastUIUpdate < uiInterval
    ) {
      return false;
    }

    lastUIUpdate = now;

    return true;
  }

  // ==========================================
  // AUTHENTICATED ROOM JOIN
  // ==========================================

  function joined() {
    if (
      !active ||
      !socket.connected ||
      !socket.id ||
      joinedSocketId === socket.id
    ) {
      return;
    }

    joinedSocketId = socket.id;

    lastSentAt = 0;

    // Send latest valid location immediately

    flush(LOCATION_EMIT_INTERVAL);
  }

  // ==========================================
  // SOCKET DISCONNECTED
  // ==========================================

  function disconnected() {
    joinedSocketId = undefined;

    lastSentAt = 0;
  }

  // ==========================================
  // TRIP CLEANUP
  // ==========================================

  function stop() {
    active = false;

    latest = undefined;

    anchor = undefined;

    disconnected();
  }

  return {
    push,
    joined,
    disconnected,
    stop,
  };
}