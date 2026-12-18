import jwt from "jsonwebtoken";

import User from "../models/User.js";

import Room from "../models/Room.js";

import {
  registerMemberJoin,
} from "../services/leadership.service.js";

// ==========================================
// SOCKET AUTHENTICATION AND ROOM VALIDATION
// ==========================================

export function installSocketAuth(socket) {
  let joining = false;

  let identity = null;

  socket.use(async ([event, data], next) => {
    // ======================================
    // AUTHENTICATE ROOM JOIN
    // ======================================

    if (event === "join-room") {
      // Prevent duplicate room registration
      if (joining || identity) {
        return;
      }

      joining = true;

      try {
        const roomCode = String(
          data?.roomCode ?? ""
        )
          .trim()
          .toUpperCase();

        // Validate room code
        if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
          throw new Error("Invalid room code");
        }

        // Validate token
        if (typeof data?.token !== "string") {
          throw new Error("Missing authentication token");
        }

        // Verify JWT
        const decoded = jwt.verify(
          data.token,
          process.env.JWT_SECRET,
          {
            algorithms: ["HS256"],
          }
        );

        if (
          typeof decoded.id !== "string" ||
          !Number.isFinite(decoded.exp)
        ) {
          throw new Error("Invalid authentication token");
        }

        // Fetch authenticated user and verify
        // room membership simultaneously
        const [user, membership] = await Promise.all([
          User.findById(decoded.id).select("name"),

          Room.exists({
            code: roomCode,
            members: decoded.id,
          }),
        ]);

        if (!user) {
          throw new Error("User not found");
        }

        if (!membership) {
          throw new Error(
            "User is not a member of this room"
          );
        }

        // Stop if disconnected during verification
        if (!socket.connected) {
          return;
        }

        const userId = String(user._id);

        // Register stable Redis joining order
        const joiningOrder = await registerMemberJoin(
          roomCode,
          userId
        );

        if (!socket.connected) {
          return;
        }

        // Maintain server-verified identity
        identity = {
          code: roomCode,

          id: userId,

          expires: decoded.exp * 1000,
        };

        // Replace client-provided details
        // with verified database values
        Object.assign(data, {
          roomCode,

          userId,

          username: user.name,
        });

        // Do not retain JWT in event payload
        delete data.token;

        console.log("✅ Socket authenticated:", {
          roomCode,
          userId,
          joiningOrder,
        });
      } catch (error) {
        console.error(
          "Socket authentication failed:",
          error.message
        );

        socket.emit("join-error", {
          message:
            "Could not verify trip access. Check login and membership.",
        });

        socket.disconnect(true);

        return;
      }

      // Continue to existing join-room handler
      return next();
    }

    // ======================================
    // VALIDATE ALL OTHER SOCKET EVENTS
    // ======================================

    if (!identity) {
      return;
    }

    // Ensure socket has actually joined the room
    if (!socket.rooms.has(identity.code)) {
      return;
    }

    // Reject expired authentication
    if (Date.now() >= identity.expires) {
      socket.disconnect(true);

      return;
    }

    // Allow verified events without payload

if (
  data == null &&
  [
    "manual-sos",
    "clear-sos",
    "get-geofence-state",
  ].includes(event)
) {
  return next();
}
    // Validate event payload
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    ) {
      return;
    }

    // Reject events targeting another room
    if (
      data.roomCode != null &&
      data.roomCode !== identity.code
    ) {
      return;
    }

    // Apply verified room and identity
    data.roomCode = identity.code;

    data.roomId = identity.code;

    data.userId = identity.id;

    // Continue to the appropriate event handler
    next();
  });
}