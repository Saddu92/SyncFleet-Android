
  import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";
import haversine from "haversine-distance";
import orsRoutes from "./routes/orsRoutes.js";
import Room from "./models/Room.js";
import redis from "./utils/redis.js";
import crypto from "crypto";
import {
  installSocketAuth,
} from "./middlewares/socketAuth.js";
import {
  createPresence,
} from "./services/presence.service.js";
import {
  getGeofenceConfig,
  getRoomGeofenceState,
  processMemberGeofence,
  updateGeofenceRadius,
  getFenceBatch,
} from "./services/geofence-state.service.js";

import {
  isValidRadius,
} from "./services/geofence.service.js";
import {
  installStationary,
} from "./services/stationary.service.js";
import { installVoice } from "./services/voice.service.js";
import { randomUUID } from "node:crypto";

import {
  saveMessageOnce,
  validMessageId,
} from "../Backend/services/messageDedup.service.js";
import { installHazards } from "../Backend/services/hazard.servics.js";



// Redis Lua helpers to reduce command count (Upstash-friendly)
redis.defineCommand("setSosState", {
  numberOfKeys: 2,

  lua: `
    if ARGV[1] == "true"
      and redis.call("GET", KEYS[1]) == "true"
    then
      return 0
    end

    redis.call("SET", KEYS[1], ARGV[1])

    if tonumber(ARGV[3])
      and tonumber(ARGV[3]) > 0
    then
      redis.call(
        "EXPIRE",
        KEYS[1],
        tonumber(ARGV[3])
      )
    end

    if ARGV[1] == "true" then
      redis.call("SADD", KEYS[2], ARGV[2])
    else
      redis.call("SREM", KEYS[2], ARGV[2])
    end

    if tonumber(ARGV[3])
      and tonumber(ARGV[3]) > 0
    then
      redis.call(
        "EXPIRE",
        KEYS[2],
        tonumber(ARGV[3])
      )
    end

    return 1
  `,
});

redis.defineCommand("incrUnread", {
  numberOfKeys: 1,
  lua: `
    local users = redis.call("SMEMBERS", KEYS[1])
    local res = {}
    local ttl = tonumber(ARGV[3])
    for i = 1, #users do
      local u = users[i]
      if u ~= ARGV[1] then
        local key = ARGV[2] .. u
        local c = redis.call("INCR", key)
        if ttl and ttl > 0 then
          redis.call("EXPIRE", key, ttl)
        end
        res[#res + 1] = u
        res[#res + 1] = c
      end
    end
    return res
  `,
});

dotenv.config();
connectDB();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [
      "http://localhost:8081",
      "http://localhost:5173",
      process.env.FRONTEND_URL,
      "https://syncfleet-teal.vercel.app",
    ],
    methods: ["GET", "POST"],
    credentials: true,
  },
});

app.use(
  cors({
    origin: [
      "http://localhost:8081",
      "http://localhost:5173",
      process.env.FRONTEND_URL,
      "https://syncfleet-teal.vercel.app",
    ],
    credentials: true,
  })
);

app.get("/", (req, res) => {
  res.send("🚀 SyncFleet Backend is running");
});

app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/room", roomRoutes);
app.use("/api/ors", orsRoutes);

app.set("io", io);

const PORT = process.env.PORT || 5000;

const userSocketMap = new Map();

const ALERT_COOLDOWN = 30000;

// ==========================================
// ROOM PRESENCE MANAGERS
// ==========================================

const presenceManagers = new Map();

// ==========================================
// GET OR CREATE ROOM PRESENCE MANAGER
// ==========================================

function acquirePresenceManager(
  roomCode,
  originalLeaderId
) {
  let entry = presenceManagers.get(roomCode);

  if (!entry) {
    entry = {
  presence: createPresence(
  io,
  roomCode,
  String(originalLeaderId),

  // Leadership became active
  (status) => {

    const presence =
      getPresenceManager(roomCode);

    if (
      !presence ||
      presence !== entry?.presence ||
      !presence.canEvaluateGeofence()
    ) {
      return;
    }

    const currentStatus =
      presence.getStatus();

    // Ignore outdated leadership callbacks
    if (
      currentStatus.leaderId !== status.leaderId
    ) {
      return;
    }

    console.log(
      `🔄 Scheduling geofence evaluation ` +
      `after leadership activation in ${roomCode}`
    );

    // Re-evaluate every eligible member
    scheduleGeofence(
      roomCode,
      presence
    );
  }
),

      refs: 0,

      cleanupTimer: null,
    };

    presenceManagers.set(roomCode, entry);

    console.log(
      `✅ Presence manager created for ${roomCode}`
    );
  }

  // Cancel scheduled cleanup if someone rejoins
  clearTimeout(entry.cleanupTimer);

  entry.refs++;

  return entry;
}

// ==========================================
// RELEASE UNUSED PRESENCE MANAGER
// ==========================================

function releasePresenceManager(
  roomCode,
  entry
) {
  entry.refs--;

  // Other members are still connected
  if (entry.refs !== 0) {
    return;
  }

  // Wait for possible reconnection
  entry.cleanupTimer = setTimeout(() => {
    if (
      entry.refs !== 0 ||
      presenceManagers.get(roomCode) !== entry
    ) {
      return;
    }

    presenceManagers.delete(roomCode);

    entry.presence.destroy().catch((error) => {
      console.error(
        "Presence cleanup failed:",
        error.message
      );
    });

    console.log(
      `🧹 Presence manager removed for ${roomCode}`
    );
  }, 60000);

  entry.cleanupTimer.unref?.();
}

// ==========================================
// GET EXISTING PRESENCE MANAGER
// ==========================================

