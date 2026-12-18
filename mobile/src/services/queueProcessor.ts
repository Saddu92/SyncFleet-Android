import * as FileSystem from "expo-file-system/legacy";

import { socket } from "./socket";

import {
  cleanupExpiredMessages,
  getPendingMessages,
  removeQueuedMessage,
} from "./offlineQueue";

// ==========================================
// TYPES
// ==========================================

type Acknowledgement = {
  ok: boolean;

  clientMessageId?: string;

  messageId?: string;

  duplicate?: boolean;

  retryable?: boolean;

  error?: string;
};

// ==========================================
// RETRY CONFIGURATION
// ==========================================

const RETRY_DELAYS = [
  2000,
  4000,
  8000,
  16000,
  30000,
];

// ==========================================
// START QUEUE PROCESSOR
// ==========================================

export function startQueue(
  roomCode: string,
  userId: string,
  onBlocked: (reason: string) => void,
  onChanged: () => void
) {
  const connection = socket.id;

  let stopped = false;

  let busy = false;

  let again = false;

  let blocked = false;

  let attempts = 0;

  let lastId = "";

  let timer:
    | ReturnType<typeof setTimeout>
    | undefined;

  // ==========================================
  // VALIDATE CURRENT CONNECTION
  // ==========================================

  function live() {
    return (
      !stopped &&
      !!connection &&
      socket.connected &&
      socket.id === connection
    );
  }

  // ==========================================
  // STOP AUTOMATIC RETRIES
  // ==========================================

  function block(reason: string) {
    blocked = true;

    onBlocked(reason);
  }

  // ==========================================
  // PROCESS PENDING MESSAGES
  // ==========================================

  async function run() {
    if (!live() || blocked) return;

    // Prevent multiple simultaneous processors

    if (busy) {
      again = true;

      return;
    }

    busy = true;

    try {
      while (live()) {
        again = false;

        // Remove expired messages

        await cleanupExpiredMessages();

        const messages =
          await getPendingMessages(
            roomCode,
            userId
          );

        if (!live()) return;

        onChanged();

        const message = messages[0];

        if (!message) {
          console.log("✅ Queue empty");

          return;
        }

        // Reset retry count for each new message

        if (message.id !== lastId) {
          lastId = message.id;

          attempts = 0;
        }

        const isVoice =
          message.type === "voice";

        console.log(
          "📤 Processing queued message:",
          message.id
        );

        // ==========================================
        // PREPARE MESSAGE PAYLOAD
        // ==========================================

        const payload = isVoice
          ? {
              duration: message.duration,

              audio:
                await FileSystem.readAsStringAsync(
                  message.audioUri!,
                  {
                    encoding:
                      FileSystem.EncodingType.Base64,
                  }
                ),
            }
          : {
              message: {
                content: message.content,
                type: "text",
              },
            };

        // Re-check connection after reading audio

        if (!live()) return;

        if (Date.now() >= message.expiresAt) {
          continue;
        }

        // ==========================================
        // SEND AND WAIT FOR ACKNOWLEDGEMENT
        // ==========================================

        const result =
          await new Promise<Acknowledgement>(
            (resolve, reject) => {
              socket.volatile
                .timeout(isVoice ? 20000 : 8000)
                .emit(
                  isVoice
                    ? "voice-upload"
                    : "chat-message",

                  {
                    roomCode,

                    clientMessageId: message.id,

                    ...payload,
                  },

                  (
                    error: unknown,
                    ack?: Acknowledgement
                  ) => {
                    if (error || !ack) {
                      reject(
                        new Error(
                          "Acknowledgement timeout"
                        )
                      );

                      return;
                    }

                    resolve(ack);
                  }
                );
            }
          );

        if (!live()) return;

        // ==========================================
        // PERMANENT SERVER REJECTION
        // ==========================================

        if (
          !result.ok &&
          result.retryable === false
        ) {
          block(
            result.error || "Message rejected"
          );

          return;
        }

        // ==========================================
        // VALIDATE ACKNOWLEDGEMENT
        // ==========================================

        if (
          !result.ok ||
          result.clientMessageId !== message.id ||
          !result.messageId
        ) {
          throw new Error(
            "Message delivery unconfirmed"
          );
        }

        // ==========================================
        // SUCCESSFULLY ACCEPTED
        // ==========================================

        await removeQueuedMessage(message);

        attempts = 0;

        onChanged();

        console.log(
          result.duplicate
            ? "♻️ Duplicate already accepted:"
            : "✅ Server accepted message:",
          message.id
        );
      }
    } catch (error) {
      if (!live()) return;

      console.warn(
        "⚠️ Queue processing failed:",
        error
      );

      const delay = RETRY_DELAYS[attempts++];

      // Stop after maximum automatic retries

      if (delay === undefined) {
        block("Delivery unconfirmed");

        return;
      }

      const jitter = Math.floor(
        Math.random() * 500
      );

      console.log(
        `🔄 Retrying in ${delay / 1000}s`
      );

      timer = setTimeout(() => {
        timer = undefined;

        void run();
      }, delay + jitter);
    } finally {
      busy = false;

      if (again && live() && !timer) {
        void run();
      }
    }
  }

  // ==========================================
  // WAKE PROCESSOR
  // ==========================================

  function wake() {
    if (!timer) {
      void run();
    }
  }

  // ==========================================
  // MANUAL RETRY
  // ==========================================

  function retry() {
    blocked = false;

    attempts = 0;

    wake();
  }

  // ==========================================
  // STOP PROCESSOR
  // ==========================================

  function stop() {
    stopped = true;

    clearTimeout(timer);
  }

  // Process previously saved messages

  wake();

  return {
    wake,
    retry,
    stop,
  };
}