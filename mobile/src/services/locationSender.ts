import { socket } from "./socket";

import type { GPSLocation } from "./location";

import {
  LOCATION_EMIT_INTERVAL,
  LOCAL_GPS_STALE_MS,
  validCoordinates,
} from "../features/trip-map/map.config";

// ==========================================
// TYPES
// ==========================================

export type GPSReceiver = (
  location: GPSLocation
) => void;

// ==========================================
// CREATE LOCATION SENDER
// ==========================================

export function createLocationSender(
  roomCode: string
) {
  let active = true;

  let joinedSocketId: string | undefined;

  let latest: GPSLocation | null = null;

  let lastSentAt = 0;

  let newestTimestamp = 0;

  // ==========================================
  // TRANSMIT LATEST GPS READING
  // ==========================================

  function flush() {
    if (
      !active ||
      !latest ||
      !socket.connected ||
      !joinedSocketId ||
      socket.id !== joinedSocketId
    ) {
      return;
    }

    const now = Date.now();

    // Ignore stale locations

    if (
      now - latest.timestamp >
      LOCAL_GPS_STALE_MS
    ) {
      latest = null;

      return;
    }

    // Maintain existing transmission interval

    if (
      now - lastSentAt <
      LOCATION_EMIT_INTERVAL
    ) {
      return;
    }

    const location = latest;

    socket.volatile.emit("location-update", {
      roomCode,

      coords: {
        lat: location.latitude,
        lng: location.longitude,
      },
    });

    lastSentAt = now;

    latest = null;
  }

  // ==========================================
  // RECEIVE GPS READING
  // ==========================================

  function push(location: GPSLocation) {
    if (!active) return;

    if (
      !validCoordinates(
        location.latitude,
        location.longitude
      )
    ) {
      return;
    }

    if (
      location.accuracy === null ||
      !Number.isFinite(location.accuracy) ||
      location.accuracy > 40
    ) {
      return;
    }

    const now = Date.now();

    if (
      !Number.isFinite(location.timestamp) ||
      location.timestamp > now ||
      now - location.timestamp >
        LOCAL_GPS_STALE_MS
    ) {
      return;
    }

    // Ignore duplicate and outdated readings

    if (location.timestamp <= newestTimestamp) {
      return;
    }

    newestTimestamp = location.timestamp;

    // Only retain the most recent location

    latest = location;

    flush();
  }

  // ==========================================
  // AUTHENTICATED ROOM JOIN
  // ==========================================

  function joined() {
    if (
      !active ||
      !socket.connected ||
      !socket.id
    ) {
      return;
    }

    if (joinedSocketId === socket.id) {
      return;
    }

    joinedSocketId = socket.id;

    lastSentAt = 0;

    console.log("🟢 GPS transmission enabled");

    // Send recent location after reconnect

    flush();
  }

  // ==========================================
  // SOCKET DISCONNECTED
  // ==========================================

  function disconnected() {
    joinedSocketId = undefined;

    lastSentAt = 0;

    console.log("🟡 GPS transmission paused");
  }

  // ==========================================
  // TRIP CLEANUP
  // ==========================================

  function stop() {
    active = false;

    latest = null;

    joinedSocketId = undefined;

    newestTimestamp = 0;

    lastSentAt = 0;

    console.log("🔴 GPS transmission stopped");
  }

  return {
    push,
    joined,
    disconnected,
    stop,
  };
}