function getPresenceManager(roomCode) {
  return (
    presenceManagers.get(roomCode)?.presence ??
    null
  );
}


const SOS_SET_KEY = (roomCode) =>
  `room:${roomCode}:sos:users`;

const SOS_INIT_KEY = (roomCode) =>
  `room:${roomCode}:sos:init`;

const SOS_KEY = (roomCode, userId) =>
  `room:${roomCode}:user:${userId}:sos`;

const applySosState = (pipe, roomCode, userId, isSos) => {
  pipe.setSosState(
    SOS_KEY(roomCode, userId),
    SOS_SET_KEY(roomCode),
    isSos ? "true" : "false",
    userId,
    SOS_TTL_SEC
  );
};

// ==========================================
// STATIONARY CONFIGURATION
// ==========================================

function positiveMs(value, fallback) {
  const ms = Number(value);

  return (
    Number.isSafeInteger(ms) &&
    ms > 0 &&
    ms <= 2147483647
  )
    ? ms
    : fallback;
}

const STATIONARY_THRESHOLD = positiveMs(
  process.env.STATIONARY_THRESHOLD_MS,
  300000
);

const STATIONARY_CONFIRM_TIMEOUT = positiveMs(
  process.env.STATIONARY_CONFIRM_TIMEOUT_MS,
  30000
);

const LOCATION_EMIT_MS = process.env.LOCATION_EMIT_MS
  ? parseInt(process.env.LOCATION_EMIT_MS, 10)
  : 5000;

const LOCATION_MIN_MOVE_M = process.env.LOCATION_MIN_MOVE_M
  ? parseInt(process.env.LOCATION_MIN_MOVE_M, 10)
  : 5;

const CHAT_TTL_SEC = process.env.CHAT_TTL_SEC
  ? parseInt(process.env.CHAT_TTL_SEC, 10)
  : 120;

const CHAT_HISTORY_LIMIT = process.env.CHAT_HISTORY_LIMIT
  ? parseInt(process.env.CHAT_HISTORY_LIMIT, 10)
  : 50;

const LOCATIONS_TTL_SEC = process.env.LOCATIONS_TTL_SEC
  ? parseInt(process.env.LOCATIONS_TTL_SEC, 10)
  : 120;

const SOS_TTL_SEC = process.env.SOS_TTL_SEC
  ? parseInt(process.env.SOS_TTL_SEC, 10)
  : 180;

const UNREAD_TTL_SEC = process.env.UNREAD_TTL_SEC
  ? parseInt(process.env.UNREAD_TTL_SEC, 10)
  : 180;

const lastLocationUpdate = new Map();


console.log(
  `⏱️ Stationary threshold set to ${Math.round(
    STATIONARY_THRESHOLD / 1000
  )}s`
);




// ==========================================
// GEOFENCE CONFIGURATION BROADCAST
// ==========================================

const broadcastFenceVersions = new WeakMap();

function broadcastGeofenceReset(
  roomCode,
  presence,
  config
) {
  if (
    !presence ||
    !config ||
    getPresenceManager(roomCode) !== presence
  ) {
    return false;
  }

  const previousVersion =
    broadcastFenceVersions.get(presence);

  // Prevent duplicate or outdated resets
  if (
    previousVersion !== undefined &&
    config.version <= previousVersion
  ) {
    return false;
  }

  const leadership = presence.getStatus();

  // Verify current leadership
  if (
    leadership.leaderId !== config.leaderId
  ) {
    return false;
  }

  broadcastFenceVersions.set(
    presence,
    config.version
  );

  const center =
    presence.getLeaderLocation();

  io.to(roomCode).emit("geofence-reset", {
    roomCode,

    version: config.version,

    radius: config.radius,

    leaderId: config.leaderId,

    isTemporary: leadership.isTemporary,

    phase: leadership.phase,

    center: center
      ? {
          lat: center.lat,
          lng: center.lng,
        }
      : null,

    timestamp: Date.now(),
  });

  console.log(
    "🔄 Geofence configuration synchronized:",
    {
      roomCode,
      version: config.version,
      leaderId: config.leaderId,
      radius: config.radius,
    }
  );

  return true;
}


const fenceQueues = new WeakMap();

function scheduleGeofence(
  roomCode,
  presence,
  userId = null
) {
  // Ignore expired room sessions
  if (
    !presence ||
    getPresenceManager(roomCode) !== presence
  ) {
    return;
  }

  let queue = fenceQueues.get(presence);

  // Initialize queue for this room
  if (!queue) {
    queue = {
      running: false,
      all: false,
      ids: new Set(),
    };

    fenceQueues.set(presence, queue);
  }

  const leaderId =
    presence.getStatus().leaderId;

  // Leader movement or radius change
  // requires checking all members.
  if (
    userId == null ||
    String(userId) === String(leaderId)
  ) {
    queue.all = true;

    // Individual pending checks are now redundant
    queue.ids.clear();

  } else if (!queue.all) {

    // Store unique pending member IDs
    queue.ids.add(String(userId));
  }

  // Another evaluation is already running
  if (queue.running) {
    return;
  }

  queue.running = true;

  // ==========================================
  // PROCESS PENDING EVALUATIONS
  // ==========================================

  async function drain() {
    try {
      while (
        queue.all ||
        queue.ids.size > 0
      ) {

        // Stop if room manager was replaced
        if (
          getPresenceManager(roomCode) !== presence
        ) {
          break;
        }

        const id = queue.all
          ? null
          : queue.ids.values().next().value;

        queue.all = false;

        queue.ids.delete(id);

        try {
          await evaluateRoomGeofence(
            roomCode,
            id
          );

        } catch (error) {
          console.error(
            "Geofence evaluation failed:",
            roomCode,
            error
          );
        }
      }

    } finally {

      // Remove completed room queue
      fenceQueues.delete(presence);
    }
  }

  // Run independently from the GPS handler
  void drain().catch((error) => {
    console.error(
      "Geofence queue failed:",
      roomCode,
      error
    );
  });
}

