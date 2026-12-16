import { useEffect, useState } from "react";
import { getRoomByCode } from "../../services/room";
import type { Trip } from "./map.types";

export function useTrip(roomCode: string) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadTrip() {
      try {
        setLoading(true);
        setError("");
        setTrip(null);

        if (!roomCode) {
          throw new Error("Trip code is missing.");
        }

        const data = await getRoomByCode(roomCode);
        const loadedTrip: Trip = data.room ?? data;

        if (
          !loadedTrip.source ||
          !loadedTrip.destination
        ) {
          throw new Error(
            "Trip locations are unavailable."
          );
        }

        if (active) {
          setTrip(loadedTrip);
        }
      } catch (err: any) {
        if (active) {
          setError(
            err.response?.data?.message ||
            err.message ||
            "Unable to load trip."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadTrip();

    return () => {
      active = false;
    };
  }, [roomCode]);

  return {
    trip,
    loading,
    error,
  };
}