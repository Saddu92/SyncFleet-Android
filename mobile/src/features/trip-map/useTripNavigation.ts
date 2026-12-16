import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  calculateDistance,
  getNavigationProgress,
  getDirections,
  prepareRoute,
  type PreparedRoute,
  type NavigationProgress,
} from "../../services/navigation";

import {
  LOCAL_GPS_STALE_MS,
} from "./map.config";

import type { Location } from "./map.types";

import type {
  GPSLocation,
} from "../../services/location";

export function useTripNavigation(
  destination: Location | undefined,
  fix: GPSLocation | null
) {
  const [route, setRoute] =
    useState<PreparedRoute | null>(null);

  const [progress, setProgress] =
    useState<NavigationProgress | null>(null);

  const [status, setStatus] =
    useState("Finding route…");

  const [retry, setRetry] = useState(0);

  const session = useRef({
    last: 0,
    misses: 0,
    stamp: 0,
    previous: undefined as number | undefined,
    request: null as AbortController | null,
  });

  // Reset navigation when destination changes

  useEffect(() => {
    const state = (session.current = {
      last: 0,
      misses: 0,
      stamp: 0,
      previous: undefined,
      request: null as AbortController | null,
    });

    setRoute(null);
    setProgress(null);
    setStatus("Finding route…");

    return () => {
      state.request?.abort();
    };
  }, [destination]);

  // Calculate navigation progress

  useEffect(() => {
    const state = session.current;

    if (
      !destination ||
      !fix ||
      Date.now() - fix.timestamp >=
        LOCAL_GPS_STALE_MS
    ) {
      state.misses = 0;
      setProgress(null);
      return;
    }

    const end = {
      latitude: destination.lat,
      longitude: destination.lon,
    };

    // Already near destination

    if (
      calculateDistance(fix, end) < 20 &&
      !route
    ) {
      setStatus("At destination");
      setProgress(null);
      return;
    }

    // Prevent overlapping route requests

    if (state.request) {
      return;
    }

    // Match GPS with existing route

    if (route) {
      const match = getNavigationProgress(
        fix,
        route,
        state.previous
      );

      if (!match.isOffRoute) {
        state.previous = match.distanceTravelled;
        state.misses = 0;

        setProgress(match);
        setStatus("");

        return;
      }

      setProgress(null);

      // Count unique off-route readings

      if (state.stamp !== fix.timestamp) {
        state.stamp = fix.timestamp;
        state.misses++;
      }

      setStatus("Checking route…");

      // Require three off-route readings

      if (state.misses < 3) {
        return;
      }
    }

    // Minimum 20 seconds between requests

    if (Date.now() - state.last < 20000) {
      return;
    }

    const controller = new AbortController();

    state.request = controller;
    state.last = Date.now();

    setStatus(
      route ? "Rerouting…" : "Finding route…"
    );

    setProgress(null);
    setRoute(null);

    getDirections(
      {
        latitude: fix.latitude,
        longitude: fix.longitude,
      },
      end,
      controller.signal
    )
      .then((data) => {
        if (controller.signal.aborted) {
          return;
        }

        const prepared = prepareRoute(data);

        state.previous = 0;
        state.misses = 0;
        state.stamp = 0;
        state.request = null;

        setRoute(prepared);
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return;
        }

        state.request = null;

        setStatus(
          "Route unavailable · Tap to retry"
        );
      });
  }, [destination, fix, route, retry]);

  // Manual retry if routing fails

  function retryNow() {
    if (
      !session.current.request &&
      status.startsWith("Route unavailable")
    ) {
      session.current.last = 0;

      setRetry((value) => value + 1);
    }
  }

  return {
    route,
    progress: fix ? progress : null,
    status,
    retryNow,
  };
}