// ==========================================
// REAL-TIME GEOFENCE EVALUATION
// ==========================================

async function evaluateRoomGeofence(
  roomCode,
  updatedUserId = null
) {
  const presence = getPresenceManager(roomCode);

  if (!presence || !presence.canEvaluateGeofence()) {
    return;
  }

  const config = await getGeofenceConfig(roomCode);

  if (!config?.leaderId) return;

  const { leaderId, radius, version } = config;

  const status = presence.getStatus();

  if (
    !presence.canEvaluateGeofence() ||
    String(status.leaderId) !== String(leaderId)
  ) {
    return;
  }

 const center = presence.getLeaderLocation();

if (!center) return;

// Synchronize configuration before
// broadcasting new member statuses
broadcastGeofenceReset(
  roomCode,
  presence,
  config
);

const onlineMembers = presence.getOnlineMembers();

  const leaderMoved =
    updatedUserId === null ||
    String(updatedUserId) === String(leaderId);

  // Update the shared geofence circle
  if (leaderMoved) {
    io.to(roomCode).emit("geofence-state-update", {
      roomCode,
      leaderId,
      radius,
      version,
      center: {
        lat: center.lat,
        lng: center.lng,
      },
    });
  }

  const membersToCheck = [...onlineMembers.entries()]
    .filter(([memberId]) => {
      // Leader is always the center
      if (String(memberId) === String(leaderId)) {
        return false;
      }

      // Leader moved → check everyone
      // Member moved → check only that member
      return (
        leaderMoved ||
        String(memberId) === String(updatedUserId)
      );
    });

if (!membersToCheck.length) return;

// ==========================================
// BATCH FETCH MEMBER STATES
// ==========================================

const memberIds = membersToCheck.map(
  ([memberId]) => memberId
);

const batchStates = await getFenceBatch(
  roomCode,
  memberIds
);

// Verify presence after Redis operation
if (
  getPresenceManager(roomCode) !== presence ||
  !presence.canEvaluateGeofence() ||
  presence.getStatus().leaderId !== leaderId
) {
  return;
}

// ==========================================
// PROCESS MEMBER STATES
// ==========================================

const results = await Promise.allSettled(
  membersToCheck.map(
    async ([memberId, location]) => {

      const initialRead =
        batchStates.get(memberId) ?? null;

      const result = await processMemberGeofence(
        roomCode,

        memberId,

        {
          ...center,
          userId: leaderId,
        },

        {
          ...location,
          userId: memberId,
        },

        version,

        initialRead
      );

      return {
        memberId,
        result,
      };
    }
  )
); 



  // Leadership or radius may have changed
  // while Redis operations were running.
  const latestConfig = await getGeofenceConfig(roomCode);

  if (
    getPresenceManager(roomCode) !== presence ||
    !presence.canEvaluateGeofence() ||
    !latestConfig ||
    latestConfig.version !== version ||
    String(latestConfig.leaderId) !== String(leaderId) ||
    String(presence.getStatus().leaderId) !== String(leaderId)
  ) {
    return;
  }

  for (const entry of results) {
    if (entry.status === "rejected") {
      console.error(
        "Member geofence evaluation failed:",
        entry.reason
      );
      continue;
    }

    const { memberId, result } = entry.value;

    if (!result) continue;

    const socketId = userSocketMap.get(memberId);

    const memberSocket =
      io.sockets.sockets.get(socketId);

    if (
      !memberSocket ||
      memberSocket.data.roomCode !== roomCode ||
      String(memberSocket.data.userId) !== String(memberId)
    ) {
      continue;
    }

    const username =
      memberSocket.data.username || "Trip member";

    const payload = {
      roomCode,
      userId: memberId,
      socketId,
      username,
      leaderId,
      version,
      seq: result.state.seq,
      isOutside: result.state.isOutside,
      distance: Math.round(result.distance),
      radius,
      exceededBy: Math.round(
        Math.max(0, result.distance - radius)
      ),
      timestamp: Date.now(),
    };

    // Update member marker status
    io.to(roomCode).emit("geofence-update", payload);

    // MEMBER EXITED
    if (result.event === "EXIT") {
      const message =
        `⚠️ ${username} is ${payload.exceededBy} m ` +
        `outside the geofence.`;

      io.to(roomCode).emit("anomaly-alert", {
        ...payload,
        type: "geofence",
        event: "EXIT",
        message,
      });

      io.to(roomCode).emit("room-message", {
        from: "System",
        type: "warning",
        content: message,
        timestamp: Date.now(),
      });

      console.log(
        `⚠️ GEOFENCE EXIT | ${roomCode} | ${username}`
      );
    }

    // MEMBER RETURNED
    if (result.event === "RETURN") {
      const message =
        `✅ ${username} is back inside the geofence.`;

      io.to(roomCode).emit("anomaly-alert", {
        ...payload,
        type: "geofence",
        event: "RETURN",
        message,
      });

      io.to(roomCode).emit("room-message", {
        from: "System",
        type: "info",
        content: message,
        timestamp: Date.now(),
      });

      console.log(
        `✅ GEOFENCE RETURN | ${roomCode} | ${username}`
      );
    }
  }
}

// ==========================================
// SEND CURRENT GEOFENCE SNAPSHOT
// ==========================================

