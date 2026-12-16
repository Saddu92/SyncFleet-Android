import { useEffect, useState } from "react";
import * as GPS from "expo-location";

import {
  watchCurrentLocation,
  type GPSLocation,
} from "../../services/location";

import {
  LOCAL_GPS_STALE_MS,
} from "./map.config";

export function useGPS() {
  const [gpsError, setGpsError] = useState("");

  const [myLocation, setMyLocation] =
    useState<GPSLocation | null>(null);

  const [preview, setPreview] =
    useState<GPS.LocationObject | null>(null);

  const [attempt, retryAttempt] = useState(0);

  const [now, setNow] = useState(() => Date.now());

  // GPS freshness clock

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 3000);

    return () => clearInterval(timer);
  }, []);

  const fix =
    myLocation &&
    now - myLocation.timestamp <= LOCAL_GPS_STALE_MS
      ? myLocation
      : null;

  // Track live GPS location

  useEffect(() => {
    let active = true;
    let received = false;

    let subscription:
      | { remove: () => void }
      | undefined;

    let expiry:
      | ReturnType<typeof setTimeout>
      | undefined;

    const slowTimer = setTimeout(() => {
      if (active && !received) {
        setGpsError(
          (old) => old || "Waiting for precise GPS"
        );
      }
    }, 12000);

    async function startTracking() {
      try {
        const enabled =
          await GPS.hasServicesEnabledAsync();

        if (!enabled) {
          throw new Error("Turn on phone location.");
        }

        const permission =
          await GPS.requestForegroundPermissionsAsync();

        if (!permission.granted) {
          throw new Error(
            "Allow Expo Go location access."
          );
        }

        if (!active) return;

        // Display cached location while GPS starts

        void GPS.getLastKnownPositionAsync({
          maxAge: 90000,
          requiredAccuracy: 100,
        })
          .then((position) => {
            if (!position || !active || received) {
              return;
            }

            setPreview(position);

            expiry = setTimeout(() => {
              setPreview(null);
            }, Math.max(
              0,
              position.timestamp + 90000 - Date.now()
            ));
          })
          .catch(() => {});

        // Start live GPS tracking

        const locationSubscription =
          await watchCurrentLocation(
            (location) => {
              if (!active) return;

              received = true;

              setPreview(null);
              setGpsError("");
              setNow(Date.now());

              setMyLocation((previous) =>
                previous &&
                previous.timestamp > location.timestamp
                  ? previous
                  : location
              );
            },

            (trackingError) => {
              if (active) {
                setGpsError(trackingError.message);
              }
            }
          );

        if (active) {
          subscription = locationSubscription;
        } else {
          locationSubscription.remove();
        }
      } catch (err) {
        if (active) {
          setGpsError(
            err instanceof Error
              ? err.message
              : "GPS unavailable."
          );
        }
      }
    }

    void startTracking();

    return () => {
      active = false;

      clearTimeout(slowTimer);
      clearTimeout(expiry);

      subscription?.remove();
    };
  }, [attempt]);

  // Retry GPS tracking

  function retryGPS() {
    setGpsError("");
    setPreview(null);

    retryAttempt((value) => value + 1);
  }

  return {
    fix,
    now,
    myLocation,
    gpsError,
    preview,
    retryGPS,
  };
}