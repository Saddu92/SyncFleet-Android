import {
  useState,
  useEffect,
  useRef,
} from "react";

import {
  getCameraConfig,
  calculateBearing,
  calculateDistance,
  getForwardCoordinate,
  smoothHeading,
  type Coordinate,
  type NavigationProgress,
} from "../../services/navigation";

import type {
  GPSLocation,
} from "../../services/location";

import type {
  LocationObject,
} from "expo-location";

import type MapView from "react-native-maps";

export function useDrivingCamera(
  fix: GPSLocation | null,
  preview: LocationObject | null,
  progress: NavigationProgress | null,
  visibleRoad: Coordinate[],
  follow: boolean
) {
  const mapRef = useRef<MapView>(null);

  const lastHeading = useRef(0);

  const hasHeading = useRef(false);

  const smoothedSpeed = useRef(0);

  const lastSpeedTimestamp =
    useRef<number | null>(null);

  const [mapLoaded, setMapLoaded] =
    useState(false);

  const [heading, setHeading] = useState(0);

  // Move camera to cached GPS preview

  useEffect(() => {
    if (
      !mapLoaded ||
      !follow ||
      !preview ||
      fix
    ) {
      return;
    }

    mapRef.current?.animateCamera(
      {
        center: {
          latitude: preview.coords.latitude,
          longitude: preview.coords.longitude,
        },
        zoom: 16,
        pitch: 40,
      },
      {
        duration: 350,
      }
    );
  }, [mapLoaded, follow, preview, fix]);

  // Live driving camera

  useEffect(() => {
    if (!fix) return;

    const currentSpeed = Math.max(
      0,
      fix.speed ?? 0
    );

    // Smooth speed to avoid sudden zoom changes

    if (
      lastSpeedTimestamp.current !==
      fix.timestamp
    ) {
      smoothedSpeed.current =
        lastSpeedTimestamp.current === null
          ? currentSpeed
          : smoothedSpeed.current * 0.6 +
            currentSpeed * 0.4;

      lastSpeedTimestamp.current =
        fix.timestamp;
    }

    let targetHeading = lastHeading.current;

    // Prefer actual GPS heading while moving

    if (
      currentSpeed > 1.5 &&
      fix.heading !== null &&
      fix.heading >= 0
    ) {
      targetHeading = fix.heading;
    }

    // Otherwise use upcoming road direction

    else if (
      visibleRoad.length >= 2 &&
      follow
    ) {
      const nextPoint = visibleRoad.find(
        (point) =>
          calculateDistance(
            visibleRoad[0],
            point
          ) >= 10
      );

      if (nextPoint) {
        targetHeading = calculateBearing(
          visibleRoad[0],
          nextPoint
        );
      }
    }

    // Smooth map rotation

    const newHeading = hasHeading.current
      ? smoothHeading(
          lastHeading.current,
          targetHeading
        )
      : targetHeading;

    hasHeading.current = true;
    lastHeading.current = newHeading;

    setHeading(newHeading);

    // Allow manual map exploration

    if (!mapLoaded || !follow) {
      return;
    }

    const cameraConfig = getCameraConfig(
      smoothedSpeed.current,
      progress?.distanceToNextTurn ?? Infinity
    );

    const speedKmh = currentSpeed * 3.6;

    let lookAheadDistance = 20;

    // Increase visible road at higher speeds

    if (speedKmh > 80) {
      lookAheadDistance = 100;
    } else if (speedKmh > 50) {
      lookAheadDistance = 70;
    } else if (speedKmh > 20) {
      lookAheadDistance = 45;
    }

    // Reduce look-ahead near turns

    if (
      progress &&
      progress.distanceToNextTurn < 120
    ) {
      lookAheadDistance = Math.min(
        lookAheadDistance,
        20
      );
    }

    const cameraCenter = getForwardCoordinate(
      {
        latitude: fix.latitude,
        longitude: fix.longitude,
      },
      newHeading,
      lookAheadDistance
    );

    mapRef.current?.animateCamera(
      {
        center: cameraCenter,
        heading: newHeading,
        pitch: cameraConfig.pitch,
        zoom: cameraConfig.zoom,
      },
      {
        duration: 1000,
      }
    );
  }, [
    fix,
    follow,
    mapLoaded,
    progress,
    visibleRoad,
  ]);

  return {
    mapRef,
    mapLoaded,
    setMapLoaded,
    heading,
  };
}