async function sendGeofenceSnapshot(
  socket,
  roomCode
) {
  const presence = getPresenceManager(roomCode);

  if (!presence) return;

  // Fetch shared geofence state from Redis
  const snapshot = await getRoomGeofenceState(
    roomCode
  );

  // Verify socket is still valid
  if (
    !socket.connected ||
    socket.data.roomCode !== roomCode ||
    userSocketMap.get(socket.data.userId) !== socket.id ||
    getPresenceManager(roomCode) !== presence
  ) {
    return;
  }

  const config = snapshot?.config;

  if (!config) return;

  const leadership = presence.getStatus();

  // Prevent outdated leadership information
  if (
    String(leadership.leaderId) !==
    String(config.leaderId)
  ) {
    return;
  }

  const center = presence.getLeaderLocation();

  const memberStates = {};
  const memberSequences = {};

  // Prepare member geofence status
  for (const [memberId, state] of Object.entries(
    snapshot.members || {}
  )) {
    // Leader is the center of the geofence
    if (
      String(memberId) === String(config.leaderId)
    ) {
      continue;
    }

    memberStates[memberId] = state.isOutside
      ? "outside"
      : "inside";

    memberSequences[memberId] = state.seq ?? 0;
  }

  // Send existing member statuses
socket.emit("geofence-init", {
  roomCode,

  version: config.version,

  leaderId: config.leaderId,

  radius: config.radius,

  members: memberStates,

  sequences: memberSequences,
});

  // Send current radius
  socket.emit("geofence-radius-update", {
    roomCode,
    radius: config.radius,
    leaderId: config.leaderId,
    version: config.version,
  });

  // Send shared geofence circle
  socket.emit("geofence-state-update", {
    roomCode,

    leaderId: config.leaderId,

    radius: config.radius,

    version: config.version,

    phase: leadership.phase,

    center: center
      ? {
          lat: center.lat,
          lng: center.lng,
        }
      : null,
  });
}

