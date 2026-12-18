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

// Continuously track live GPS location
export async function watchCurrentLocation(
  onLocation: (location: GPSLocation) => void,
  onError?: (error: Error) => void
): Promise<Location.LocationSubscription> {
  try {
    await requestLocationPermission();

    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,

        // Minimum time between updates in Android
        timeInterval: 1500,

        // Allow updates even when stationary
        distanceInterval: 0,
      },

      (position) => {
        const location = formatLocation(position);

        // Ignore GPS readings older than 15 seconds
        if (Date.now() - location.timestamp > 15000) {
          return;
        }

        // Ignore unreliable GPS readings
        if (
          location.accuracy === null ||
          location.accuracy > 40
        ) {
          return;
        }

        // Send valid location to the map screen
        onLocation(location);
      },

      (reason) => {
        onError?.(new Error(reason));
      }
    );

    return subscription;
  } catch (error: unknown) {
    const locationError =
      error instanceof Error
        ? error
        : new Error("Unable to track your location.");

    onError?.(locationError);

    throw locationError;
  }
}