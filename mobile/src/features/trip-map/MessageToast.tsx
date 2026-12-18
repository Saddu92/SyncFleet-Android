import {
  useEffect,
  useState,
} from "react";

import {
  AppState,
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useSafeAreaInsets } from
  "react-native-safe-area-context";

import { socket } from "../../services/socket";

import type { ChatMessage } from "./useTripChat";

// ==========================================
// TYPES
// ==========================================

type Props = {
  roomCode: string;

  currentUserId: string | null | undefined;

  onPress: () => void;
};

// ==========================================
// MESSAGE NOTIFICATION
// ==========================================

export function MessageToast({
  roomCode,
  currentUserId,
  onPress,
}: Props) {
  const insets = useSafeAreaInsets();

  const [preview, setPreview] =
    useState<ChatMessage | null>(null);

  // ==========================================
  // INCOMING MESSAGE LISTENER
  // ==========================================

  useEffect(() => {
    let timer:
      | ReturnType<typeof setTimeout>
      | undefined;

    const seen = new Set<string>();

    function clear() {
      clearTimeout(timer);

      setPreview(null);
    }

    function receive(m: ChatMessage) {
      // Ignore background messages

      if (AppState.currentState !== "active") {
        return;
      }

      // Validate message and sender

      if (
        !m?.id ||
        !m.senderId ||
        m.senderId === currentUserId ||
        (m.roomCode && m.roomCode !== roomCode) ||
        seen.has(m.id)
      ) {
        return;
      }

      // Only show text and voice messages

      if (
        m.type !== "voice" &&
        (
          m.type !== "text" ||
          !m.content?.trim()
        )
      ) {
        return;
      }

      // Prevent duplicate notifications

      if (seen.size >= 100) {
        seen.delete(
          seen.values().next().value!
        );
      }

      seen.add(m.id);

      // Replace previous notification

      clearTimeout(timer);

      setPreview(m);

      // Automatically dismiss

      timer = setTimeout(clear, 3000);
    }

    socket.on("chat-message", receive);

    const sub = AppState.addEventListener(
      "change",
      (state) => {
        if (state !== "active") {
          clear();
        }
      }
    );

    return () => {
      clearTimeout(timer);

      socket.off("chat-message", receive);

      sub.remove();
    };
  }, [roomCode, currentUserId]);

  if (!preview) return null;

  // ==========================================
  // MESSAGE FORMATTING
  // ==========================================

  const isVoice = preview.type === "voice";

  const duration = Math.ceil(
    (preview.duration ?? 0) / 1000
  );

  const content = isVoice
    ? duration > 0
      ? `Voice message · ${duration}s`
      : "Voice message"
    : preview.content;

  // ==========================================
  // NOTIFICATION UI
  // ==========================================

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        `${preview.sender}: ${content}. Open chat`
      }
      accessibilityLiveRegion="polite"
      onPress={() => {
        setPreview(null);

        onPress();
      }}
      style={({ pressed }) => [
        styles.container,
        {
          bottom: insets.bottom + 158,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {/* MESSAGE ICON */}

      <View style={styles.iconContainer}>
        <Ionicons
          name={
            isVoice
              ? "mic"
              : "chatbubble-ellipses"
          }
          size={19}
          color="#FFFFFF"
        />
      </View>

      {/* MESSAGE CONTENT */}

      <View style={styles.content}>
        <Text
          style={styles.sender}
          numberOfLines={1}
        >
          {preview.sender || "Group member"}
        </Text>

        <Text
          style={styles.message}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {content}
        </Text>
      </View>

      {/* OPEN CHAT */}

      <Ionicons
        name="chevron-forward"
        size={17}
        color="#94A3B8"
      />
    </Pressable>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  container: {
    position: "absolute",

    left: 16,
    right: 80,

    minHeight: 58,

    backgroundColor: "#FFFFFF",

    borderRadius: 18,

    paddingHorizontal: 12,
    paddingVertical: 9,

    flexDirection: "row",
    alignItems: "center",

    gap: 10,

    borderWidth: 1,
    borderColor: "#E2E8F0",

    elevation: 12,
    zIndex: 95,

    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 8,

    shadowOffset: {
      width: 0,
      height: 4,
    },
  },

  iconContainer: {
    width: 36,
    height: 36,

    borderRadius: 18,

    backgroundColor: "#047857",

    alignItems: "center",
    justifyContent: "center",
  },

  content: {
    flex: 1,
    minWidth: 0,
  },

  sender: {
    color: "#047857",

    fontSize: 13,
    fontWeight: "800",

    marginBottom: 3,
  },

  message: {
    color: "#334155",

    fontSize: 13,
    fontWeight: "500",
  },
});