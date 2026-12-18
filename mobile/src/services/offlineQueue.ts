import * as SQLite from "expo-sqlite";

import * as Crypto from "expo-crypto";

import * as FileSystem from
  "expo-file-system/legacy";

// ==========================================
// CONFIGURATION
// ==========================================

const MAX_QUEUE_SIZE = 10;

const TEXT_EXPIRY = 10 * 60 * 1000;

const VOICE_EXPIRY = 5 * 60 * 1000;

const QUICK_EXPIRY = 60 * 1000;

const MAX_AUDIO_SIZE = 500 * 1024;

// ==========================================
// TYPES
// ==========================================

export type OfflineMessage = {
  id: string;

  roomCode: string;

  userId: string;

  type: "text" | "voice" | "quick";

  content: string;

  audioUri: string | null;

  duration: number | null;

  createdAt: number;

  expiresAt: number;
};

// ==========================================
// DATABASE INITIALIZATION
// ==========================================

let databasePromise:
  | Promise<SQLite.SQLiteDatabase>
  | undefined;

async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync(
    "syncfleet.db"
  );

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS offline_messages (
      id TEXT PRIMARY KEY NOT NULL,
      roomCode TEXT NOT NULL,
      userId TEXT NOT NULL,
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      audioUri TEXT,
      duration INTEGER,
      createdAt INTEGER NOT NULL,
      expiresAt INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_offline_room
    ON offline_messages (
      userId,
      roomCode,
      createdAt
    );
  `);

  console.log("✅ Offline database ready");

  return db;
}

export function getOfflineDatabase() {
  if (!databasePromise) {
    databasePromise =
      initializeDatabase().catch((error) => {
        databasePromise = undefined;

        throw error;
      });
  }

  return databasePromise;
}

// ==========================================
// QUEUE MESSAGE
// ==========================================

async function insertMessage(
  message: OfflineMessage
) {
  const db = await getOfflineDatabase();

  const result = await db.runAsync(
    `
    INSERT INTO offline_messages (
      id,
      roomCode,
      userId,
      type,
      content,
      audioUri,
      duration,
      createdAt,
      expiresAt
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (
      SELECT COUNT(*)
      FROM offline_messages
      WHERE userId = ?
      AND roomCode = ?
    ) < ?
    `,

    message.id,
    message.roomCode,
    message.userId,
    message.type,
    message.content,
    message.audioUri,
    message.duration,
    message.createdAt,
    message.expiresAt,

    message.userId,
    message.roomCode,
    MAX_QUEUE_SIZE
  );

  if (result.changes === 0) {
    throw new Error(
      "Offline queue full. Please reconnect."
    );
  }

  console.log(
    "📥 Message saved locally:",
    message.id
  );

  return message;
}

// ==========================================
// SAVE TEXT MESSAGE
// ==========================================

export async function queueTextMessage(
  roomCode: string,
  userId: string,
  text: string,
  quick = false
) {
  const content = text.trim();

  if (
    !roomCode ||
    !userId ||
    !content ||
    content.length > 150
  ) {
    throw new Error("Invalid message");
  }

  await cleanupExpiredMessages();

  const now = Date.now();

  const message: OfflineMessage = {
    id: Crypto.randomUUID(),

    roomCode,

    userId,

    type: quick ? "quick" : "text",

    content,

    audioUri: null,

    duration: null,

    createdAt: now,

    expiresAt:
      now +
      (quick ? QUICK_EXPIRY : TEXT_EXPIRY),
  };

  return insertMessage(message);
}

// ==========================================
// SAVE VOICE MESSAGE
// ==========================================

export async function queueVoiceMessage(
  roomCode: string,
  userId: string,
  uri: string,
  duration: number
) {
  if (
    !roomCode ||
    !userId ||
    !uri ||
    !Number.isFinite(duration) ||
    duration < 700 ||
    duration > 15000
  ) {
    throw new Error("Invalid voice message");
  }

  if (!FileSystem.documentDirectory) {
    throw new Error("Storage unavailable");
  }

  await cleanupExpiredMessages();

  const info = await FileSystem.getInfoAsync(
    uri
  );

  if (
    !info.exists ||
    info.size <= 0 ||
    info.size > MAX_AUDIO_SIZE
  ) {
    throw new Error("Invalid audio file");
  }

  const id = Crypto.randomUUID();

  const folder =
    FileSystem.documentDirectory +
    "pending-voice/";

  const folderInfo =
    await FileSystem.getInfoAsync(folder);

  if (!folderInfo.exists) {
    await FileSystem.makeDirectoryAsync(
      folder,
      {
        intermediates: true,
      }
    );
  }

  const permanentUri =
    folder + `${id}.m4a`;

  // Preserve recording outside temporary cache

  await FileSystem.copyAsync({
    from: uri,
    to: permanentUri,
  });

  const now = Date.now();

  const message: OfflineMessage = {
    id,

    roomCode,

    userId,

    type: "voice",

    content: "🎙️ Voice message",

    audioUri: permanentUri,

    duration,

    createdAt: now,

    expiresAt: now + VOICE_EXPIRY,
  };

  try {
    const saved = await insertMessage(message);

    // Original recording is no longer needed

    await FileSystem.deleteAsync(uri, {
      idempotent: true,
    }).catch(() => {});

    return saved;
  } catch (error) {
    await FileSystem.deleteAsync(
      permanentUri,
      {
        idempotent: true,
      }
    ).catch(() => {});

    throw error;
  }
}

// ==========================================
// GET PENDING MESSAGES
// ==========================================

export async function getPendingMessages(
  roomCode: string,
  userId: string
) {
  const db = await getOfflineDatabase();

  return db.getAllAsync<OfflineMessage>(
    `
    SELECT *
    FROM offline_messages
    WHERE roomCode = ?
    AND userId = ?
    AND expiresAt > ?
    ORDER BY createdAt ASC, rowid ASC
    `,

    roomCode,
    userId,
    Date.now()
  );
}

// ==========================================
// GET PENDING COUNT
// ==========================================

export async function getPendingCount(
  roomCode: string,
  userId: string
) {
  const db = await getOfflineDatabase();

  const result = await db.getFirstAsync<{
    count: number;
  }>(
    `
    SELECT COUNT(*) AS count
    FROM offline_messages
    WHERE roomCode = ?
    AND userId = ?
    AND expiresAt > ?
    `,

    roomCode,
    userId,
    Date.now()
  );

  return result?.count ?? 0;
}

// ==========================================
// REMOVE DELIVERED MESSAGE
// ==========================================

export async function removeQueuedMessage(
  message: OfflineMessage
) {
  const db = await getOfflineDatabase();

  await db.runAsync(
    `
    DELETE FROM offline_messages
    WHERE id = ?
    AND roomCode = ?
    AND userId = ?
    `,

    message.id,
    message.roomCode,
    message.userId
  );

  if (message.audioUri) {
    await FileSystem.deleteAsync(
      message.audioUri,
      {
        idempotent: true,
      }
    ).catch((error) => {
      console.warn(
        "Audio cleanup failed:",
        error
      );
    });
  }

  console.log(
    "🗑️ Removed queued message:",
    message.id
  );
}

// ==========================================
// CLEANUP EXPIRED MESSAGES
// ==========================================

export async function cleanupExpiredMessages() {
  const db = await getOfflineDatabase();

  const expired =
    await db.getAllAsync<OfflineMessage>(
      `
      SELECT *
      FROM offline_messages
      WHERE expiresAt <= ?
      `,

      Date.now()
    );

  for (const message of expired) {
    await removeQueuedMessage(message);
  }

  if (expired.length > 0) {
    console.log(
      "🧹 Expired messages removed:",
      expired.length
    );
  }
}