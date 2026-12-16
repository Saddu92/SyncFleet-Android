import { randomUUID } from "node:crypto";

import haversine from "haversine-distance";

// ==========================================
// STATIONARY CONFIGURATION
// ==========================================

const MOVEMENT_THRESHOLD = 20;

const GPS_STALE_MS = 30000;

// ==========================================
// INSTALL STATIONARY DETECTION
// ==========================================

export function installStationary(
  socket,
  {
    current,
    hasSOS,
    sendSOS,
    waitMs = 300000,
    timeoutMs = 30000,
    auto = false,
  }
) {
  // ==========================================
  // LOCAL SESSION STATE
  // ==========================================

  let anchor;

  let since;

  let last;

  let pending;

  let checking;

  let timer;

  let owner;

  let suspect = false;

  let sending = false;

  // ==========================================
  // RESET STATIONARY DETECTION
  // ==========================================

  function reset() {
    clearTimeout(timer);

    // Close existing confirmation popup

    if (pending) {
      socket.emit("stationary-dismiss", {
        id: pending.id,
      });
    }

    pending = undefined;

    checking = undefined;

    anchor = undefined;

    last = undefined;

    suspect = false;
  }

  // ==========================================
  // VALIDATE CURRENT SOCKET SESSION
  // ==========================================

  function valid() {
    return (
      current() &&
      owner === socket.data.roomCode
    );
  }

  // ==========================================
  // HANDLE CONFIRMATION TIMEOUT
  // ==========================================

  function expire(prompt) {
    // Ignore outdated timers

    if (pending !== prompt) {
      return;
    }

    const escalate =
      valid() &&
      auto &&
      prompt.shown &&
      !suspect &&
      Date.now() - last <= GPS_STALE_MS;

    reset();

    if (escalate) {
      console.log(
        "🚨 Auto SOS triggered:",
        socket.data.username
      );

      void raise("automatic");
    }
  }

  // ==========================================
  // TRIGGER SOS
  // ==========================================

  async function raise(reason) {
    if (!current() || sending) {
      return;
    }

    sending = true;

    reset();

    try {
      await sendSOS(reason);
    } catch (error) {
      console.error(
        "SOS delivery failed:",
        error
      );

      socket.emit("stationary-error", {
        message:
          "SOS delivery failed. Contact your group directly.",
      });
    } finally {
      sending = false;
    }
  }

  // ==========================================
  // PROCESS INCOMING GPS SAMPLE
  // ==========================================

  async function sample(point, ts) {
    if (
      !current() ||
      sending ||
      !Number.isFinite(ts)
    ) {
      return;
    }

    // Reset if room changes

    if (owner !== socket.data.roomCode) {
      reset();

      owner = socket.data.roomCode;
    }

    // Ignore duplicate or outdated readings

    if (last != null && ts <= last) {
      return;
    }

    // First GPS reading or GPS interruption

    if (
      !anchor ||
      ts - last > GPS_STALE_MS
    ) {
      reset();

      anchor = point;

      since = ts;

      last = ts;

      return;
    }

    last = ts;

    // Calculate distance from stationary anchor

    const distance = haversine(
      anchor,
      point
    );

    // ==========================================
    // MOVEMENT DETECTION
    // ==========================================

    if (distance > MOVEMENT_THRESHOLD) {
      // Confirm movement using two readings

      if (suspect) {
        console.log(
          "🚗 Movement confirmed:",
          socket.data.username
        );

        reset();

        anchor = point;

        since = ts;

        last = ts;
      } else {
        suspect = true;
      }

      return;
    }

    // Ignore temporary GPS drift

    suspect = false;

    // ==========================================
    // CHECK STATIONARY DURATION
    // ==========================================

    if (
      pending ||
      checking ||
      ts - since < waitMs
    ) {
      return;
    }

    const task = randomUUID();

    checking = task;

    try {
      // Prevent duplicate SOS

      const active = await hasSOS();

      if (
        checking !== task ||
        !valid() ||
        suspect ||
        Date.now() - last > GPS_STALE_MS
      ) {
        return;
      }

      if (active) {
        since = ts;

        return;
      }

      // ==========================================
      // GENERATE SAFETY CONFIRMATION
      // ==========================================

      const prompt = {
        id: task,

        roomCode: owner,

        deadline: Date.now() + timeoutMs,

        auto,

        shown: false,

        waitMs,
      };

      pending = prompt;

      console.log(
        "⏳ Stationary confirmation:",
        socket.data.username
      );

      // Server-controlled countdown

      timer = setTimeout(() => {
        expire(prompt);
      }, timeoutMs);

      // Send privately to stationary member

      socket.emit("stationary-confirm", {
        ...prompt,

        serverNow: Date.now(),
      });
    } catch (error) {
      console.error(
        "Stationary check failed:",
        error
      );
    } finally {
      if (checking === task) {
        checking = undefined;
      }
    }
  }

  // ==========================================
  // HANDLE USER RESPONSE
  // ==========================================

  socket.on(
    "stationary-response",
    (data, ack) => {
      const reply = (ok) => {
        if (typeof ack === "function") {
          ack({ ok });
        }
      };

      const prompt = pending;

      // Validate confirmation identity

      if (
        !prompt ||
        !valid() ||
        data?.roomCode !== owner ||
        data?.id !== prompt.id ||
        Date.now() >= prompt.deadline
      ) {
        return reply(false);
      }

      switch (data.response) {
        // Popup successfully displayed

        case "shown":
          prompt.shown = true;

          console.log(
            "👁️ Confirmation displayed:",
            socket.data.username
          );

          break;

        // User confirmed safety

        case "yes":
          console.log(
            "✅ User is okay:",
            socket.data.username
          );

          reset();

          break;

        // User requested immediate help

        case "help":
          console.log(
            "🚨 User requested help:",
            socket.data.username
          );

          void raise("requested");

          break;

        default:
          return reply(false);
      }

      reply(true);
    }
  );

  // ==========================================
  // CLEANUP ON DISCONNECT
  // ==========================================

  socket.on("disconnect", reset);

  return {
    sample,
    reset,
    raise,
  };
}