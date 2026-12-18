import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import haversine from "haversine-distance";
import { randomUUID } from "node:crypto";

import connectDB from "./config/db.js";

import authRoutes from "./routes/authRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";
import orsRoutes from "./routes/orsRoutes.js";

import Room from "./models/Room.js";
import redis from "./utils/redis.js";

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

import {
  installVoice,
} from "./services/voice.service.js";

import {
  saveMessageOnce,
  validMessageId,
} from "./services/messageDedup.service.js";

import {
  installHazards,
} from "./services/hazard.servics.js";

dotenv.config();

connectDB();

// ==========================================
// REDIS LUA - SOS STATE
// ==========================================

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

// ==========================================
// REDIS LUA - UNREAD COUNTER
// ==========================================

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

// ==========================================
// EXPRESS SERVER
// ==========================================

const app = express();

const server = http.createServer(app);

const allowedOrigins = [
  "http://localhost:8081",
  "http://localhost:5173",
  process.env.FRONTEND_URL,
  "https://syncfleet-teal.vercel.app",
].filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(express.json());

app.get("/", (req, res) => {
  res.send("🚀 SyncFleet Backend is running");
});

app.use("/api/auth", authRoutes);
app.use("/api/room", roomRoutes);
app.use("/api/ors", orsRoutes);

app.set("io", io);

const PORT = process.env.PORT || 5000;

// ==========================================
// IN-MEMORY STATE
// ==========================================

const userSocketMap = new Map();

const presenceManagers = new Map();

const lastLocationUpdate = new Map();

const broadcastFenceVersions = new WeakMap();

const fenceQueues = new WeakMap();

// ==========================================
// CONFIGURATION
// ==========================================

function positiveMs(value, fallback) {
  const ms = Number(value);

  return Number.isSafeInteger(ms) &&
    ms > 0 &&
    ms <= 2147483647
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

const LOCATION_EMIT_MS = positiveMs(
  process.env.LOCATION_EMIT_MS,
  5000
);

const LOCATION_MIN_MOVE_M = positiveMs(
  process.env.LOCATION_MIN_MOVE_M,
  5
);

const CHAT_TTL_SEC = positiveMs(
  process.env.CHAT_TTL_SEC,
  120
);

const CHAT_HISTORY_LIMIT = positiveMs(
  process.env.CHAT_HISTORY_LIMIT,
  50
);

const LOCATIONS_TTL_SEC = positiveMs(
  process.env.LOCATIONS_TTL_SEC,
  120
);

const SOS_TTL_SEC = positiveMs(
  process.env.SOS_TTL_SEC,
  180
);

const UNREAD_TTL_SEC = positiveMs(
  process.env.UNREAD_TTL_SEC,
  180
);

const DEBUG_GPS =
  process.env.DEBUG_GPS === "true";

console.log(
  `⏱️ Stationary threshold set to ${
    STATIONARY_THRESHOLD / 1000
  }s`
);

// ==========================================
// REDIS KEYS
// ==========================================

const SOS_SET_KEY = (roomCode) =>
  `room:${roomCode}:sos:users`;

const SOS_INIT_KEY = (roomCode) =>
  `room:${roomCode}:sos:init`;

const SOS_KEY = (roomCode, userId) =>
  `room:${roomCode}:user:${userId}:sos`;

function applySosState(
  pipe,
  roomCode,
  userId,
  isSos
) {
  pipe.setSosState(
    SOS_KEY(roomCode, userId),
    SOS_SET_KEY(roomCode),
    isSos ? "true" : "false",
    userId,
    SOS_TTL_SEC
  );
}

// ==========================================
// REDIS PIPELINE VALIDATION
// ==========================================

async function runPipeline(pipe) {
  const results = await pipe.exec();

  if (!results) {
    throw new Error("Redis pipeline failed");
  }

  for (const [error] of results) {
    if (error) throw error;
  }

  return results;
}

// ==========================================
// GET ROOM USERS
// ==========================================

function getRoomUsers(roomCode) {
  const members =
    io.sockets.adapter.rooms.get(roomCode);

  return [...(members || [])].map((socketId) => {
    const member =
      io.sockets.sockets.get(socketId);

    return {
      socketId,
      userId: member?.data.userId,
      username: member?.data.username,
      isCreator: member?.data.isCreator || false,
    };
  });
}

// ==========================================
// ROOM PRESENCE MANAGER
// ==========================================

function getPresenceManager(roomCode) {
  return (
    presenceManagers.get(roomCode)?.presence ??
    null
  );
}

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

          if (
            currentStatus.leaderId !==
            status.leaderId
          ) {
            return;
          }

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

  clearTimeout(entry.cleanupTimer);

  entry.refs++;

  return entry;
}

