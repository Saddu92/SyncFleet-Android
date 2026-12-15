import { api } from "./api";

// ==========================================
// TYPES
// ==========================================

export type Coordinate = {
  latitude: number;
  longitude: number;
};

export type NavigationStep = {
  id: number;
  instruction: string;
  roadName: string;
  type: string;
  modifier: string | null;
  exit: number | null;
  distance: number;
  duration: number;
  cumulativeDistance: number;
  location: Coordinate;
  bearingBefore: number;
  bearingAfter: number;
};

export type DirectionsResponse = {
  route: [number, number][];
  distance: number;
  duration: number;
  steps: NavigationStep[];
  totalSteps: number;
};

export type PreparedRoute = {
  coordinates: Coordinate[];
  cumulativeDistances: number[];
  totalDistance: number;
  geometryDistance: number;
  totalDuration: number;
  steps: NavigationStep[];
};

export type NavigationProgress = {
  currentStep: NavigationStep;
  nextStep: NavigationStep | null;
  currentStepIndex: number;
  closestSegmentIndex: number;
  distanceTravelled: number;
  distanceToNextTurn: number;
  remainingDistance: number;
  remainingDuration: number;
  distanceFromRoute: number;
  isOffRoute: boolean;
  hasArrived: boolean;
};

// ==========================================
// NAVIGATION CONFIGURATION
// ==========================================

export const NAVIGATION_CONFIG = {
  OFF_ROUTE_THRESHOLD: 50,
  ARRIVAL_THRESHOLD: 25,
  MANEUVER_THRESHOLD: 3,
  SEARCH_AHEAD: 500,
  SEARCH_BEHIND: 50,
};

// ==========================================
// FETCH DIRECTIONS FROM BACKEND
// ==========================================

export async function getDirections(
  start: Coordinate,
  end: Coordinate,
  signal?: AbortSignal
): Promise<DirectionsResponse> {
  const response = await api.get<DirectionsResponse>(
    "/ors/directions",
    {
      params: {
        startLat: start.latitude,
        startLng: start.longitude,
        endLat: end.latitude,
        endLng: end.longitude,
      },
      timeout: 15000,
      signal,
    }
  );

  const data = response.data;

  if (
    !Array.isArray(data.route) ||
    data.route.length < 2 ||
    !Array.isArray(data.steps) ||
    data.steps.length === 0
  ) {
    throw new Error("Valid navigation data is unavailable.");
  }

  return data;
}

// ==========================================
// HAVERSINE DISTANCE
// ==========================================

export function calculateDistance(
  pointA: Coordinate,
  pointB: Coordinate
): number {
  const earthRadius = 6371000;

  const toRadians = (value: number) =>
    (value * Math.PI) / 180;

  const lat1 = toRadians(pointA.latitude);
  const lat2 = toRadians(pointB.latitude);

  const deltaLat = toRadians(
    pointB.latitude - pointA.latitude
  );

  const deltaLng = toRadians(
    pointB.longitude - pointA.longitude
  );

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(deltaLng / 2) ** 2;

  const bounded = Math.min(1, Math.max(0, a));

  const c =
    2 *
    Math.atan2(
      Math.sqrt(bounded),
      Math.sqrt(1 - bounded)
    );

  return earthRadius * c;
}

// ==========================================
// PREPARE ROUTE
// ==========================================

export function prepareRoute(
  data: DirectionsResponse
): PreparedRoute {
  // Convert backend coordinates to React Native Maps format
  const coordinates = data.route.map(
    ([latitude, longitude]) => ({
      latitude,
      longitude,
    })
  );

  const cumulativeDistances: number[] = [0];

  let total = 0;

  for (let i = 1; i < coordinates.length; i++) {
    const segmentDistance = calculateDistance(
      coordinates[i - 1],
      coordinates[i]
    );

    total += segmentDistance;

    cumulativeDistances.push(total);
  }

  if (
    coordinates.length < 2 ||
    total <= 0 ||
    !Number.isFinite(total) ||
    !Number.isFinite(data.distance) ||
    data.distance <= 0 ||
    data.steps.length === 0
  ) {
    throw new Error("Invalid route geometry.");
  }

  return {
    coordinates,
    cumulativeDistances,
    geometryDistance: total,
    totalDistance: data.distance,
    totalDuration: data.duration,
    steps: data.steps,
  };
}

