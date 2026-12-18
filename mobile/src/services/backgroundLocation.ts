import {
  AppState,
  Platform,
} from "react-native";

import * as Location from "expo-location";

import * as TaskManager from "expo-task-manager";

import {
  formatLocation,
  watchCurrentLocation,
  type GPSLocation,
} from "./location";
import {
  adaptiveWatch,
  type GPSInterval,
} from "./adaptiveWatch";

// ==========================================
// BACKGROUND GPS CONFIGURATION
// ==========================================

const TASK_NAME = "syncfleet.active-trip.v1";

const MAX_GPS_AGE = 15000;

const MAX_ACCURACY = 40;

// ==========================================
// TYPES
// ==========================================

type LocationListener = {
  fix: (location: GPSLocation) => void;

  error: (error: Error) => void;
};

// ==========================================
// ACTIVE LOCATION LISTENER
// ==========================================

let listener: LocationListener | undefined;

// Prevent simultaneous GPS start/stop operations

let operationQueue = Promise.resolve();

function enqueue<T>(
  operation: () => Promise<T>
) {
  const next = operationQueue.then(operation);

  operationQueue = next.then(
    () => {},
    () => {}
  );

  return next;
}

// ==========================================
// STOP NATIVE LOCATION SERVICE
// ==========================================

async function stopNativeService() {
  const running =
    await Location.hasStartedLocationUpdatesAsync(
      TASK_NAME
    );

  if (running) {
    await Location.stopLocationUpdatesAsync(
      TASK_NAME
    );

    console.log(
      "🔴 Background GPS service stopped"
    );
  }
}

// ==========================================
// REGISTER BACKGROUND TASK
// ==========================================

if (
  Platform.OS === "android" &&
  !TaskManager.isTaskDefined(TASK_NAME)
) {
  TaskManager.defineTask<{
    locations: Location.LocationObject[];
  }>(
    TASK_NAME,
    async ({ data, error }) => {
      // No active trip session

      if (!listener) {
        await enqueue(async () => {
          if (!listener) {
            await stopNativeService();
          }
        });

        return;
      }

      // Handle GPS errors

      if (error) {
        console.error(
          "Background GPS error:",
          error.message
        );

        listener.error(
          new Error(error.message)
        );

        return;
      }

      const locations =
        data?.locations ?? [];

      if (!locations.length) return;

      let latest: GPSLocation | undefined;

      // ==========================================
      // VALIDATE GPS READINGS
      // ==========================================

      for (const position of locations) {
        const location =
          formatLocation(position);

        // Ignore stale readings

        if (
          Date.now() - location.timestamp >
          MAX_GPS_AGE
        ) {
          continue;
        }

        // Ignore inaccurate GPS readings

        if (
          location.accuracy === null ||
          location.accuracy > MAX_ACCURACY
        ) {
          continue;
        }

        // Select only the newest valid reading

        if (
          !latest ||
          location.timestamp > latest.timestamp
        ) {
          latest = location;
        }
      }

      if (!latest) return;

      if (__DEV__) {
  console.log(
    "🛰️ Background GPS received",
    "| App:",
    AppState.currentState,
    "| Accuracy:",
    latest.accuracy,
    "| Time:",
    new Date().toLocaleTimeString()
  );
}

      // Update existing GPS state

      listener.fix(latest);
    }
  );
}

// ==========================================
// START GPS TRACKING
// ==========================================

export function watchTripGPS(
  backgroundEnabled: boolean,

  fix: LocationListener["fix"],

  error: LocationListener["error"]
) {
  let cancelled = false;

let watcher:
  | ReturnType<typeof adaptiveWatch>
  | undefined;

  const owner: LocationListener = {
    fix,
    error,
  };

  const ready = enqueue(async () => {
    if (cancelled) return;

    const available =
      Platform.OS === "android" &&
      (await TaskManager.isAvailableAsync());

    // Remove previously registered service

    if (available) {
      await stopNativeService();
    }

    if (cancelled) return;

    // ==========================================
    // NORMAL FOREGROUND GPS
    // ==========================================

    // ==========================================
// ADAPTIVE FOREGROUND TRACKING
// ==========================================

if (!backgroundEnabled) {
  if (__DEV__) {
    console.log(
      "📍 Adaptive GPS tracking started"
    );
  }

  watcher = adaptiveWatch(
    (interval) =>
      watchCurrentLocation(
        fix,
        error,
        interval
      )
  );

  await watcher.ready;

  return;
}

    // ==========================================
    // BACKGROUND SERVICE VALIDATION
    // ==========================================

    if (!available) {
      throw new Error(
        "Background tracking requires an Android development build."
      );
    }

    if (AppState.currentState !== "active") {
      throw new Error(
        "Open SyncFleet to start background tracking."
      );
    }

    listener = owner;

    try {
      // ==========================================
      // START ANDROID FOREGROUND SERVICE
      // ==========================================
console.log("🚀 Starting foreground service");

console.log(
  "App state:",
  AppState.currentState
);

console.log(
  "Background permission:",
  await Location.getBackgroundPermissionsAsync()
);

console.log(
  "Task defined:",
  TaskManager.isTaskDefined(TASK_NAME)
);
      await Location.startLocationUpdatesAsync(
        
        TASK_NAME,
        {
          accuracy:
            Location.Accuracy.BestForNavigation,

          timeInterval: 1500,

          distanceInterval: 0,

          foregroundService: {
            notificationTitle:
              "SyncFleet • Trip tracking",

            notificationBody:
              "Location tracking active. Open Members to change tracking.",

            notificationColor: "#00684E",

            killServiceOnDestroy: true,
          },
        }
      );

      console.log(
        "🟢 Background GPS service started"
      );
      console.log(
  "Service running:",
  await Location.hasStartedLocationUpdatesAsync(
    TASK_NAME
  )
);

console.log(
  "Task registered:",
  await TaskManager.isTaskRegisteredAsync(
    TASK_NAME
  )
);
    } catch (serviceError) {
      if (listener === owner) {
        listener = undefined;
      }

      await stopNativeService();

      throw serviceError;
    }
  });

  // ==========================================
  // CLEANUP
  // ==========================================

  function remove() {
    cancelled = true;

    if (listener === owner) {
      listener = undefined;
    }

    void enqueue(async () => {
      watcher?.remove();

      if (
        backgroundEnabled &&
        Platform.OS === "android" &&
        (await TaskManager.isAvailableAsync())
      ) {
        await stopNativeService();
      }
    }).catch((error) => {
      console.error(
        "GPS cleanup failed:",
        error
      );
    });
  }

 // ==========================================
// UPDATE FOREGROUND GPS INTERVAL
// ==========================================

function setIntervalMs(
  interval: GPSInterval
) {
  if (
    cancelled ||
    backgroundEnabled
  ) {
    return;
  }

  watcher?.setIntervalMs(interval);
}

return {
  ready,
  remove,
  setIntervalMs,
};
}