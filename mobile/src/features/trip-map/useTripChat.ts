import {
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";

import { socket } from "../../services/socket";
import { Alert } from "react-native";

import {
  queueTextMessage,
  queueVoiceMessage,
  getPendingCount,
  cleanupExpiredMessages,
} from "../../services/offlineQueue";

import { startQueue } from
  "../../services/queueProcessor";

export type ChatMessage = {
  id: string;

  sender: string;

  senderId: string;

  content: string;

  type: string;

  timestamp: number;

  roomCode?: string;

  voiceId?: string;

  duration?: number;

  expiresAt?: number;
};
export function useTripChat(
  roomCode: string,
  currentUserId: string | null | undefined,
  roomJoined: boolean
) {
  const [messages, setMessages] =
    useState<ChatMessage[]>([]);

  const [unread, setUnread] =
    useState(0);

  const [visible, setVisible] =
    useState(false);

  const openRef = useRef(false);
// ==========================================
// OFFLINE QUEUE STATE
// ==========================================

const [pendingCount, setPendingCount] =
  useState(0);

const [queueError, setQueueError] =
  useState("");

const processorRef = useRef<
  ReturnType<typeof startQueue> | null
>(null);

const scopeRef = useRef("");

const activeScope =
  `${roomCode}:${currentUserId ?? ""}`;

scopeRef.current = activeScope;

// ==========================================
// REFRESH PENDING COUNT
// ==========================================

const refreshPending = useCallback(
  async () => {
    if (!roomCode || !currentUserId) {
      setPendingCount(0);

      return;
    }

    try {
      const count = await getPendingCount(
        roomCode,
        currentUserId
      );

      if (scopeRef.current === activeScope) {
        setPendingCount(count);
      }
    } catch (error) {
      console.error(
        "Pending count failed:",
        error
      );
    }
  },
  [roomCode, currentUserId, activeScope]
);

// ==========================================
// LOAD LOCAL QUEUE
// ==========================================

useEffect(() => {
  setQueueError("");
  setPendingCount(0);

  void refreshPending();
}, [refreshPending]);

// ==========================================
// START AFTER SUCCESSFUL ROOM JOIN
// ==========================================

useEffect(() => {
  if (
    !roomJoined ||
    !socket.connected ||
    !roomCode ||
    !currentUserId
  ) {
    return;
  }

  console.log("🟢 Queue processor started");

  setQueueError("");

  const processor = startQueue(
    roomCode,

    currentUserId,

    (reason) => {
      setQueueError(reason);
    },

    () => {
      void refreshPending();
    }
  );

  processorRef.current = processor;

  return () => {
    processor.stop();

    processorRef.current = null;

    console.log("🔴 Queue processor stopped");
  };
}, [
  roomCode,
  currentUserId,
  roomJoined,
  refreshPending,
]);

// ==========================================
// MANUAL RETRY
// ==========================================

async function retryPending() {
  try {
    await cleanupExpiredMessages();

    await refreshPending();

    if (!processorRef.current) {
      return;
    }

    setQueueError("");

    processorRef.current.retry();
  } catch (error) {
    console.error("Manual retry failed:", error);
  }
}
  // Reset when changing rooms

  useEffect(() => {
    setMessages([]);
    setUnread(0);
    setVisible(false);
    openRef.current = false;
  }, [roomCode]);

  // Socket listeners

  useEffect(() => {
    if (!roomJoined || !roomCode) return;

    function handleHistory(
      history: ChatMessage[]
    ) {
      if (!Array.isArray(history)) return;

      setMessages((previous) => {
        const unique = new Map<
          string,
          ChatMessage
        >();

        [...history, ...previous].forEach(
          (message) => {
            if (message?.id) {
              unique.set(message.id, message);
            }
          }
        );

        return Array.from(unique.values())
          .sort((a, b) => a.timestamp - b.timestamp)
          .slice(-100);
      });
    }

    function handleMessage(
      message: ChatMessage
    ) {
      if (!message?.id || !message.content) {
        return;
      }

      setMessages((previous) => {
        if (
          previous.some(
            (item) => item.id === message.id
          )
        ) {
          return previous;
        }

        return [...previous, message].slice(-100);
      });

      if (message.senderId !== currentUserId) {
        if (!openRef.current) {
          setUnread((previous) => previous + 1);
        } else if (currentUserId) {
          socket.emit("mark-chat-seen", {
            roomCode,
            userId: currentUserId,
          });
        }
      }
    }

    socket.on("chat-history", handleHistory);
    socket.on("chat-message", handleMessage);

    socket.emit("get-chat-history", {
      roomCode,
    });

    return () => {
      socket.off("chat-history", handleHistory);
      socket.off("chat-message", handleMessage);
    };
  }, [roomCode, roomJoined, currentUserId]);

  // Send message

 // ==========================================
// SEND TEXT OR QUICK MESSAGE
// ==========================================

async function sendMessage(
  text: string,
  quick = false
): Promise<boolean> {
  const content = text.trim();

  if (
    !content ||
    content.length > 150 ||
    !currentUserId ||
    !roomCode
  ) {
    return false;
  }

  try {
    // Save locally first

    await queueTextMessage(
      roomCode,
      currentUserId,
      content,
      quick
    );

    await refreshPending();

    // Send immediately if connected

    processorRef.current?.wake();

    console.log(
      socket.connected && roomJoined
        ? "📤 Text queued for delivery"
        : "📥 Text saved offline"
    );

    return true;
  } catch (error) {
    console.error("Queue text failed:", error);

    Alert.alert(
      "Could not save message",

      error instanceof Error
        ? error.message
        : "Please try again."
    );

    return false;
  }
}

  // ==========================================
// SEND VOICE MESSAGE
// ==========================================

// ==========================================
// SEND VOICE MESSAGE
// ==========================================

async function sendVoice(
  uri: string,
  duration: number
): Promise<void> {
  if (!currentUserId || !roomCode) {
    throw new Error(
      "Room information unavailable"
    );
  }

  try {
    await queueVoiceMessage(
      roomCode,
      currentUserId,
      uri,
      duration
    );

    await refreshPending();

    processorRef.current?.wake();

    console.log(
      socket.connected && roomJoined
        ? "📤 Voice queued for delivery"
        : "📥 Voice saved offline"
    );
  } catch (error) {
    console.error(
      "Queue voice failed:",
      error
    );

    throw error;
  }
}
  // Open communication panel

  function openChat() {
    openRef.current = true;
    setVisible(true);
    setUnread(0);

    if (currentUserId && socket.connected && roomJoined) {
      socket.emit("mark-chat-seen", {
        roomCode,
        userId: currentUserId,
      });
    }
  }

  function closeChat() {
    openRef.current = false;
    setVisible(false);
  }

 return {
  messages,
  unread,
  visible,
  openChat,
  closeChat,
  sendMessage,
  sendVoice,

  pendingCount,
  queueError,
  retryPending,
};
}