// ==========================================
// PROJECT GPS POSITION ONTO ROAD SEGMENT
// ==========================================

function projectOntoSegment(
  point: Coordinate,
  start: Coordinate,
  end: Coordinate
) {
  const metersPerDegree = 111320;

  const longitudeScale =
    metersPerDegree *
    Math.cos((start.latitude * Math.PI) / 180);

  const dx =
    (end.longitude - start.longitude) *
    longitudeScale;

  const dy =
    (end.latitude - start.latitude) *
    metersPerDegree;

  const px =
    (point.longitude - start.longitude) *
    longitudeScale;

  const py =
    (point.latitude - start.latitude) *
    metersPerDegree;

  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared === 0) {
    return {
      fraction: 0,
      distance: calculateDistance(point, start),
    };
  }

  const projection =
    (px * dx + py * dy) / lengthSquared;

  const fraction = Math.max(
    0,
    Math.min(1, projection)
  );

  const projectedX = fraction * dx;
  const projectedY = fraction * dy;

  const distance = Math.hypot(
    px - projectedX,
    py - projectedY
  );

  return {
    fraction,
    distance,
  };
}

// ==========================================
// CALCULATE LIVE NAVIGATION PROGRESS
// ==========================================

export function getNavigationProgress(
  currentLocation: Coordinate,
  route: PreparedRoute,
  previousDistance?: number
): NavigationProgress {
  const {
    coordinates,
    cumulativeDistances,
    steps,
    totalDistance,
    geometryDistance,
  } = route;

  let closestDistance = Infinity;
  let closestSegmentIndex = 0;
  let distanceTravelled = 0;

  // Keep geometry measurements aligned with
  // the backend's reported route distance.
  const distanceScale =
    totalDistance / geometryDistance;

  // Find the closest road segment
  for (let i = 0; i < coordinates.length - 1; i++) {
    const segmentStart =
      cumulativeDistances[i] * distanceScale;

    const segmentEnd =
      cumulativeDistances[i + 1] * distanceScale;

    // Limit search around previous progress
    // to reduce incorrect jumps at intersections.
    if (previousDistance !== undefined) {
      if (
        segmentEnd <
        previousDistance - NAVIGATION_CONFIG.SEARCH_BEHIND
      ) {
        continue;
      }

      if (
        segmentStart >
        previousDistance + NAVIGATION_CONFIG.SEARCH_AHEAD
      ) {
        break;
      }
    }

    const result = projectOntoSegment(
      currentLocation,
      coordinates[i],
      coordinates[i + 1]
    );

    const projectedDistance =
      segmentStart +
      result.fraction * (segmentEnd - segmentStart);

    if (
      previousDistance !== undefined &&
      (
        projectedDistance <
          previousDistance - NAVIGATION_CONFIG.SEARCH_BEHIND ||
        projectedDistance >
          previousDistance + NAVIGATION_CONFIG.SEARCH_AHEAD
      )
    ) {
      continue;
    }

    if (result.distance < closestDistance) {
      closestDistance = result.distance;
      closestSegmentIndex = i;
      distanceTravelled = projectedDistance;
    }
  }

  const isOffRoute =
    closestDistance > NAVIGATION_CONFIG.OFF_ROUTE_THRESHOLD;

  // Do not advance navigation while off-route
  if (isOffRoute) {
    distanceTravelled = previousDistance ?? 0;
  } else if (previousDistance !== undefined) {
    // Prevent minor GPS fluctuations from moving
    // navigation progress backwards.
    distanceTravelled = Math.max(
      previousDistance,
      distanceTravelled
    );
  }

  distanceTravelled = Math.min(
    totalDistance,
    distanceTravelled
  );

  // Identify the current navigation step
  let currentStepIndex = 0;

  for (let i = 0; i < steps.length; i++) {
    if (
      steps[i].cumulativeDistance <=
      distanceTravelled +
        NAVIGATION_CONFIG.MANEUVER_THRESHOLD
    ) {
      currentStepIndex = i;
    } else {
      break;
    }
  }

  const currentStep = steps[currentStepIndex];

  const nextStep =
    steps[currentStepIndex + 1] ?? null;

  // Remaining road distance
  const remainingDistance = Math.max(
    0,
    totalDistance - distanceTravelled
  );

  // Distance until the next maneuver
  const distanceToNextTurn = nextStep
    ? Math.max(
        0,
        nextStep.cumulativeDistance - distanceTravelled
      )
    : remainingDistance;

  // Estimate remaining duration using individual
  // OSRM step durations.
  let remainingDuration = 0;

  for (let i = currentStepIndex; i < steps.length; i++) {
    const step = steps[i];

    if (step.distance <= 0) continue;

    const stepEnd =
      step.cumulativeDistance + step.distance;

    const remainingStepDistance = Math.max(
      0,
      stepEnd - distanceTravelled
    );

    const remainingFraction = Math.min(
      1,
      remainingStepDistance / step.distance
    );

    remainingDuration +=
      step.duration * remainingFraction;
  }

  // Check physical proximity to destination
  const destination =
    coordinates[coordinates.length - 1];

  const distanceToDestination = calculateDistance(
    currentLocation,
    destination
  );

  const hasArrived =
    !isOffRoute &&
    remainingDistance <=
      NAVIGATION_CONFIG.ARRIVAL_THRESHOLD &&
    distanceToDestination <=
      NAVIGATION_CONFIG.ARRIVAL_THRESHOLD;

  return {
    currentStep,
    nextStep,
    currentStepIndex,
    closestSegmentIndex,
    distanceTravelled,
    distanceToNextTurn,
    remainingDistance,
    remainingDuration,
    distanceFromRoute: closestDistance,
    isOffRoute,
    hasArrived,
  };
}

