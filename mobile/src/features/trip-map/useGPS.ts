import {
  useEffect,
  useState,
  useRef,
} from "react";

import {
  Alert,
  Platform,
} from "react-native";

import * as GPS from "expo-location";

import * as TaskManager from "expo-task-manager";

import type {
  GPSLocation,
} from "../../services/location";

import {
  watchTripGPS,
} from "../../services/backgroundLocation";

import {
  LOCAL_GPS_STALE_MS,
} from "./map.config";
import type {
  GPSReceiver,
  TrackingMode,
} from "../../services/locationSender";

// ==========================================
// GPS HOOK
// ==========================================

export function useGPS() {
  const gpsSenderRef =
    useRef<GPSReceiver | null>(null);
    // ==========================================
// GPS OPTIMIZATION MODE
// ==========================================

const trackingModeRef = useRef<TrackingMode>({
  low: false,
  urgent: false,
});

  
  const [gpsError, setGpsError] =
    useState("");

  const [myLocation, setMyLocation] =
    useState<GPSLocation | null>(null);

  const [preview, setPreview] =
    useState<GPS.LocationObject | null>(
      null
    );

  const [attempt, retryAttempt] =
    useState(0);

  const [now, setNow] =
    useState(() => Date.now());

  // ==========================================
  // BACKGROUND TRACKING STATE
  // ==========================================

  const [
    backgroundEnabled,
    setBackgroundEnabled,
  ] = useState(false);

  const [
    trackingBusy,
    setTrackingBusy,
  ] = useState(false);

  const switching = useRef(false);

  // ==========================================
  // GPS FRESHNESS CLOCK
  // ==========================================

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 3000);

    return () => clearInterval(timer);
  }, []);

  const fix =
    myLocation &&
    now - myLocation.timestamp <=
      LOCAL_GPS_STALE_MS
      ? myLocation
      : null;

  // ==========================================
  // TOGGLE BACKGROUND TRACKING
  // ==========================================

  async function toggleBackgroundTracking(
  enabled: boolean
) {
  if (
    switching.current ||
    trackingBusy ||
    enabled === backgroundEnabled
  ) {
    return;
  }

  // Disable background tracking

  if (!enabled) {
    setBackgroundEnabled(false);
    return;
  }

  switching.current = true;

  try {
    if (Platform.OS !== "android") {
      Alert.alert(
        "Unavailable",
        "Background tracking is currently available on Android."
      );

      return;
    }

    const available =
      await TaskManager.isAvailableAsync();

    if (!available) {
      Alert.alert(
        "Development build required",
        "Install the SyncFleet development APK."
      );

      return;
    }

    // Check location services

    const servicesEnabled =
      await GPS.hasServicesEnabledAsync();

    if (!servicesEnabled) {
      Alert.alert(
        "Location disabled",
        "Please enable your phone's GPS."
      );

      return;
    }

    // Request foreground permission

    const foreground =
      await GPS.requestForegroundPermissionsAsync();

    if (!foreground.granted) {
      Alert.alert(
        "Location permission required",
        "Allow location access to continue."
      );

      return;
    }

    // Explain background location usage

    const confirmed = await new Promise<boolean>(
      (resolve) => {
        Alert.alert(
          "Enable background tracking?",

          "SyncFleet will collect and share your location with trip members even when the app is minimized or your screen is locked.\n\nSelect Allow all the time in the next screen.\n\nYou can disable tracking from Members or by leaving the trip.",

          [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => resolve(false),
            },

            {
              text: "Enable",
              onPress: () => resolve(true),
            },
          ],

          {
            cancelable: true,
            onDismiss: () => resolve(false),
          }
        );
      }
    );

    if (!confirmed) return;

    setTrackingBusy(true);

    // Check existing background permission

    let background =
      await GPS.getBackgroundPermissionsAsync();

    // Request if missing

    if (!background.granted) {
      background =
        await GPS.requestBackgroundPermissionsAsync();
    }

    console.log(
      "📍 Foreground permission:",
      foreground.status
    );

    console.log(
      "📍 Background permission:",
      background.status
    );

    if (!background.granted) {
      Alert.alert(
        "Background permission required",

        "Go to Settings → Apps → SyncFleet → Permissions → Location → Allow all the time."
      );

      return;
    }

    // Enable background GPS

    setBackgroundEnabled(true);

    console.log(
      "✅ Background tracking enabled"
    );
  } catch (error) {
    console.error(
      "Background tracking failed:",
      error
    );

    Alert.alert(
      "Tracking unavailable",
      "Could not enable background tracking."
    );
  } finally {
    switching.current = false;

    setTrackingBusy(false);
  }
}

  // ==========================================
  // TRACK LIVE GPS
  // ==========================================

  useEffect(() => {
    let active = true;

    let received = false;

    let subscription:
      | ReturnType<typeof watchTripGPS>
      | undefined;

    let expiry:
      | ReturnType<typeof setTimeout>
      | undefined;

    const slowTimer = setTimeout(() => {
      if (active && !received) {
        setGpsError(
          (previous) =>
            previous ||
            "Waiting for precise GPS"
        );
      }
    }, 12000);

    async function startTracking() {
      setTrackingBusy(true);

      try {
        const enabled =
          await GPS.hasServicesEnabledAsync();

        if (!enabled) {
          throw new Error(
            "Turn on phone location."
          );
        }

        const permission =
          await GPS.requestForegroundPermissionsAsync();

        if (!permission.granted) {
          throw new Error(
            "Allow SyncFleet location access."
          );
        }

        if (!active) return;

        // ==========================================
        // CACHED GPS PREVIEW
        // ==========================================

        void GPS.getLastKnownPositionAsync({
          maxAge: 90000,

          requiredAccuracy: 100,
        })
          .then((position) => {
            if (
              !position ||
              !active ||
              received
            ) {
              return;
            }

            setPreview(position);

            expiry = setTimeout(() => {
              setPreview(null);
            }, Math.max(
              0,
              position.timestamp +
                90000 -
                Date.now()
            ));
          })
          .catch(() => {});

        // ==========================================
        // START SELECTED GPS MODE
        // ==========================================

       subscription = watchTripGPS(
  backgroundEnabled,

  (location) => {
    if (!active) return;

    // Direct transmission to backend

   // Process GPS and transmit if required

const shouldUpdateUI =
  gpsSenderRef.current?.(
    location,

    trackingModeRef.current,

    (interval) => {
      subscription?.setIntervalMs(
        interval
      );
    }
  ) ?? true;

const firstReading = !received;

received = true;

// Skip unnecessary React state updates

if (!shouldUpdateUI && !firstReading) {
  return;
}

            setPreview(null);

            setGpsError("");

            setNow(Date.now());

            setMyLocation((previous) =>
              previous &&
              previous.timestamp >
                location.timestamp
                ? previous
                : location
            );
          },

          (trackingError) => {
            if (active) {
              setGpsError(
                trackingError.message
              );
            }
          }
        );

        await subscription.ready;
      } catch (error) {
        if (!active) return;

        const message =
          error instanceof Error
            ? error.message
            : "GPS unavailable.";

        setGpsError(message);

        // Restore normal GPS if service fails

        if (backgroundEnabled) {
          setBackgroundEnabled(false);

          Alert.alert(
            "Background tracking unavailable",

            `${message}\n\nRestoring normal GPS tracking.`
          );
        }
      } finally {
        if (active) {
          setTrackingBusy(false);
        }
      }
    }

    void startTracking();

    // ==========================================
    // CLEANUP
    // ==========================================

    return () => {
      active = false;

      clearTimeout(slowTimer);

      clearTimeout(expiry);

      subscription?.remove();
    };
  }, [attempt, backgroundEnabled]);

  // ==========================================
  // RETRY GPS
  // ==========================================

  function retryGPS() {
    setGpsError("");

    setPreview(null);

    retryAttempt((previous) => previous + 1);
  }

return {
  fix,
  now,
  myLocation,
  gpsError,
  preview,
  retryGPS,

  backgroundEnabled,
  toggleBackgroundTracking,
  trackingBusy,

  gpsSenderRef,
  trackingModeRef,
};
}