// ==========================================
// MEMORY CLEANUP
// ==========================================

function releasePresenceManager(
  roomCode,
  entry
) {
  entry.refs--;

  if (entry.refs !== 0) return;

  entry.cleanupTimer = setTimeout(() => {
    if (
      entry.refs !== 0 ||
      presenceManagers.get(roomCode) !== entry
    ) {
      return;
    }

    presenceManagers.delete(roomCode);

    Promise.resolve()
      .then(() => entry.presence.destroy())
      .catch((error) => {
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
// GEOFENCE RESET
// ==========================================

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

  if (
    previousVersion !== undefined &&
    config.version <= previousVersion
  ) {
    return false;
  }

  const leadership = presence.getStatus();

  if (
    leadership.leaderId !== config.leaderId
  ) {
    return false;
  }

  broadcastFenceVersions.set(
    presence,
    config.version
  );

  const center = presence.getLeaderLocation();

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

  return true;
}

// ==========================================
// GEOFENCE EVALUATION QUEUE
// ==========================================

function scheduleGeofence(
  roomCode,
  presence,
  userId = null
) {
  if (
    !presence ||
    getPresenceManager(roomCode) !== presence
  ) {
    return;
  }

  let queue = fenceQueues.get(presence);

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

  // Leader movement requires checking everyone

  if (
    userId == null ||
    String(userId) === String(leaderId)
  ) {
    queue.all = true;

    queue.ids.clear();
  } else if (!queue.all) {
    // Prevent duplicate pending checks

    queue.ids.add(String(userId));
  }

  if (queue.running) return;

  queue.running = true;

  async function drain() {
    try {
      while (
        queue.all ||
        queue.ids.size > 0
      ) {
        if (
          getPresenceManager(roomCode) !==
          presence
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
            error
          );
        }
      }
    } finally {
      fenceQueues.delete(presence);
    }
  }

  void drain().catch((error) => {
    console.error(
      "Geofence queue failed:",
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
  const presence =
    getPresenceManager(roomCode);

  if (!presence?.canEvaluateGeofence()) {
    return;
  }

  const config =
    await getGeofenceConfig(roomCode);

  if (!config?.leaderId) return;

  const {
    leaderId,
    radius,
    version,
  } = config;

  const status = presence.getStatus();

  if (
    !presence.canEvaluateGeofence() ||
    String(status.leaderId) !==
      String(leaderId)
  ) {
    return;
  }

  const center =
    presence.getLeaderLocation();

  if (!center) return;

  broadcastGeofenceReset(
    roomCode,
    presence,
    config
  );

  const onlineMembers =
    presence.getOnlineMembers();

  const leaderMoved =
    updatedUserId === null ||
    String(updatedUserId) === String(leaderId);

  if (leaderMoved) {
    io.to(roomCode).emit(
      "geofence-state-update",
      {
        roomCode,
        leaderId,
        radius,
        version,

        center: {
          lat: center.lat,
          lng: center.lng,
        },
      }
    );
  }

  const membersToCheck = [
    ...onlineMembers.entries(),
  ].filter(([memberId]) => {
    if (
      String(memberId) === String(leaderId)
    ) {
      return false;
    }

    return (
      leaderMoved ||
      String(memberId) === String(updatedUserId)
    );
  });

  if (!membersToCheck.length) return;

  // Batch Redis lookup

  const memberIds = membersToCheck.map(
    ([memberId]) => memberId
  );

  const batchStates = await getFenceBatch(
    roomCode,
    memberIds
  );

  if (
    getPresenceManager(roomCode) !== presence ||
    !presence.canEvaluateGeofence() ||
    String(presence.getStatus().leaderId) !==
      String(leaderId)
  ) {
    return;
  }

  const results = await Promise.allSettled(
    membersToCheck.map(
      async ([memberId, location]) => {
        const initialRead =
          batchStates.get(memberId) ?? null;

        const result =
          await processMemberGeofence(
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

  const latestConfig =
    await getGeofenceConfig(roomCode);

  if (
    getPresenceManager(roomCode) !== presence ||
    !presence.canEvaluateGeofence() ||
    !latestConfig ||
    latestConfig.version !== version ||
    String(latestConfig.leaderId) !==
      String(leaderId) ||
    String(presence.getStatus().leaderId) !==
      String(leaderId)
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

    const {
      memberId,
      result,
    } = entry.value;

    if (!result) continue;

    const socketId =
      userSocketMap.get(memberId);

    const memberSocket =
      io.sockets.sockets.get(socketId);

    if (
      !memberSocket ||
      memberSocket.data.roomCode !== roomCode ||
      String(memberSocket.data.userId) !==
        String(memberId)
    ) {
      continue;
    }

    const username =
      memberSocket.data.username ||
      "Trip member";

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

    io.to(roomCode).emit(
      "geofence-update",
      payload
    );

    // Member exited

    if (result.event === "EXIT") {
      const message =
        `⚠️ ${username} is ${payload.exceededBy} m ` +
        "outside the geofence.";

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

    // Member returned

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
// INITIAL GEOFENCE SNAPSHOT
// ==========================================

async function sendGeofenceSnapshot(
  socket,
  roomCode
) {
  const presence =
    getPresenceManager(roomCode);

  if (!presence) return;

  const snapshot =
    await getRoomGeofenceState(roomCode);

  if (
    !socket.connected ||
    socket.data.roomCode !== roomCode ||
    userSocketMap.get(socket.data.userId) !==
      socket.id ||
    getPresenceManager(roomCode) !== presence
  ) {
    return;
  }

  const config = snapshot?.config;

  if (!config) return;

  const leadership = presence.getStatus();

  if (
    String(leadership.leaderId) !==
    String(config.leaderId)
  ) {
    return;
  }

  const center =
    presence.getLeaderLocation();

  const memberStates = {};

  const memberSequences = {};

  for (const [memberId, state] of Object.entries(
    snapshot.members || {}
  )) {
    if (
      String(memberId) === String(config.leaderId)
    ) {
      continue;
    }

    memberStates[memberId] = state.isOutside
      ? "outside"
      : "inside";

    memberSequences[memberId] =
      state.seq ?? 0;
  }

  socket.emit("geofence-init", {
    roomCode,
    version: config.version,
    leaderId: config.leaderId,
    radius: config.radius,
    members: memberStates,
    sequences: memberSequences,
  });

  socket.emit("geofence-radius-update", {
    roomCode,
    radius: config.radius,
    leaderId: config.leaderId,
    version: config.version,
  });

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

// ==========================================
// GPS VALIDATION
// ==========================================

function validPoint(point) {
  return (
    Number.isFinite(point?.lat) &&
    Number.isFinite(point?.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180
  );
}

// ==========================================
// RESTORE SAVED LOCATIONS
// ==========================================

async function sendSavedLocations(
  socket,
  roomCode,
  users,
  isCurrentSocket
) {
  const peers = users.filter(
    (member) =>
      member.socketId &&
      member.socketId !== socket.id
  );

  if (!peers.length) return;

  // Fetch only connected members

  const saved = await redis.hmget(
    `room:${roomCode}:locations`,
    ...peers.map((member) => member.socketId)
  );

  if (!isCurrentSocket()) return;

  peers.forEach((member, index) => {
    if (
      !io.sockets.adapter.rooms
        .get(roomCode)
        ?.has(member.socketId)
    ) {
      return;
    }

    try {
      const cached = lastLocationUpdate.get(
        member.socketId
      );

      if (!cached && !saved[index]) return;

      const coords =
        cached?.coords ??
        JSON.parse(saved[index]);

      if (!validPoint(coords)) return;

      socket.emit("location-update", {
        ...member,
        coords,
        timestamp: cached?.ts,
        serverNow: Date.now(),
      });
    } catch {
      console.warn(
        "Invalid cached GPS position"
      );
    }
  });
}

// ==========================================
// OPTIMIZED GPS RECEIVER
// ==========================================

function installLocationUpdates(
  socket,
  safety,
  isCurrent
) {
  socket.on("location-update", async (packet) => {
    const {
      roomCode,
      userId,
      presence,
      username,
      isCreator,
    } = socket.data;

    // Validate socket and coordinates

    if (
      !isCurrent() ||
      !presence ||
      !socket.rooms.has(roomCode) ||
      (
        packet?.roomCode != null &&
        packet.roomCode !== roomCode
      ) ||
      !validPoint(packet?.coords)
    ) {
      return;
    }

    const point = {
      lat: packet.coords.lat,
      lng: packet.coords.lng,
    };

    const last = lastLocationUpdate.get(
      socket.id
    );

    // Ignore unnecessary updates

    if (
      last &&
      Date.now() - last.ts <
        LOCATION_EMIT_MS &&
      haversine(last.coords, point) <
        LOCATION_MIN_MOVE_M
    ) {
      return;
    }

    try {
      const fix = await presence.updateLocation(
        userId,
        socket.id,
        point
      );

      if (
        !validPoint(fix) ||
        !Number.isFinite(fix.ts) ||
        !isCurrent() ||
        socket.data.roomCode !== roomCode ||
        !socket.rooms.has(roomCode)
      ) {
        return;
      }

      const previous =
        lastLocationUpdate.get(socket.id);

      // Ignore outdated GPS updates

      if (
        previous &&
        fix.ts <= previous.ts
      ) {
        return;
      }

      const coords = {
        lat: fix.lat,
        lng: fix.lng,
      };

      lastLocationUpdate.set(socket.id, {
        coords,
        ts: fix.ts,
      });

      // Development logging only

      if (DEBUG_GPS) {
        console.log(
          "📍 GPS accepted:",
          username,
          new Date().toLocaleTimeString()
        );
      }

      // Stationary detection

      Promise.resolve()
        .then(() => safety.sample(coords, fix.ts))
        .catch((error) => {
          console.error(
            "Stationary check failed:",
            error.message
          );
        });

      const leader = presence.getStatus();

      const isLeader =
        leader.leaderId != null &&
        String(leader.leaderId) ===
          String(userId);

      // Avoid sending GPS back to sender

      socket.to(roomCode).emit("location-update", {
        socketId: socket.id,
        username,
        userId,
        coords,

        isCreator: !!isCreator,

        isLeader,

        isTemporaryLeader:
          isLeader && leader.isTemporary,

        leadershipPhase: leader.phase,

        timestamp: fix.ts,

        serverNow: Date.now(),
      });

      // Independent geofence evaluation

      scheduleGeofence(
        roomCode,
        presence,
        userId
      );

      // Redis pipeline

      const key =
        `room:${roomCode}:locations`;

      const pipe = redis.pipeline();

      const serialized =
        JSON.stringify(coords);

      pipe.hset(key, {
        [socket.id]: serialized,
        [socket.id + ":prev"]: serialized,
      });

      pipe.expire(key, LOCATIONS_TTL_SEC);

      pipe.set(
        `room:${roomCode}:user:${userId}:status`,
        "online",
        "EX",
        20
      );

      await runPipeline(pipe);
    } catch (error) {
      console.error(
        "Location processing failed:",
        error.message
      );
    }
  });
}

// ==========================================
// LOAD ACTIVE SOS USERS
// ==========================================

async function loadActiveSOS(roomCode) {
  const pipe = redis.pipeline();

  pipe.smembers(SOS_SET_KEY(roomCode));

  pipe.get(SOS_INIT_KEY(roomCode));

  const results = await runPipeline(pipe);

  const ids = results[0]?.[1] || [];

  const initialized = results[1]?.[1];

  if (ids.length || initialized) {
    return ids;
  }

  // Legacy Redis migration

  const foundKeys = new Set();

  let cursor = "0";

  do {
    const [next, keys] = await redis.scan(
      cursor,
      "MATCH",
      `room:${roomCode}:user:*:sos`,
      "COUNT",
      200
    );

    for (const key of keys) {
      foundKeys.add(key);
    }

    cursor = String(next);
  } while (cursor !== "0");

  const sosKeys = [...foundKeys];

  if (!sosKeys.length) {
    await redis.set(
      SOS_INIT_KEY(roomCode),
      "1"
    );

    return ids;
  }

  const lookup = redis.pipeline();

  for (const key of sosKeys) {
    lookup.get(key);
  }

  const values = await runPipeline(lookup);

  const migrate = redis.pipeline();

  for (let i = 0; i < sosKeys.length; i++) {
    if (values[i][1] !== "true") {
      continue;
    }

    const legacyUserId =
      sosKeys[i].split(":")[3];

    ids.push(legacyUserId);

    migrate.sadd(
      SOS_SET_KEY(roomCode),
      legacyUserId
    );
  }

  migrate.set(
    SOS_INIT_KEY(roomCode),
    "1"
  );

  await runPipeline(migrate);

  return ids;
}

// ==========================================
// SOCKET CONNECTION
// ==========================================

io.on("connection", (socket) => {
  console.log(
    `🔌 New client connected: ${socket.id}`
  );

  // Socket authentication

  installSocketAuth(socket);

  // Voice messages

  installVoice(io, socket, redis, {
    historyLimit: CHAT_HISTORY_LIMIT,
    chatTTL: CHAT_TTL_SEC,
  });

  // Validate current connection

  const isCurrent = () =>
    Boolean(
      socket.connected &&
      socket.data.roomCode &&
      socket.data.userId &&
      userSocketMap.get(socket.data.userId) ===
        socket.id
    );

  let joining = false;

  // ==========================================
  // JOIN ROOM
  // ==========================================

  socket.on("join-room", async (payload) => {
    const {
      roomCode,
      username,
      userId,
    } = payload ?? {};

    if (
      !roomCode ||
      !username ||
      !userId ||
      joining ||
      socket.data.presence
    ) {
      return;
    }

    joining = true;

    try {
      // Fetch only required MongoDB fields

      const room = await Room.findOne({
        code: roomCode,
        members: userId,
      })
        .select("createdBy")
        .lean();

      if (!room) {
        throw new Error(
          "Room not found or membership unavailable."
        );
      }

      if (!socket.connected) return;

      const originalLeaderId =
        room.createdBy.toString();

      // Restore SOS status

      const sosUserIds =
        await loadActiveSOS(roomCode);

      if (!socket.connected) return;

      const sosState = {};

      for (const sosUserId of sosUserIds) {
        const socketId =
          userSocketMap.get(sosUserId);

        if (socketId) {
          sosState[socketId] = true;
        }
      }

      socket.emit("sos-init", sosState);

      socket.emit("sos-users", {
        roomCode,
        ids: sosUserIds.map(String),
      });

      // Register presence

      const entry = acquirePresenceManager(
        roomCode,
        originalLeaderId
      );

      const presence = entry.presence;

      socket.data.roomCode = roomCode;

      socket.data.userId = userId;

      socket.data.username = username;

      socket.data.presence = presence;

      // Release once on disconnect

      socket.once("disconnect", () => {
        releasePresenceManager(
          roomCode,
          entry
        );
      });

      // Replace previous connection

      const oldSocketId =
        userSocketMap.get(userId);

      if (
        oldSocketId &&
        oldSocketId !== socket.id
      ) {
        const oldSocket =
          io.sockets.sockets.get(oldSocketId);

        oldSocket?.disconnect(true);
      }

      userSocketMap.set(userId, socket.id);

      await presence.join(
        userId,
        socket.id
      );

      if (!isCurrent()) return;

      // Update Redis online status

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

      await runPipeline(onlinePipe);

      if (!isCurrent()) return;

      // Join Socket.IO room

      await socket.join(roomCode);

      if (!isCurrent()) return;

      // Leadership synchronization

      socket.emit(
        "leadership-state",
        presence.getStatus()
      );

      // Geofence synchronization

      try {
        await sendGeofenceSnapshot(
          socket,
          roomCode
        );
      } catch (error) {
        console.error(
          "Geofence snapshot failed:",
          error
        );
      }

      if (!isCurrent()) return;

      socket.to(roomCode).emit("user-status", {
        userId,
        status: "online",
      });

      const isCreator =
        originalLeaderId === String(userId);

      socket.data.isCreator = isCreator;

      console.log("✅ Member registered:", {
        roomCode,
        username,
        isCreator,

        connectedMembers:
          presence.getMemberCount(),
      });

      const users = getRoomUsers(roomCode);

      // Restore existing members' positions

      await sendSavedLocations(
        socket,
        roomCode,
        users,
        isCurrent
      );

      if (!isCurrent()) return;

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
    } finally {
      joining = false;
    }
  });

  // ==========================================
  // STATIONARY DETECTION
  // ==========================================

  const safety = installStationary(socket, {
    current: isCurrent,

    waitMs: STATIONARY_THRESHOLD,

    timeoutMs: STATIONARY_CONFIRM_TIMEOUT,

    auto:
      process.env.ENABLE_AUTO_SOS === "true",

    hasSOS: async () => {
      const value = await redis.get(
        SOS_KEY(
          socket.data.roomCode,
          socket.data.userId
        )
      );

      return value === "true";
    },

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

      const results =
        await runPipeline(pipe);

      const changed = results[0][1];

      // Prevent duplicate SOS broadcasts

      if (!changed) return;

      console.log(
        "🚨 SOS activated:",
        username,
        reason
      );

      io.to(roomCode).emit("user-sos", {
        roomCode,
        socketId: socket.id,
        username,
        userId,
        reason,
      });

      const content =
        reason === "automatic"
          ? `${username} did not answer the safety check. Please check on them.`
          : `${username} is requesting help!`;

      io.to(roomCode).emit("room-message", {
        from: "System",
        type: "sos",
        content,
        timestamp: Date.now(),
      });
    },
  });

  // ==========================================
  // INSTALL GPS RECEIVER
  // ==========================================

  installLocationUpdates(
    socket,
    safety,
    isCurrent
  );

  // ==========================================
  // MANUAL SOS
  // ==========================================

  socket.on("manual-sos", () => {
    if (!isCurrent()) return;

    void safety.raise("manual");
  });

  // ==========================================
  // CLEAR SOS
  // ==========================================

  socket.on("clear-sos", async () => {
    if (!isCurrent()) return;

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

      await runPipeline(pipe);

      io.to(roomCode).emit(
        "user-sos-cleared",
        {
          roomCode,
          socketId: socket.id,
          username,
          userId,
        }
      );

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

  // ==========================================
  // UPDATE GEOFENCE RADIUS
  // ==========================================

  socket.on(
    "geofence-radius-update",
    async (data = {}) => {
      try {
        const {
          roomCode,
          radius,
        } = data ?? {};

        const {
          userId,
          presence,
        } = socket.data;

        if (
          !isCurrent() ||
          !roomCode ||
          !presence ||
          roomCode !== socket.data.roomCode ||
          getPresenceManager(roomCode) !==
            presence
        ) {
          return;
        }

        if (
          typeof radius !== "number" ||
          !isValidRadius(radius)
        ) {
          return socket.emit("geofence-error", {
            message:
              "Radius must be between 50 and 5000 metres.",
          });
        }

        if (!presence.isActiveLeader(userId)) {
          return socket.emit("geofence-error", {
            message:
              "Only the active leader can change the geofence radius.",
          });
        }

        const config =
          await updateGeofenceRadius(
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

        const latestConfig =
          await getGeofenceConfig(roomCode);

        if (
          !latestConfig ||
          latestConfig.version !==
            config.version ||
          getPresenceManager(roomCode) !==
            presence
        ) {
          return;
        }

        const center =
          presence.getLeaderLocation();

        broadcastGeofenceReset(
          roomCode,
          presence,
          latestConfig
        );

        io.to(roomCode).emit(
          "geofence-radius-update",
          {
            roomCode,
            radius: config.radius,
            leaderId: config.leaderId,
            version: config.version,
          }
        );

        io.to(roomCode).emit(
          "geofence-state-update",
          {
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
          }
        );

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
  // GET GEOFENCE STATE
  // ==========================================

  socket.on("get-geofence-state", async () => {
    try {
      const {
        roomCode,
        presence,
      } = socket.data;

      if (
        !isCurrent() ||
        !presence ||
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
        "Geofence state failed:",
        error
      );

      socket.emit("geofence-error", {
        message:
          "Unable to fetch geofence information.",
      });
    }
  });

  // ==========================================
  // CHAT HISTORY
  // ==========================================

  socket.on(
    "get-chat-history",
    async (data) => {
      const { roomCode } = socket.data;

      if (
        !isCurrent() ||
        data?.roomCode !== roomCode ||
        !socket.rooms.has(roomCode)
      ) {
        return;
      }

      try {
        const raw = await redis.lrange(
          `room:${roomCode}:chat:messages`,
          -CHAT_HISTORY_LIMIT,
          -1
        );

        const messages = raw.map(JSON.parse);

        if (isCurrent()) {
          socket.emit(
            "chat-history",
            messages
          );
        }
      } catch (error) {
        console.error(
          "Chat history failed:",
          error.message
        );
      }
    }
  );

  // ==========================================
  // GET UNREAD COUNT
  // ==========================================

  socket.on(
    "get-unread-count",
    async (data) => {
      const {
        roomCode,
        userId,
      } = socket.data;

      if (
        !isCurrent() ||
        data?.roomCode !== roomCode ||
        !socket.rooms.has(roomCode)
      ) {
        return;
      }

      try {
        const count = await redis.get(
          `room:${roomCode}:chat:unread:${userId}`
        );

        socket.emit(
          "unread-count",
          Number(count || 0)
        );
      } catch (error) {
        console.error(
          "Unread count failed:",
          error.message
        );
      }
    }
  );

  // ==========================================
  // MARK CHAT SEEN
  // ==========================================

  socket.on("mark-chat-seen", async (data) => {
    const {
      roomCode,
      userId,
    } = socket.data;

    if (
      !isCurrent() ||
      data?.roomCode !== roomCode ||
      !socket.rooms.has(roomCode)
    ) {
      return;
    }

    try {
      await redis.del(
        `room:${roomCode}:chat:unread:${userId}`
      );

      socket.emit("unread-count", 0);
    } catch (error) {
      console.error(
        "Mark seen failed:",
        error.message
      );
    }
  });

  // ==========================================
  // CHAT AND OFFLINE QUEUE
  // ==========================================

  socket.on("chat-message", async (data, ack) => {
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

      const {
        userId,
        username,
      } = socket.data;

      // Validate room membership

      if (
        !isCurrent() ||
        !username ||
        !roomCode ||
        socket.data.roomCode !== roomCode ||
        !socket.rooms.has(roomCode)
      ) {
        return reply({
          ok: false,
          error: "Invalid room session",
          retryable: false,
        });
      }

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

      const requestId =
        clientMessageId ?? randomUUID();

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

      // Save only once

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

      // Duplicate message

      if (!result.created) {
        return reply({
          ok: true,
          duplicate: true,
          messageId: result.message.id,
          clientMessageId: requestId,
          timestamp: result.message.timestamp,
        });
      }

      // Broadcast message

      io.to(roomCode).emit(
        "chat-message",
        result.message
      );

      // Acknowledge sender

      reply({
        ok: true,
        duplicate: false,
        messageId: result.message.id,
        clientMessageId: requestId,
        timestamp: result.message.timestamp,
      });

      // Update unread counts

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

          const newCount = unreadPairs[i + 1];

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
  });

  // ==========================================
  // ROAD HAZARDS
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
    const {
      roomCode,
      low,
    } = data ?? {};

    if (
      !isCurrent() ||
      !roomCode ||
      typeof low !== "boolean" ||
      socket.data.roomCode !== roomCode ||
      !socket.rooms.has(roomCode)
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

  // ==========================================
  // RESTORE BATTERY STATUS
  // ==========================================

  socket.on("get-batteries", (data) => {
    const { roomCode } = data ?? {};

    if (
      !isCurrent() ||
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
      const member =
        io.sockets.sockets.get(id);

      if (member?.data.lowBattery === true) {
        socket.emit("battery-update", {
          roomCode,
          socketId: id,
          low: true,
        });
      }
    }
  });

  // ==========================================
  // DISCONNECT CLEANUP
  // ==========================================

  socket.on("disconnect", async (reason) => {
    if (DEBUG_GPS) {
      console.log(
        "🔴 Disconnect reason:",
        reason,
        new Date().toLocaleTimeString()
      );
    }

    const {
      roomCode,
      username,
      userId,
      presence,
    } = socket.data || {};

    if (!roomCode || !userId) return;

    // Remove presence

    if (presence) {
      presence
        .leave(userId, socket.id)
        .catch((error) => {
          console.error(
            "Presence disconnect failed:",
            error.message
          );
        });
    }

    // Remove GPS throttling cache

    lastLocationUpdate.delete(socket.id);

    // Ignore old socket disconnect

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
      `❌ ${username} disconnected from ${roomCode}`
    );

    userSocketMap.delete(userId);

    disconnectPipe.srem(
      `room:${roomCode}:chat:users`,
      userId
    );

    io.to(roomCode).emit("user-left", {
      socketId: socket.id,
      userId,
      username,
    });

    const users = getRoomUsers(roomCode);

    io.to(roomCode).emit(
      "room-users",
      users
    );

    // Remove unused Redis location fields

    disconnectPipe.hdel(
      `room:${roomCode}:locations`,
      socket.id,
      socket.id + ":prev"
    );

    try {
      await runPipeline(disconnectPipe);
    } catch (error) {
      console.error(
        "Disconnect persistence failed:",
        error.message
      );
    }
  });
});

// ==========================================
// REDIS CONNECTION TEST
// ==========================================

(async () => {
  try {
    await redis.ping();

    console.log("✅ Redis connected");
  } catch (error) {
    console.error(
      "❌ Redis connection failed:",
      error
    );
  }
})();

// ==========================================
// START SERVER
// ==========================================

server.listen(PORT, () => {
  console.log(
    `🚀 Server running on port ${PORT}`
  );
});