// ==========================================
// FORMAT DISTANCE
// ==========================================

export function formatDistance(
  meters: number
): string {
  if (!Number.isFinite(meters)) {
    return "--";
  }

  const distance = Math.max(0, meters);

  if (distance < 1000) {
    return `${Math.round(distance)} m`;
  }

  return `${(distance / 1000).toFixed(1)} km`;
}

// ==========================================
// FORMAT DURATION
// ==========================================

export function formatDuration(
  seconds: number
): string {
  if (!Number.isFinite(seconds)) {
    return "--";
  }

  const totalMinutes = Math.ceil(
    Math.max(0, seconds) / 60
  );

  const hours = Math.floor(totalMinutes / 60);

  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return minutes > 0
      ? `${hours} hr ${minutes} min`
      : `${hours} hr`;
  }

  return `${minutes} min`;
}

// ==========================================
// ESTIMATED ARRIVAL TIME
// ==========================================

export function getArrivalTime(
  remainingSeconds: number
): string {
  if (!Number.isFinite(remainingSeconds)) {
    return "--";
  }

  const arrivalTime = new Date(
    Date.now() + Math.max(0, remainingSeconds) * 1000
  );

  return arrivalTime.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

// ==========================================
// NAVIGATION DIRECTION ICONS
// ==========================================

export function getManeuverIcon(
  step: NavigationStep | null
): string {
  if (!step) return "↑";

  switch (step.type) {
    case "arrive":
      return "⚑";

    case "roundabout":
    case "rotary":
    case "roundabout turn":
      return "⟳";

    case "depart":
      return "↑";
  }

  switch (step.modifier) {
    case "left":
      return "↰";

    case "right":
      return "↱";

    case "slight left":
      return "↖";

    case "slight right":
      return "↗";

    case "sharp left":
      return "↰";

    case "sharp right":
      return "↱";

    case "uturn":
      return "↶";

    case "straight":
      return "↑";

    default:
      return "↑";
  }
}

// ==========================================
// DYNAMIC DRIVING CAMERA
// ==========================================

export function getCameraConfig(
  speed: number,
  distanceToNextTurn: number
) {
  // Convert metres per second into km/h
  const speedKmh = Math.max(0, speed) * 3.6;

  let zoom: number;
  let pitch: number;

  if (speedKmh < 5) {
    zoom = 18;
    pitch = 35;
  } else if (speedKmh < 20) {
    zoom = 18;
    pitch = 45;
  } else if (speedKmh < 50) {
    zoom = 17;
    pitch = 50;
  } else if (speedKmh < 80) {
    zoom = 16;
    pitch = 55;
  } else {
    zoom = 15.5;
    pitch = 60;
  }

  // Zoom closer when approaching a turn
  if (distanceToNextTurn < 120) {
    zoom = Math.max(zoom, 17.8);
    pitch = 45;
  }

  return {
    zoom,
    pitch,
  };
}

// ==========================================
// SMOOTH CAMERA HEADING
// ==========================================

export function smoothHeading(
  previousHeading: number,
  currentHeading: number,
  smoothingFactor: number = 0.55
): number {
  // Calculate shortest angular difference
  const difference =
    ((currentHeading - previousHeading + 540) % 360) - 180;

  // Respond faster during significant turns
  const factor =
    Math.abs(difference) > 55
      ? 0.85
      : smoothingFactor;

  const newHeading =
    previousHeading + difference * factor;

  return (newHeading + 360) % 360;
}

// ==========================================
// CALCULATE BEARING BETWEEN TWO POINTS
// ==========================================

export function calculateBearing(
  start: Coordinate,
  end: Coordinate
): number {
  const toRadians = (degree: number) =>
    (degree * Math.PI) / 180;

  const toDegrees = (radian: number) =>
    (radian * 180) / Math.PI;

  const lat1 = toRadians(start.latitude);
  const lat2 = toRadians(end.latitude);

  const deltaLng = toRadians(
    end.longitude - start.longitude
  );

  const y =
    Math.sin(deltaLng) * Math.cos(lat2);

  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) *
      Math.cos(lat2) *
      Math.cos(deltaLng);

  const bearing = toDegrees(
    Math.atan2(y, x)
  );

  return (bearing + 360) % 360;
}

