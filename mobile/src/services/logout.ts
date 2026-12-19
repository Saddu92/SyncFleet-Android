import { Platform } from "react-native";

import * as Location from "expo-location";

import * as TaskManager from "expo-task-manager";

import { removeToken } from "./storage";

import { disconnectSocket } from "./socket";

import {
  endFirebaseSession,
} from "./firebase";

// ==========================================
// STOP BACKGROUND TRACKING
// ==========================================

async function stopBackgroundTracking() {
  if (Platform.OS === "web") {
    return;
  }

  const available =
    await TaskManager.isAvailableAsync();

  if (!available) {
    return;
  }

  const tasks =
    await TaskManager.getRegisteredTasksAsync();

  const locationTasks = tasks.filter(
    (task) => task.taskType === "location"
  );

  for (const task of locationTasks) {
    const started =
      await Location.hasStartedLocationUpdatesAsync(
        task.taskName
      );

    if (started) {
      await Location.stopLocationUpdatesAsync(
        task.taskName
      );
    }
  }
}

// ==========================================
// COMPLETE LOGOUT
// ==========================================

export async function logoutUser() {
  disconnectSocket();

  let trackingStopped = true;

  try {
    await stopBackgroundTracking();
  } catch (error) {
    trackingStopped = false;

    if (__DEV__) {
      console.error(
        "GPS cleanup failed:",
        error
      );
    }
  }

  try {
    await endFirebaseSession();
  } finally {
    await removeToken();
  }

  return {
    trackingStopped,
  };
}