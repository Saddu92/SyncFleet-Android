import { useEffect, useState } from "react";

import type { GPSLocation } from "../../services/location";

export type WebPoint = {
  lat: number;
  lng: number;
};

// Calculate a position north of the reference point.

function offsetLocation(
  center: WebPoint,
  distance: number
): WebPoint {
  const earthRadius = 6371000;

  const latitudeOffset =
    (distance / earthRadius) * (180 / Math.PI);

  return {
    lat: center.lat + latitudeOffset,
    lng: center.lng,
  };
}

export function useWebGPS() {
  const [now, setNow] = useState(Date.now());

  const [realGPS, setRealGPS] =
    useState<GPSLocation | null>(null);

  const [simulatedGPS, setSimulatedGPS] =
    useState<GPSLocation | null>(null);

  const [simulationEnabled, setSimulationEnabled] =
    useState(false);

  const [simulationCenter, setSimulationCenter] =
    useState<WebPoint | null>(null);

  const [distance, setDistance] = useState(0);

  const [moving, setMoving] = useState(false);

  const [gpsError, setGpsError] = useState("");

  // ==========================================
  // CLOCK
  // ==========================================

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // ==========================================
  // REAL BROWSER GPS
  // ==========================================

  useEffect(() => {
    if (simulationEnabled) return;

    if (!navigator.geolocation) {
      setGpsError("Browser GPS unavailable.");
      return;
    }

    const watchId =
      navigator.geolocation.watchPosition(
        (position) => {
          setGpsError("");

          setRealGPS({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            heading: position.coords.heading,
            speed: position.coords.speed,
            timestamp: position.timestamp,
          });
        },

        (error) => {
          setGpsError(error.message);
        },

        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000,
        }
      );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [simulationEnabled]);

  // ==========================================
  // SIMULATED GPS
  // ==========================================

  useEffect(() => {
    if (
      !__DEV__ ||
      !simulationEnabled ||
      !simulationCenter
    ) {
      return;
    }

    function generateLocation() {
      if (!simulationCenter) return;

      const point = offsetLocation(
        simulationCenter,
        distance
      );

      setSimulatedGPS({
        latitude: point.lat,
        longitude: point.lng,
        accuracy: 5,
        heading: 0,
        speed: moving ? 10 : 0,
        timestamp: Date.now(),
      });
    }

    generateLocation();

    const timer = setInterval(
      generateLocation,
      3500
    );

    return () => clearInterval(timer);
  }, [
    simulationEnabled,
    simulationCenter,
    distance,
    moving,
  ]);

  // ==========================================
  // AUTOMATIC MOVEMENT
  // ==========================================

  useEffect(() => {
    if (!moving || !simulationEnabled) return;

    const timer = setInterval(() => {
      setDistance((previous) =>
        Math.min(previous + 35, 10000)
      );
    }, 3500);

    return () => clearInterval(timer);
  }, [moving, simulationEnabled]);

  // ==========================================
  // START SIMULATION
  // ==========================================

  function startSimulation(center: WebPoint) {
    if (!__DEV__) return;

    setSimulationCenter({
      lat: center.lat,
      lng: center.lng,
    });

    setDistance(0);
    setMoving(false);
    setSimulationEnabled(true);
    setGpsError("");
  }

  // ==========================================
  // STOP SIMULATION
  // ==========================================

  function stopSimulation() {
    setMoving(false);
    setSimulationEnabled(false);
    setSimulatedGPS(null);
    setSimulationCenter(null);
    setRealGPS(null);
    setDistance(0);
  }

  function simulateDistance(metres: number) {
    setMoving(false);
    setDistance(Math.max(0, metres));
  }

  const selectedGPS = simulationEnabled
    ? simulatedGPS
    : realGPS;

  const fix =
    selectedGPS &&
    now - selectedGPS.timestamp <= 15000
      ? selectedGPS
      : null;

  return {
    now,
    fix,
    gpsError,
    simulationEnabled,
    simulationCenter,
    distance,
    moving,
    setMoving,
    startSimulation,
    stopSimulation,
    simulateDistance,
  };
}