// ==========================================
// FORWARD-LOOKING CAMERA POSITION
// ==========================================

export function getForwardCoordinate(
  location: Coordinate,
  heading: number,
  distance: number
): Coordinate {
  const earthRadius = 6371000;

  const angularDistance = distance / earthRadius;

  const bearing = (heading * Math.PI) / 180;

  const latitude =
    (location.latitude * Math.PI) / 180;

  const longitude =
    (location.longitude * Math.PI) / 180;

  const newLatitude = Math.asin(
    Math.sin(latitude) * Math.cos(angularDistance) +
      Math.cos(latitude) *
        Math.sin(angularDistance) *
        Math.cos(bearing)
  );

  const newLongitude =
    longitude +
    Math.atan2(
      Math.sin(bearing) *
        Math.sin(angularDistance) *
        Math.cos(latitude),

      Math.cos(angularDistance) -
        Math.sin(latitude) * Math.sin(newLatitude)
    );

  return {
    latitude: (newLatitude * 180) / Math.PI,
    longitude:
      (((newLongitude * 180) / Math.PI + 540) % 360) -
      180,
  };
}

// ==========================================
// GET REMAINING VISIBLE ROUTE
// ==========================================

export function getRemainingRoute(
  route: PreparedRoute,
  progress: NavigationProgress,
  visibleDistance: number = 3500
): Coordinate[] {
  if (progress.hasArrived) {
    return [];
  }

  const {
    coordinates,
    cumulativeDistances,
    geometryDistance,
    totalDistance,
  } = route;

  const scale = totalDistance / geometryDistance;

  const travelled = progress.distanceTravelled;

  // Binary search for the current road segment
  let left = 0;
  let right = coordinates.length - 1;

  while (left < right) {
    const mid = Math.floor((left + right + 1) / 2);

    if (
      cumulativeDistances[mid] * scale <= travelled
    ) {
      left = mid;
    } else {
      right = mid - 1;
    }
  }

  const segmentIndex = Math.min(
    left,
    coordinates.length - 2
  );

  const start = coordinates[segmentIndex];
  const end = coordinates[segmentIndex + 1];

  const segmentStart =
    cumulativeDistances[segmentIndex] * scale;

  const segmentEnd =
    cumulativeDistances[segmentIndex + 1] * scale;

  const segmentLength = segmentEnd - segmentStart;

  const fraction =
    segmentLength > 0
      ? Math.max(
          0,
          Math.min(
            1,
            (travelled - segmentStart) / segmentLength
          )
        )
      : 0;

  // Calculate the current position on the route
  const currentPoint: Coordinate = {
    latitude:
      start.latitude +
      (end.latitude - start.latitude) * fraction,

    longitude:
      start.longitude +
      (end.longitude - start.longitude) * fraction,
  };

  const remainingRoute: Coordinate[] = [currentPoint];

  const endDistance = travelled + visibleDistance;

  for (
    let i = segmentIndex + 1;
    i < coordinates.length;
    i++
  ) {
    remainingRoute.push(coordinates[i]);

    if (
      cumulativeDistances[i] * scale >= endDistance
    ) {
      break;
    }
  }

  return remainingRoute;
}