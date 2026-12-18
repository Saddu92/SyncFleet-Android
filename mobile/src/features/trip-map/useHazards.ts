import {
  useEffect,
  useState,
  useRef,
} from "react";

import { Alert } from "react-native";

import { socket } from "../../services/socket";

export type HazardType =
  | "Pothole"
  | "Accident"
  | "Roadblock"
  | "Traffic";

export type Hazard = {
  id: string;

  type: HazardType;

  lat: number;
  lng: number;

  sender: string;

  createdAt: number;
  expiresAt: number;
};

export function useHazards(
  roomCode: string,
  connected: boolean
) {
  const [hazards, setHazards] =
    useState<Hazard[]>([]);

  const reporting = useRef(false);

  // ==========================================
  // RECEIVE HAZARDS
  // ==========================================

  useEffect(() => {
    setHazards([]);

    if (!connected || !roomCode) return;

    function handleHazards(data: {
      roomCode: string;
      items: Hazard[];
      now: number;
    }) {
      if (
        data?.roomCode !== roomCode ||
        !Array.isArray(data.items) ||
        !Number.isFinite(data.now)
      ) {
        return;
      }

      const localNow = Date.now();

      setHazards(
        data.items.map((item) => ({
          ...item,

          expiresAt:
            localNow +
            (item.expiresAt - data.now),
        }))
      );
    }

    socket.on("hazards", handleHazards);

    socket.emit("get-hazards", {
      roomCode,
    });

    return () => {
      socket.off("hazards", handleHazards);
    };
  }, [connected, roomCode]);

  // ==========================================
  // REPORT HAZARD
  // ==========================================

  function reportHazard(type: HazardType) {
    if (reporting.current) return;

    if (!connected || !socket.connected) {
      Alert.alert(
        "Offline",
        "Connect to your trip to report a hazard."
      );

      return;
    }

    reporting.current = true;

    socket.volatile.timeout(6000).emit(
      "add-hazard",

      {
        roomCode,
        type,
      },

      (
        error: unknown,
        result?: {
          ok: boolean;
          error?: string;
        }
      ) => {
        reporting.current = false;

        if (error || !result?.ok) {
          Alert.alert(
            "Report unconfirmed",
            result?.error ||
              "Check your connection."
          );

          return;
        }

        console.log(
          "✅ Hazard reported:",
          type
        );
      }
    );
  }

  return {
    hazards,
    reportHazard,
  };
}