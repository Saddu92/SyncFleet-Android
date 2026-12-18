import { randomUUID } from "node:crypto";

const rooms = new Map();

const types = [
  "Pothole",
  "Accident",
  "Roadblock",
  "Traffic",
];

export function installHazards(
  io,
  socket,
  lastLocationUpdate,
  userSocketMap
) {
  // Validate room membership

  function allowed(code) {
    const s = socket.data;

    return (
      !!code &&
      code === s.roomCode &&
      !!s.userId &&
      socket.rooms.has(code) &&
      userSocketMap.get(s.userId) === socket.id
    );
  }

  // Return active hazards

  function snapshot(code) {
    const now = Date.now();

    const items = (rooms.get(code) ?? [])
      .filter((h) => h.expiresAt > now)
      .map(({ owner, ...item }) => item);

    return {
      roomCode: code,
      items,
      now,
    };
  }

  // Restore hazards after joining

  socket.on("get-hazards", (data) => {
    if (allowed(data?.roomCode)) {
      socket.emit(
        "hazards",
        snapshot(data.roomCode)
      );
    }
  });

  // Report new hazard

  socket.on("add-hazard", (data, ack) => {
    if (typeof ack !== "function") return;

    const { roomCode, type } = data ?? {};

    if (
      !allowed(roomCode) ||
      !types.includes(type)
    ) {
      return ack({
        ok: false,
        error: "Invalid room or report.",
      });
    }

    // Use server's last known GPS

    const fix =
      lastLocationUpdate.get(socket.id);

    const now = Date.now();

    const { lat, lng } = fix?.coords ?? {};

    if (
      !Number.isFinite(fix?.ts) ||
      now - fix.ts > 15000 ||
      fix.ts > now ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return ack({
        ok: false,
        error: "Wait for a fresh GPS location.",
      });
    }

    const list = rooms.get(roomCode) ?? [];

    const owner = socket.data.userId;

    // Prevent repeated reporting

    if (
      list.some(
        (h) =>
          h.owner === owner &&
          now - h.createdAt < 15000
      )
    ) {
      return ack({
        ok: false,
        error: "Wait 15 seconds between reports.",
      });
    }

    const report = {
      id: randomUUID(),

      owner,

      type,

      lat,
      lng,

      sender: socket.data.username,

      createdAt: now,

      expiresAt: now + 300000,
    };

    // Maximum 20 hazards per room

    rooms.set(
      roomCode,
      [...list, report].slice(-20)
    );

    io.to(roomCode).emit(
      "hazards",
      snapshot(roomCode)
    );

    console.log(
      "⚠️ Hazard reported:",
      type,
      socket.data.username
    );

    ack({ ok: true });

    // Automatically expire after 5 minutes

    setTimeout(() => {
      const remaining = (
        rooms.get(roomCode) ?? []
      ).filter((h) => h.id !== report.id);

      if (remaining.length) {
        rooms.set(roomCode, remaining);
      } else {
        rooms.delete(roomCode);
      }

      io.to(roomCode).emit(
        "hazards",
        snapshot(roomCode)
      );
    }, 300000).unref();
  });
}