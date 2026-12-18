import * as Location from "expo-location";

// GPS location structure
export type GPSLocation = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  timestamp: number;
};

// Convert Expo location data into our GPSLocation format
export function formatLocation(
  position: Location.LocationObject
): GPSLocation {
  const { coords, timestamp } = position;

  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,

    // Direction of movement in degrees
    heading:
      coords.heading !== null && coords.heading >= 0
        ? coords.heading
        : null,

    // Speed in metres per second
    speed:
      coords.speed !== null && coords.speed >= 0
        ? coords.speed
        : null,

    timestamp,
  };
}

// Request foreground location permission
export async function requestLocationPermission() {
  const { status } =
    await Location.requestForegroundPermissionsAsync();

  if (status !== "granted") {
    throw new Error(
      "Location permission is required to share your position."
    );
  }
}

// Fetch current location once
export async function getCurrentLocation(): Promise<GPSLocation> {
  await requestLocationPermission();

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });

  return formatLocation(position);
}

// ==========================================
// ADAPTIVE FOREGROUND GPS
// ==========================================

export async function watchCurrentLocation(
  onLocation: (location: GPSLocation) => void,

  onError?: (error: Error) => void,

  interval: number = 1500
): Promise<Location.LocationSubscription> {
  try {
    await requestLocationPermission();

    const subscription =
      await Location.watchPositionAsync(
        {
          accuracy:
            Location.Accuracy.BestForNavigation,

          timeInterval: interval,

          distanceInterval: 0,
        },

        (position) => {
          const location =
            formatLocation(position);

          const age =
            Date.now() - location.timestamp;

          // Reject invalid or stale readings

          if (
            !Number.isFinite(age) ||
            age < 0 ||
            age > 15000
          ) {
            return;
          }

          // Reject inaccurate readings

          if (
            location.accuracy === null ||
            !Number.isFinite(location.accuracy) ||
            location.accuracy < 0 ||
            location.accuracy > 40
          ) {
            return;
          }

          onLocation(location);
        },

        (reason) => {
          onError?.(
            new Error(reason)
          );
        }
      );

    return subscription;
  } catch (error: unknown) {
    const locationError =
      error instanceof Error
        ? error
        : new Error(
            "Unable to track your location."
          );

    onError?.(locationError);

    throw locationError;
  }
}