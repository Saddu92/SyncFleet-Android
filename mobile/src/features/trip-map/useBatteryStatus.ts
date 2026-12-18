import { useEffect, useState } from "react";

import * as Battery from "expo-battery";

import { AppState } from "react-native";

import { socket } from "../../services/socket";

export function useBatteryStatus(
  roomCode: string,
  connected: boolean
) {
  const [lowBatteryUsers, setLowBatteryUsers] =
    useState<Record<string, boolean>>({});

  useEffect(() => {
    setLowBatteryUsers({});

    if (!connected || !roomCode) return;

    let active = true;

    let previous: boolean | undefined;

    async function checkBattery() {
      try {
        const level =
          await Battery.getBatteryLevelAsync();

        if (
          !active ||
          !socket.connected ||
          level < 0
        ) {
          return;
        }

        const low = level < 0.15;
        // const low=true;

        if (previous === low) return;

        previous = low;

        socket.emit("battery-status", {
          roomCode,
          low,
        });
      } catch (error) {
        console.warn("Battery check failed", error);
      }
    }

    function handleBattery(data: {
      roomCode: string;
      socketId: string;
      low: boolean;
    }) {
      if (data.roomCode !== roomCode) return;

      setLowBatteryUsers((previous) => ({
        ...previous,
        [data.socketId]: data.low,
      }));
    }

    socket.on("battery-update", handleBattery);

    socket.emit("get-batteries", { roomCode });

    void checkBattery();

    const timer = setInterval(
      checkBattery,
      60000
    );

    const subscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") {
          void checkBattery();
        }
      }
    );

    return () => {
      active = false;

      clearInterval(timer);

      subscription.remove();

      socket.off("battery-update", handleBattery);
    };
  }, [roomCode, connected]);

  return lowBatteryUsers;
}