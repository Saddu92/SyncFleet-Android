// ==========================================
// GPS CONFIGURATION
// ==========================================

export const GPS_STALE_MS = 30000;

export const LOCAL_GPS_STALE_MS = 15000;

export const LOCATION_EMIT_INTERVAL = 2900;

// ==========================================
// GEOFENCE CONFIGURATION
// ==========================================

export const MIN_RADIUS = 50;

export const MAX_RADIUS = 5000;

export const RADIUS_STEP = 50;

// ==========================================
// COORDINATE VALIDATION
// ==========================================

export function validCoordinates(
  lat: number,
  lng: number
): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}