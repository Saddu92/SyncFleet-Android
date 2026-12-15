
import * as Location from "expo-location";

export type GPSLocation = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

export async function requestLocationPermission() {
  const { status } =
    await Location.requestForegroundPermissionsAsync();

  if (status !== "granted") {
    throw new Error(
      "Location permission is required to share your position."
    );
  }
}

export async function getCurrentLocation(): Promise<GPSLocation> {
  await requestLocationPermission();

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });

  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
  };
}

export async function watchCurrentLocation(
  onLocation: (location: GPSLocation) => void,
  onError?: (error: Error) => void
) {
  await requestLocationPermission();

  return Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.High,
      timeInterval: 3000,
      distanceInterval: 5,
    },
    (position) => {
      onLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      });
    }
  ).catch((error: unknown) => {
    onError?.(
      error instanceof Error
        ? error
        : new Error("Unable to track your location.")
    );
    throw error;
  });
}