// SOCKET HANDLERS
io.on("connection", (socket) => {
  console.log(`🔌 New client connected: ${socket.id}`);
  installVoice(io, socket, redis, {
  historyLimit: CHAT_HISTORY_LIMIT,
  chatTTL: CHAT_TTL_SEC,
});

  // Authenticate incoming socket events
  installSocketAuth(socket);


    socket.on("join-room", async ({ roomCode, username, userId }) => {
      try {
  // Fetch original room creator
  const room = await Room.findOne({
    code: roomCode,
    members: userId,
  }).select("createdBy");

  if (!room) {
    throw new Error(
      "Room not found or membership unavailable."
    );
  }

  if (!socket.connected) {
    return;
  }

  const originalLeaderId =
    room.createdBy.toString();
   // ==========================================
// LOAD CHAT AND SOS INFORMATION
// ==========================================

const joinPipe = redis.pipeline();

// Register chat participant
joinPipe.sadd(
  `room:${roomCode}:chat:users`,
  userId
);

// Fetch active SOS users
joinPipe.smembers(
  SOS_SET_KEY(roomCode)
);

// Check SOS initialization
joinPipe.get(
  SOS_INIT_KEY(roomCode)
);

const joinResults = await joinPipe.exec();

if (!joinResults) {
  throw new Error("Failed to load room information.");
}

for (const [error] of joinResults) {
  if (error) {
    throw error;
  }
}

let sosUserIds = joinResults[1]?.[1] || [];
    const sosState = {};

    // One-time fallback for legacy keys; populate set to avoid future KEYS.
    if (!sosUserIds.length) {
     const init = joinResults[2]?.[1];

      if (!init) {
        const sosKeys = await redis.keys(
          `room:${roomCode}:user:*:sos`
        );

        if (sosKeys.length) {
          const pipe = redis.pipeline();

          for (const key of sosKeys) {
            pipe.get(key);
          }

          const results = await pipe.exec();
          const migratePipe = redis.pipeline();

          for (let i = 0; i < sosKeys.length; i++) {
            const val = results[i]?.[1];

            if (val === "true") {
              const [, , , legacyUserId] = sosKeys[i].split(":");
              sosUserIds.push(legacyUserId);
              migratePipe.sadd(
                SOS_SET_KEY(roomCode),
                legacyUserId
              );
            }
          }

          migratePipe.set(SOS_INIT_KEY(roomCode), "1");
          await migratePipe.exec();
        } else {
          await redis.set(SOS_INIT_KEY(roomCode), "1");
        }
      }
    }

    for (const sosUserId of sosUserIds) {
      const socketId = userSocketMap.get(sosUserId);
      if (socketId) {
        sosState[socketId] = true;
      }
    }

    socket.emit("sos-init", sosState);
socket.emit("sos-users", {
  roomCode,

  ids: sosUserIds.map(String),
});

    if (!roomCode || !username || !userId) {
      console.warn("⚠ join-room failed:", {
        roomCode,
        username,
        userId,
      });
      return;
    }

 // ==========================================
// REGISTER SOCKET AND PRESENCE
// ==========================================

if (!socket.connected) {
  return;
}

const entry = acquirePresenceManager(
  roomCode,
  originalLeaderId
);

const presence = entry.presence;

// Store verified socket information
socket.data.roomCode = roomCode;

socket.data.userId = userId;

socket.data.username = username;

socket.data.presence = presence;

// Release manager reference on disconnect
// socket.once("disconnect", () => {
//   releasePresenceManager(roomCode, entry);
// });
socket.on("disconnect", async (reason) => {
  console.log(
    "🔴 Disconnect reason:",
    reason,
    "| Time:",
    new Date().toLocaleTimeString()
  )
});


// ==========================================
// REPLACE OLD SOCKET CONNECTION
// ==========================================

const oldSocketId = userSocketMap.get(userId);

if (
  oldSocketId &&
  oldSocketId !== socket.id
) {
  const oldSocket =
    io.sockets.sockets.get(oldSocketId);

  if (oldSocket) {
    oldSocket.disconnect(true);

    console.log(
      `🔄 Replacing previous socket for ${username}`
    );
  }
}

userSocketMap.set(userId, socket.id);

// Verify this is still the active connection
const isCurrentSocket = () =>
  socket.connected &&
  userSocketMap.get(userId) === socket.id;

// ==========================================
// REGISTER MEMBER IN PRESENCE MANAGER
// ==========================================

await presence.join(
  userId,
  socket.id
);

if (!isCurrentSocket()) {
  return;
}

// ==========================================
// UPDATE REDIS ONLINE STATUS
// ==========================================

const onlinePipe = redis.pipeline();

onlinePipe.set(
  `room:${roomCode}:user:${userId}:status`,
  "online",
  "EX",
  20
);

onlinePipe.sadd(
  `room:${roomCode}:chat:users`,
  userId
);

await onlinePipe.exec();

if (!isCurrentSocket()) {
  return;
}

// ==========================================
// JOIN SOCKET.IO ROOM
// ==========================================

await socket.join(roomCode);

if (!isCurrentSocket()) {
  return;
}

// Send current leadership to joining member
socket.emit(
  "leadership-state",
  presence.getStatus()
);

// ==========================================
// SEND INITIAL GEOFENCE SNAPSHOT
// ==========================================

try {
  await sendGeofenceSnapshot(
    socket,
    roomCode
  );
} catch (error) {
  console.error(
    "Failed to send initial geofence snapshot:",
    error
  );
}

// Ensure socket is still connected
if (!isCurrentSocket()) {
  return;
}

// Notify other members
socket.to(roomCode).emit("user-status", {
  userId,
  status: "online",
});

// Permanent room ownership
const isCreator =
  originalLeaderId === String(userId);

socket.data.isCreator = isCreator;

console.log("✅ Member registered:", {
  roomCode,
  username,
  isCreator,
  connectedMembers: presence.getMemberCount(),
});

        

        console.log(
          `👤 ${username} (${userId}) joined room ${roomCode} ${
            isCreator ? "(CREATOR)" : ""
          }`
        );

        const users = [
          ...(io.sockets.adapter.rooms.get(roomCode) || []),
        ].map((socketId) => {
          const sock = io.sockets.sockets.get(socketId);

          return {
            socketId,
            userId: sock?.data.userId,
            username: sock?.data.username,
            isCreator: sock?.data.isCreator || false,
          };
        });

        // Send the joining client the latest known positions.
        const savedLocations = await redis.hgetall(
          `room:${roomCode}:locations`
        );
if (!isCurrentSocket()) {
  return;
}
        for (const member of users) {
          if (
            !member.socketId ||
            member.socketId === socket.id
          ) {
            continue;
          }

          const savedLocation = savedLocations[member.socketId];
          if (!savedLocation) continue;

          try {
            socket.emit("location-update", {
              socketId: member.socketId,
              userId: member.userId,
              username: member.username,
              coords: JSON.parse(savedLocation),
              isCreator: member.isCreator,
            });
          } catch (error) {
            console.error(
              `Invalid saved location for socket ${member.socketId}:`,
              error
            );
          }
        }

        io.to(roomCode).emit("room-users", users);

            socket.to(roomCode).emit("user-joined", {
      username,
      userId,
      socketId: socket.id,
      isCreator,
    });

  } catch (error) {
    console.error(
      "❌ Room join failed:",
      error.message
    );

    socket.emit("join-error", {
      message: "Unable to join the trip.",
    });

    socket.disconnect(true);
  }
});

  socket.on("get-chat-history", async ({ roomCode }) => {
    const raw = await redis.lrange(
      `room:${roomCode}:chat:messages`,
      -CHAT_HISTORY_LIMIT,
      -1
    );

    const messages = raw.map(JSON.parse);
    socket.emit("chat-history", messages);
  });

  socket.on("get-unread-count", async ({ roomCode, userId }) => {
    const count =
      (await redis.get(
        `room:${roomCode}:chat:unread:${userId}`
      )) || 0;

    socket.emit("unread-count", Number(count));
  });

  socket.on("mark-chat-seen", async ({ roomCode, userId }) => {
    await redis.del(`room:${roomCode}:chat:unread:${userId}`);
    socket.emit("unread-count", 0);
  });

  // ==========================================
// VALIDATE ACTIVE SOCKET
// ==========================================

const isCurrent = () =>
  Boolean(
    socket.connected &&
    socket.data.roomCode &&
    socket.data.userId &&
    userSocketMap.get(
      socket.data.userId
    ) === socket.id
  );

// ==========================================
// INSTALL STATIONARY DETECTION
// ==========================================

const safety = installStationary(socket, {
  current: isCurrent,

  waitMs: STATIONARY_THRESHOLD,

  timeoutMs: STATIONARY_CONFIRM_TIMEOUT,

  auto:
    process.env.ENABLE_AUTO_SOS === "true",

  // Check existing SOS in Redis

  hasSOS: async () => {
    const value = await redis.get(
      SOS_KEY(
        socket.data.roomCode,
        socket.data.userId
      )
    );

    return value === "true";
  },

  // Activate SOS

  async sendSOS(reason) {
    const {
      roomCode,
      userId,
      username,
    } = socket.data;

    const pipe = redis.pipeline();

    applySosState(
      pipe,
      roomCode,
      userId,
      true
    );

    const results = await pipe.exec();

    if (!results?.length) {
      throw new Error(
        "Unable to save SOS state."
      );
    }

    const [error, changed] = results[0];

    if (error) {
      throw error;
    }

    // Prevent duplicate broadcasting

    if (!changed) {
      return;
    }

    console.log(
      "🚨 SOS activated:",
      username,
      reason
    );

    // Broadcast SOS to entire group

    io.to(roomCode).emit("user-sos", {
      roomCode,

      socketId: socket.id,

      username,

      userId,

      reason,
    });

    const content =
      reason === "automatic"
        ? username +
          " did not answer the safety check. Please check on them."
        : username +
          " is requesting help!";

    // Broadcast system message

    io.to(roomCode).emit("room-message", {
      from: "System",

      type: "sos",

      content,

      timestamp: Date.now(),
    });
  },
});

 socket.on("location-update", async ({
  roomCode,
  coords
}) => {
  // ==========================================
  // VERIFY CURRENT SOCKET SESSION
  // ==========================================

  const {
    userId,
    presence,
  } = socket.data;

  // Use authenticated room code
  roomCode = socket.data.roomCode;

  if (
    !roomCode ||
    !userId ||
    !presence ||
    !coords
  ) {
    return;
  }

  // Ignore packets from superseded sockets
  if (
    userSocketMap.get(userId) !== socket.id
  ) {
    return;
  }

  // Validate GPS coordinates
  if (
    !Number.isFinite(coords.lat) ||
    !Number.isFinite(coords.lng) ||
    Math.abs(coords.lat) > 90 ||
    Math.abs(coords.lng) > 180
  ) {
    return;
  }

  coords = {
    lat: coords.lat,
    lng: coords.lng,
  };
console.log(
  "📍 GPS RECEIVED",
  "| User:", socket.data.username,
  "| Time:", new Date().toLocaleTimeString(),
  "| Socket:", socket.id
);
    const isCreator = socket.data.isCreator || false;

    // Server-side rate limit to reduce Redis load.
    const now = Date.now();
    const last = lastLocationUpdate.get(socket.id);

    if (last) {
      try {
        const dist = haversine(last.coords, coords);

        if (
          dist < LOCATION_MIN_MOVE_M &&
          now - last.ts < LOCATION_EMIT_MS
        ) {
          return;
        }
      } catch {
        // Ignore distance errors and continue.
      }
    }
    // ==========================================
// UPDATE MEMBER PRESENCE LOCATION
// ==========================================

let presenceLocation;

try {
  presenceLocation =
    await presence.updateLocation(
      userId,
      socket.id,
      coords
    );

  // Ignore rejected or outdated locations
  if (!presenceLocation) {
    return;
  }

  // Ensure socket is still active
  if (
    !socket.connected ||
    userSocketMap.get(userId) !== socket.id
  ) {
    return;
  }

  // Use validated coordinates
  coords = {
    lat: presenceLocation.lat,
    lng: presenceLocation.lng,
  };

} catch (error) {
  console.error(
    "❌ Presence location update failed:",
    error.message
  );

  return;
}

    // ==========================================
// PREVENT OUTDATED LOCATION UPDATES
// ==========================================

const previousFix =
  lastLocationUpdate.get(socket.id);

if (
  previousFix &&
  presenceLocation.ts <= previousFix.ts
) {
  return;
}

// ==========================================
// UPDATE LOCAL GPS CACHE
// ==========================================

lastLocationUpdate.set(socket.id, {
  coords,
  ts: presenceLocation.ts,
});

// ==========================================
// PROCESS STATIONARY DETECTION
// ==========================================

void safety.sample(
  coords,
  presenceLocation.ts
);

// ==========================================
// IMMEDIATE LIVE LOCATION BROADCAST
// ==========================================

const leadership = presence.getStatus();

const isLeader =
  leadership.leaderId != null &&
  String(leadership.leaderId) === String(userId);

io.to(roomCode).emit("location-update", {
  socketId: socket.id,

  username: socket.data.username,

  userId,

  coords,

  isCreator,

  isLeader,

  isTemporaryLeader:
    isLeader && leadership.isTemporary,

  leadershipPhase: leadership.phase,

  timestamp: presenceLocation.ts,
});

    const redisKey = `room:${roomCode}:locations`;
    const currentKey = socket.id;
    const prevKey = `${socket.id}:prev`;





  // ==========================================
// EVALUATE SHARED GEOFENCE
// ==========================================
// ==========================================
// PER-ROOM GEOFENCE PROCESSING QUEUE
// ==========================================


// ==========================================
// SCHEDULE GEOFENCE EVALUATION
// ==========================================


// Prevent stale socket updates
if (
  !socket.connected ||
  userSocketMap.get(userId) !== socket.id ||
  socket.data.roomCode !== roomCode
) {
  return;
}
scheduleGeofence(
  roomCode,
  presence,
  userId
);

// ==========================================
// SAVE LATEST LOCATION IN REDIS
// ==========================================

const locPipe = redis.pipeline();

locPipe.hset(redisKey, {
  [prevKey]: JSON.stringify(coords),

  [currentKey]: JSON.stringify(coords),
});

// Refresh location expiry

if (LOCATIONS_TTL_SEC > 0) {
  locPipe.expire(
    redisKey,
    LOCATIONS_TTL_SEC
  );
}

// ==========================================
// REFRESH MEMBER ONLINE STATUS
// Even when member is stationary
// ==========================================

locPipe.set(
  `room:${roomCode}:user:${userId}:status`,
  "online",
  "EX",
  20
);

await locPipe.exec();

});



 // ==========================================
// MANUAL SOS
// ==========================================

socket.on("manual-sos", () => {
  if (!isCurrent()) {
    return;
  }

  void safety.raise("manual");
}); 

  // ==========================================
// UPDATE GEOFENCE RADIUS
// ==========================================

socket.on(
  "geofence-radius-update",
  async (data = {}) => {
    try {
      const { roomCode, radius } = data ?? {};

      const {
        userId,
        username,
        presence,
      } = socket.data;

      // Verify authenticated socket
      if (
        !socket.connected ||
        !roomCode ||
        !userId ||
        !presence ||
        roomCode !== socket.data.roomCode ||
        userSocketMap.get(userId) !== socket.id ||
        getPresenceManager(roomCode) !== presence
      ) {
        return;
      }

      // Validate radius
      if (
        typeof radius !== "number" ||
        !isValidRadius(radius)
      ) {
        return socket.emit("geofence-error", {
          message:
            "Radius must be between 50 and 5000 metres.",
        });
      }

      // Only active leader can change radius
      if (!presence.isActiveLeader(userId)) {
        return socket.emit("geofence-error", {
          message:
            "Only the active leader can change the geofence radius.",
        });
      }

      // Update shared Redis configuration
      const config = await updateGeofenceRadius(
        roomCode,
        userId,
        radius
      );

      if (!config) {
        return socket.emit("geofence-error", {
          message:
            "Geofence configuration changed. Please try again.",
        });
      }

      // Prevent broadcasting outdated configuration
      const latestConfig =
        await getGeofenceConfig(roomCode);

      if (
        !latestConfig ||
        latestConfig.version !== config.version ||
        getPresenceManager(roomCode) !== presence
      ) {
        return;
      }

      const center = presence.getLeaderLocation();
      // Invalidate previous geofence statuses
broadcastGeofenceReset(
  roomCode,
  presence,
  latestConfig
);

      // Broadcast updated radius to everyone
      io.to(roomCode).emit("geofence-radius-update", {
        roomCode,
        radius: config.radius,
        leaderId: config.leaderId,
        version: config.version,
      });

      // Update shared geofence circle
      io.to(roomCode).emit("geofence-state-update", {
        roomCode,
        leaderId: config.leaderId,
        radius: config.radius,
        version: config.version,

        center: center
          ? {
              lat: center.lat,
              lng: center.lng,
            }
          : null,
      });

      console.log(
        `📏 Geofence radius updated to ${config.radius}m ` +
        `by ${username} in room ${roomCode}`
      );

      // Re-evaluate all online members
    // ==========================================
// SCHEDULE FULL GEOFENCE RE-EVALUATION
// ==========================================

scheduleGeofence(
  roomCode,
  presence
);

    } catch (error) {
      console.error(
        "Geofence radius update failed:",
        error
      );

      socket.emit("geofence-error", {
        message:
          "Unable to update geofence radius.",
      });
    }
  }
);
// ==========================================
// GET CURRENT GEOFENCE STATE
// ==========================================

socket.on("get-geofence-state", async () => {
  try {
    const {
      roomCode,
      userId,
      presence,
    } = socket.data;

    if (
      !socket.connected ||
      !roomCode ||
      !userId ||
      !presence ||
      userSocketMap.get(userId) !== socket.id ||
      getPresenceManager(roomCode) !== presence
    ) {
      return;
    }

    await sendGeofenceSnapshot(
      socket,
      roomCode
    );

  } catch (error) {
    console.error(
      "Failed to fetch geofence state:",
      error
    );

    socket.emit("geofence-error", {
      message:
        "Unable to fetch geofence information.",
    });
  }
});

    // ==========================================
// CHAT MESSAGE — OFFLINE QUEUE SUPPORT
// ==========================================

socket.on(
  "chat-message",
  async (data, ack) => {
    const reply = (result) => {
      if (typeof ack === "function") {
        ack(result);
      }
    };

    try {
      const {
        roomCode,
        message,
        clientMessageId,
      } = data ?? {};

      const userId = socket.data.userId;

      const username = socket.data.username;

      // ==========================================
      // VALIDATE ROOM MEMBERSHIP
      // ==========================================

      if (
        !userId ||
        !username ||
        !roomCode ||
        socket.data.roomCode !== roomCode ||
        !socket.rooms.has(roomCode) ||
        userSocketMap.get(userId) !== socket.id
      ) {
        return reply({
          ok: false,
          error: "Invalid room session",
          retryable: false,
        });
      }

      // ==========================================
      // VALIDATE MESSAGE
      // ==========================================

      const content =
        typeof message?.content === "string"
          ? message.content.trim()
          : "";

      if (!content || content.length > 150) {
        return reply({
          ok: false,
          error: "Invalid message",
          retryable: false,
        });
      }

      if (
        clientMessageId !== undefined &&
        !validMessageId(clientMessageId)
      ) {
        return reply({
          ok: false,
          error: "Invalid message ID",
          retryable: false,
        });
      }

      // Support existing frontend until Phase 4C

      const requestId =
        clientMessageId ?? randomUUID();

      // ==========================================
      // CREATE CHAT MESSAGE
      // ==========================================

      const chatMessage = {
        id: randomUUID(),

        clientMessageId: requestId,

        roomCode,

        sender: username,

        senderId: userId,

        content,

        type: "text",

        timestamp: Date.now(),
      };

      // ==========================================
      // SAVE ONLY ONCE
      // ==========================================

      const result = await saveMessageOnce(
        redis,
        {
          roomCode,

          userId,

          clientMessageId: requestId,

          message: chatMessage,

          historyLimit: CHAT_HISTORY_LIMIT,

          chatTTL: CHAT_TTL_SEC,
        }
      );

      // ==========================================
      // DUPLICATE MESSAGE
      // ==========================================

      if (!result.created) {
        console.log(
          "♻️ Duplicate message prevented:",
          requestId
        );

        return reply({
          ok: true,

          duplicate: true,

          messageId: result.message.id,

          clientMessageId: requestId,

          timestamp: result.message.timestamp,
        });
      }

      // ==========================================
      // BROADCAST MESSAGE
      // ==========================================

      io.to(roomCode).emit(
        "chat-message",
        result.message
      );

      // ==========================================
      // ACKNOWLEDGE SENDER
      // ==========================================

      reply({
        ok: true,

        duplicate: false,

        messageId: result.message.id,

        clientMessageId: requestId,

        timestamp: result.message.timestamp,
      });

      console.log(
        "💬 Message accepted:",
        requestId
      );

      // ==========================================
      // UPDATE EXISTING UNREAD COUNTERS
      // ==========================================

      try {
        const unreadPairs =
          await redis.incrUnread(
            `room:${roomCode}:chat:users`,

            userId,

            `room:${roomCode}:chat:unread:`,

            UNREAD_TTL_SEC
          );

        for (
          let i = 0;
          i < unreadPairs.length;
          i += 2
        ) {
          const uid = unreadPairs[i];

          const newCount =
            unreadPairs[i + 1];

          const targetSocket =
            userSocketMap.get(uid);

          if (targetSocket) {
            io.to(targetSocket).emit(
              "unread-count",
              newCount
            );
          }
        }
      } catch (error) {
        console.error(
          "Unread counter update failed:",
          error
        );
      }
    } catch (error) {
      console.error(
        "Chat message failed:",
        error
      );

      reply({
        ok: false,

        error: "Message processing failed",

        retryable: true,
      });
    }
  }
);
  // ==========================================
// CLEAR ACTIVE SOS
// ==========================================

socket.on("clear-sos", async () => {
  if (!isCurrent()) {
    return;
  }

  const {
    roomCode,
    userId,
    username,
  } = socket.data;

  try {
    const pipe = redis.pipeline();

    applySosState(
      pipe,
      roomCode,
      userId,
      false
    );

    const results = await pipe.exec();

    if (!results?.length) {
      throw new Error(
        "Unable to clear SOS."
      );
    }

    const [error] = results[0];

    if (error) {
      throw error;
    }

    io.to(roomCode).emit("user-sos-cleared", {
      roomCode,

      socketId: socket.id,

      username,

      userId,
    });

    console.log(
      "✅ SOS cleared:",
      username
    );
  } catch (error) {
    console.error(
      "Clear SOS failed:",
      error
    );
  }
});

  const HAZARD_TTL = 5 * 60 * 1000;

// ==========================================
// ROAD HAZARD REPORTING
// ==========================================

installHazards(
  io,
  socket,
  lastLocationUpdate,
  userSocketMap
);

// ==========================================
// LOW BATTERY STATUS
// ==========================================

socket.on("battery-status", (data) => {
  const { roomCode, low } = data ?? {};

  if (
    !roomCode ||
    typeof low !== "boolean" ||
    socket.data.roomCode !== roomCode ||
    !socket.rooms.has(roomCode) ||
    !socket.data.userId
  ) {
    return;
  }

  socket.data.lowBattery = low;

  io.to(roomCode).emit("battery-update", {
    roomCode,
    socketId: socket.id,
    low,
  });
});

// Restore battery status for new members

socket.on("get-batteries", ({ roomCode } = {}) => {
  if (
    !roomCode ||
    socket.data.roomCode !== roomCode ||
    !socket.rooms.has(roomCode)
  ) {
    return;
  }

  const members =
    io.sockets.adapter.rooms.get(roomCode);

  if (!members) return;

  for (const id of members) {
    const member = io.sockets.sockets.get(id);

    if (member?.data.lowBattery === true) {
      socket.emit("battery-update", {
        roomCode,
        socketId: id,
        low: true,
      });
    }
  }
});

 socket.on("disconnect", async () => {
  const {
    roomCode,
    username,
    userId,
    presence,
  } = socket.data || {};

  if (!roomCode || !userId) {
    return;
  }

  // ==========================================
  // REMOVE SOCKET FROM PRESENCE MANAGER
  // ==========================================

  if (presence) {
    presence
      .leave(userId, socket.id)
      .catch((error) => {
        console.error(
          "❌ Presence disconnect failed:",
          error.message
        );
      });
  }

  // Remove GPS throttling cache
  lastLocationUpdate.delete(socket.id);

  // Ignore late disconnect from an old socket
  if (
    userSocketMap.get(userId) !== socket.id
  ) {
    return;
  }

  const disconnectPipe = redis.pipeline();

    disconnectPipe.set(
      `room:${roomCode}:user:${userId}:status`,
      "offline"
    );

    socket.to(roomCode).emit("user-status", {
      userId,
      status: "offline",
    });

    console.log(
      `❌ ${username} (${userId}) disconnected from room ${roomCode}`
    );

    // Remove the mapping only if it still points to this socket.
    if (userSocketMap.get(userId) === socket.id) {
      userSocketMap.delete(userId);
    }

   

    disconnectPipe.srem(
      `room:${roomCode}:chat:users`,
      userId
    );

  

    


    io.to(roomCode).emit("user-left", {
      socketId: socket.id,
      userId,
      username,
    });

    const users = [
      ...(io.sockets.adapter.rooms.get(roomCode) || []),
    ].map((socketId) => {
      const sock = io.sockets.sockets.get(socketId);

      return {
        socketId,
        userId: sock?.data.userId,
        username: sock?.data.username,
        isCreator: sock?.data.isCreator || false,
      };
    });

    io.to(roomCode).emit("room-users", users);

    await disconnectPipe.exec();
  });


  });


(async () => {
  try {
    await redis.ping();
    console.log("🧪 Redis ping successful");
  } catch (err) {
    console.error("❌ Redis ping failed:", err);
  }
})();

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
