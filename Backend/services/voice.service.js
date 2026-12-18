import { randomUUID } from "node:crypto";

import {
  mkdir,
  writeFile,
  readFile,
  unlink,
  readdir,
  stat,
} from "node:fs/promises";

import path from "node:path";

import { tmpdir } from "node:os";
import {
  saveMessageOnce,
  validMessageId,
} from "./messageDedup.service.js";

// ==========================================
// CONFIGURATION
// ==========================================

const VOICE_DIR = path.join(
  tmpdir(),
  "syncfleet-voice"
);

const MAX_AUDIO_SIZE = 500 * 1024;

const VOICE_TTL = 30 * 60 * 1000;

await mkdir(VOICE_DIR, {
  recursive: true,
  mode: 0o700,
});

// ==========================================
// AUTOMATIC FILE CLEANUP
// ==========================================

async function cleanupVoiceFiles() {
  try {
    const files = await readdir(VOICE_DIR);

    for (const file of files) {
      if (!file.endsWith(".m4a")) continue;

      const filePath = path.join(
        VOICE_DIR,
        file
      );

      try {
        const details = await stat(filePath);

        if (
          Date.now() - details.mtimeMs >
          VOICE_TTL
        ) {
          await unlink(filePath);
        }
      } catch {
        // File may already be removed
      }
    }
  } catch (error) {
    console.error("Voice cleanup failed:", error);
  }
}

void cleanupVoiceFiles();

setInterval(
  cleanupVoiceFiles,
  5 * 60 * 1000
).unref();

// ==========================================
// INSTALL VOICE HANDLERS
// ==========================================

export function installVoice(
  io,
  socket,
  redis,
  {
    historyLimit = 100,
    chatTTL = 86400,
  } = {}
) {
  let uploading = false;
  let lastUpload = 0;

  function validRoom(roomCode) {
    return (
      socket.connected &&
      typeof roomCode === "string" &&
      socket.data.roomCode === roomCode &&
      socket.rooms.has(roomCode) &&
      !!socket.data.userId &&
      !!socket.data.username
    );
  }

  // ==========================================
  // RECEIVE VOICE MESSAGE
  // ==========================================

  socket.on(
    "voice-upload",
    async (data, ack) => {
      const reply = (result) => {
        if (typeof ack === "function") {
          ack(result);
        }
      };

    const {
  roomCode,
  audio,
  duration,
  clientMessageId,
} = data ?? {};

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

      if (!validRoom(roomCode)) {
        return reply({
          ok: false,
          error: "Invalid room",
        });
      }

      if (
        uploading ||
        Date.now() - lastUpload < 1500
      ) {
        return reply({
          ok: false,
          error: "Please wait before sending again.",
        });
      }

      if (
        typeof audio !== "string" ||
        !audio ||
        audio.length >
          Math.ceil(MAX_AUDIO_SIZE / 3) * 4 ||
        !Number.isFinite(duration) ||
        duration < 700 ||
        duration > 15000
      ) {
        return reply({
          ok: false,
          error: "Invalid voice message",
        });
      }

      uploading = true;
      lastUpload = Date.now();

      let filePath;

      try {
        const buffer = Buffer.from(
          audio,
          "base64"
        );

        if (
          buffer.length > MAX_AUDIO_SIZE ||
          buffer.length < 100 ||
          buffer.toString("ascii", 4, 8) !== "ftyp"
        ) {
          return reply({
            ok: false,
            error: "Invalid audio file",
          });
        }

        const voiceId = randomUUID();

        filePath = path.join(
          VOICE_DIR,
          `${voiceId}.m4a`
        );

        await writeFile(filePath, buffer, {
          flag: "wx",
          mode: 0o600,
        });

        if (!validRoom(roomCode)) {
          await unlink(filePath).catch(() => {});

          return reply({
            ok: false,
            error: "Room changed",
          });
        }

      const message = {
  id: voiceId,

  clientMessageId: requestId,

  roomCode,

  sender: socket.data.username,

  senderId: socket.data.userId,

  type: "voice",

  content: "🎙️ Voice message",

  voiceId,

  duration,

  timestamp: Date.now(),

  expiresAt: Date.now() + VOICE_TTL,
};

        // ==========================================
// SAVE VOICE MESSAGE ONCE
// ==========================================

const result = await saveMessageOnce(
  redis,
  {
    roomCode,

    userId: socket.data.userId,

    clientMessageId: requestId,

    message,

    historyLimit,

    chatTTL,

    voiceTTL: VOICE_TTL / 1000,
  }
);

// ==========================================
// DUPLICATE VOICE MESSAGE
// ==========================================

if (!result.created) {
  // Remove newly uploaded duplicate file.
  // The original recording remains untouched.

  await unlink(filePath).catch(() => {});

  console.log(
    "♻️ Duplicate voice prevented:",
    requestId
  );

  return reply({
    ok: true,

    duplicate: true,

    voiceId: result.message.voiceId,

    messageId: result.message.id,

    clientMessageId: requestId,

    timestamp: result.message.timestamp,
  });
}

// Message is now committed.
// Prevent cleanup from deleting accepted audio.

filePath = undefined;

// ==========================================
// BROADCAST VOICE MESSAGE
// ==========================================

io.to(roomCode).emit(
  "chat-message",
  result.message
);

console.log(
  "🎙️ Voice message accepted:",
  requestId
);

// ==========================================
// ACKNOWLEDGEMENT
// ==========================================

reply({
  ok: true,

  duplicate: false,

  voiceId: result.message.voiceId,

  messageId: result.message.id,

  clientMessageId: requestId,

  timestamp: result.message.timestamp,
});
      } catch (error) {
        console.error(
          "Voice upload failed:",
          error
        );

        if (filePath) {
          await unlink(filePath).catch(() => {});
        }

       reply({
  ok: false,

  error: "Voice upload failed",

  retryable: true,
});
      } finally {
        uploading = false;
      }
    }
  );

  // ==========================================
  // DOWNLOAD VOICE MESSAGE
  // ==========================================

  socket.on(
    "voice-download",
    async (data, ack) => {
      if (typeof ack !== "function") return;

      const { roomCode, voiceId } = data ?? {};

      if (
        !validRoom(roomCode) ||
        typeof voiceId !== "string" ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
          voiceId
        )
      ) {
        return ack({
          ok: false,
          error: "Invalid request",
        });
      }

      try {
        const exists = await redis.get(
          `room:${roomCode}:voice:${voiceId}`
        );

        if (!exists) {
          return ack({
            ok: false,
            error: "Voice message expired",
          });
        }

        const filePath = path.join(
          VOICE_DIR,
          `${voiceId}.m4a`
        );

        const buffer = await readFile(filePath);

        if (!validRoom(roomCode)) {
          return ack({
            ok: false,
            error: "Room changed",
          });
        }

        ack({
          ok: true,
          audio: buffer.toString("base64"),
        });
      } catch (error) {
        console.error(
          "Voice download failed:",
          error
        );

        ack({
          ok: false,
          error: "Audio unavailable",
        });
      }
    }
  );
}