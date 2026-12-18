import {
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  FlatList,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
    Switch,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { useSafeAreaInsets } from
  "react-native-safe-area-context";

import type { ChatMessage } from "./useTripChat";
import { VoiceRecorder } from "./VoiceRecorder";
import { VoicePlayer } from "./VoicePlayer";
import type { HazardType } from "./useHazards";

type Props = {
  roomCode: string;

  visible: boolean;

  messages: ChatMessage[];

  currentUserId: string | null | undefined;

  connected: boolean;

  onClose: () => void;

onSend: (
  text: string,
  quick?: boolean
) => Promise<boolean>;

pendingCount: number;

queueError: string;

onRetry: () => Promise<void>;

  onSendVoice: (
    uri: string,
    duration: number
  ) => Promise<void>;

  autoVoice: boolean;

onToggleAutoVoice: (
  enabled: boolean
) => Promise<void>;

voicePreferenceReady: boolean;

onReportHazard: (
  type: HazardType
) => void;
};

const QUICK_MESSAGES = [
  {
    label: "⛽ Fuel",
    message: "⛽ I need a fuel stop.",
  },
  {
    label: "🛑 Stop",
    message: "🛑 Please stop at a safe location.",
  },
  {
    label: "🐢 Slow down",
    message: "🐢 Please slow down.",
  },
  {
    label: "🔧 Breakdown",
    message: "🔧 My vehicle has broken down.",
  },
  {
    label: "📍 Regroup",
    message: "📍 Let's regroup.",
  },
  {
    label: "✅ All good",
    message: "✅ Everything is fine.",
  },
];

export function CommunicationSheet({
  roomCode,
  visible,
  messages,
  currentUserId,
  connected,
  onClose,
  onSend,
  onSendVoice,

  autoVoice,
  onToggleAutoVoice,
  voicePreferenceReady,

  pendingCount,
  queueError,
  onRetry,
  onReportHazard,
}: Props) {
 
  const [text, setText] = useState("");
const [showHazards, setShowHazards] =
  useState(false);
  const [expanded, setExpanded] =
    useState(false);

  const insets = useSafeAreaInsets();

  const listRef =
    useRef<FlatList<ChatMessage>>(null);

const sendingRef = useRef(false);

async function send() {
  if (sendingRef.current) return;

  const content = text;

  if (!content.trim()) return;

  sendingRef.current = true;

  try {
    const saved = await onSend(content);

    if (saved) {
      setText((previous) =>
        previous === content ? "" : previous
      );
    }
  } finally {
    sendingRef.current = false;
  }
}
  function close() {
    setExpanded(false);
    onClose();
  }

  function formatTime(timestamp: number) {
    return new Date(timestamp).toLocaleTimeString(
      [],
      {
        hour: "2-digit",
        minute: "2-digit",
      }
    );
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
      onShow={() =>
        listRef.current?.scrollToEnd({
          animated: false,
        })
      }
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={
          Platform.OS === "ios"
            ? "padding"
            : undefined
        }
      >
        {/* TAP OUTSIDE TO CLOSE */}

        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityLabel="Close chat"
        />

        <View
          style={[
            styles.sheet,
            {
              height: expanded ? "75%" : "52%",
              paddingBottom: insets.bottom + 10,
            },
          ]}
        >
          {/* EXPAND HANDLE */}

          <Pressable
            style={styles.handleArea}
            onPress={() =>
              setExpanded((previous) => !previous)
            }
          >
            <View style={styles.handle} />
          </Pressable>

          {/* HEADER */}

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                Trip Communication
              </Text>

              <Text
                style={[
                  styles.status,
                  {
                    color: connected
                      ? "#059669"
                      : "#DC2626",
                  },
                ]}
              >
                {connected
                  ? "● Connected"
                  : "● Reconnecting"}
              </Text>
            </View>

            <Pressable
              onPress={() =>
                setExpanded((previous) => !previous)
              }
              style={styles.iconButton}
            >
              <Ionicons
                name={
                  expanded
                    ? "chevron-down"
                    : "chevron-up"
                }
                size={22}
                color="#475569"
              />
            </Pressable>

            <Pressable
              style={styles.iconButton}
              onPress={close}
            >
              <Ionicons
                name="close"
                size={23}
                color="#475569"
              />
            </Pressable>
          </View>

{/* AUTOMATIC VOICE PLAYBACK */}

<View style={styles.voiceSetting}>
  <View style={styles.voiceSettingLeft}>
    <Ionicons
      name={
        autoVoice
          ? "volume-high-outline"
          : "volume-mute-outline"
      }
      size={20}
      color={
        autoVoice
          ? "#047857"
          : "#64748B"
      }
    />

    <Text style={styles.voiceSettingText}>
      Auto-play voice messages
    </Text>
  </View>

  <Switch
    value={autoVoice}
    disabled={!voicePreferenceReady}
    onValueChange={(value) => {
      void onToggleAutoVoice(value);
    }}
    trackColor={{
      false: "#CBD5E1",
      true: "#86EFAC",
    }}
    thumbColor={
      autoVoice
        ? "#047857"
        : "#FFFFFF"
    }
  />
</View>

          {/* QUICK MESSAGES */}

          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.quickRow}
            >{/* REPORT HAZARD BUTTON */}

<Pressable
  onPress={() =>
    setShowHazards((previous) => !previous)
  }
  style={[
    styles.quickButton,
    {
      backgroundColor: "#FEF3C7",
      borderColor: "#F59E0B",
    },
  ]}
>
  <Text
    style={[
      styles.quickText,
      {
        color: "#92400E",
      },
    ]}
  >
    ⚠️ Report
  </Text>
</Pressable>

              {QUICK_MESSAGES.map((item) => (
                <Pressable
                  key={item.label}
                  disabled={!currentUserId}

onPress={() => {
  void onSend(item.message, true);
}}
                  style={[
                    styles.quickButton,
                    {
                    opacity: currentUserId ? 1 : 0.5,
                    },
                  ]}
                >
                  <Text style={styles.quickText}>
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* HAZARD OPTIONS */}

{showHazards && (
  <View
    style={{
      marginHorizontal: 14,
      marginBottom: 10,
      padding: 10,
      backgroundColor: "#FFFBEB",
      borderRadius: 16,
      borderWidth: 1,
      borderColor: "#FDE68A",
    }}
  >
    <Text
      style={{
        fontSize: 13,
        fontWeight: "700",
        color: "#92400E",
        marginBottom: 10,
      }}
    >
      Report at your current location
    </Text>

    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-around",
      }}
    >
      {(
        [
          ["Pothole", "🕳️"],
          ["Accident", "🚧"],
          ["Roadblock", "⛔"],
          ["Traffic", "🚦"],
        ] as const
      ).map(([type, icon]) => (
        <Pressable
          key={type}
          disabled={!connected}
          onPress={() => {
            onReportHazard(type);

            setShowHazards(false);
          }}
          style={{
            flex: 1,
            alignItems: "center",
            paddingVertical: 8,
            opacity: connected ? 1 : 0.5,
          }}
        >
          <Text style={{ fontSize: 25 }}>
            {icon}
          </Text>

          <Text
            style={{
              fontSize: 11,
              fontWeight: "600",
              color: "#334155",
              marginTop: 5,
            }}
          >
            {type}
          </Text>
        </Pressable>
      ))}
    </View>
  </View>
)}

          {/* MESSAGE HISTORY */}

          <FlatList
            ref={listRef}
            style={{ flex: 1 }}
            data={messages}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.messageList}
            onContentSizeChange={() => {
              listRef.current?.scrollToEnd({
                animated: true,
              });
            }}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={32}
                  color="#CBD5E1"
                />

                <Text style={styles.emptyText}>
                  Start a conversation with your group
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const mine =
                item.senderId === currentUserId;

              return (
                <View
                  style={[
                    styles.message,
                    mine
                      ? styles.mine
                      : styles.other,
                  ]}
                >
                  {!mine && (
                    <Text style={styles.sender}>
                      {item.sender}
                    </Text>
                  )}

                  {item.type === "voice" &&
item.voiceId ? (
  <VoicePlayer
    roomCode={roomCode}
    voiceId={item.voiceId}
    duration={item.duration ?? 0}
    expiresAt={item.expiresAt}
    mine={mine}
  />
) : (
  <Text
    style={[
      styles.messageText,
      {
        color: mine
          ? "#FFFFFF"
          : "#0F172A",
      },
    ]}
  >
    {item.content}
  </Text>
)}

                  <Text
                    style={[
                      styles.time,
                      {
                        color: mine
                          ? "#A7F3D0"
                          : "#94A3B8",
                      },
                    ]}
                  >
                    {formatTime(item.timestamp)}
                  </Text>
                </View>
              );
            }}
          />

          {/* MESSAGE INPUT */}

          {/* OFFLINE MESSAGE STATUS */}

{pendingCount > 0 && (
  <View
    style={[
      styles.queueBanner,
      {
        backgroundColor: queueError
          ? "#FEF2F2"
          : "#FFF7ED",
      },
    ]}
  >
    <Ionicons
      name={
        queueError
          ? "alert-circle-outline"
          : "time-outline"
      }
      size={18}
      color={queueError ? "#DC2626" : "#D97706"}
    />

    <Text
      style={[
        styles.queueText,
        {
          color: queueError
            ? "#DC2626"
            : "#92400E",
        },
      ]}
    >
      {queueError
        ? `${pendingCount} pending · ${queueError}`
        : connected
          ? `Sending ${pendingCount} pending message(s)...`
          : `${pendingCount} pending · Waiting for network`}
    </Text>

    {!!queueError && connected && (
      <Pressable onPress={() => void onRetry()}>
        <Text style={styles.retryText}>
          Retry
        </Text>
      </Pressable>
    )}
  </View>
)}

{/* MESSAGE INPUT */}

<View style={styles.inputRow}>
  <TextInput
    value={text}
    onChangeText={setText}
    placeholder={
      connected
        ? "Message your group..."
        : "Message offline..."
    }
    placeholderTextColor="#94A3B8"
    maxLength={150}
    multiline={false}
    returnKeyType="send"
    editable={!!currentUserId}
    onSubmitEditing={send}
    onFocus={() => setExpanded(true)}
    style={styles.input}
  />

  {text.trim().length > 0 ? (
    <Pressable
      disabled={!currentUserId}
      onPress={send}
      style={[
        styles.sendButton,
        {
          opacity: currentUserId ? 1 : 0.4,
        },
      ]}
    >
      <Ionicons
        name="send"
        size={19}
        color="#FFFFFF"
      />
    </Pressable>
  ) : visible ? (
    <VoiceRecorder
      disabled={!currentUserId}
      onRecorded={onSendVoice}
    />
  ) : null}
</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15,23,42,0.18)",
  },

  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    elevation: 20,
    overflow: "hidden",
  },

  handleArea: {
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },

  handle: {
    width: 42,
    height: 5,
    borderRadius: 4,
    backgroundColor: "#CBD5E1",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingBottom: 10,
  },

  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },

  status: {
    fontSize: 11,
    marginTop: 3,
    fontWeight: "600",
  },

  iconButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 18,
    marginLeft: 8,
  },

  quickRow: {
    paddingHorizontal: 16,
    gap: 8,
    paddingBottom: 12,
  },

  quickButton: {
    backgroundColor: "#F1F5F9",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  quickText: {
    color: "#334155",
    fontWeight: "600",
    fontSize: 13,
  },

  messageList: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexGrow: 1,
  },

  message: {
    maxWidth: "80%",
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginBottom: 10,
    borderRadius: 16,
  },

  mine: {
    backgroundColor: "#047857",
    alignSelf: "flex-end",
    borderBottomRightRadius: 4,
  },

  other: {
    backgroundColor: "#F1F5F9",
    alignSelf: "flex-start",
    borderBottomLeftRadius: 4,
  },

  sender: {
    fontSize: 12,
    color: "#2563EB",
    fontWeight: "700",
    marginBottom: 4,
  },

  messageText: {
    fontSize: 15,
    lineHeight: 21,
  },

  time: {
    fontSize: 10,
    textAlign: "right",
    marginTop: 4,
  },

  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
  },

  emptyText: {
    marginTop: 8,
    fontSize: 13,
    color: "#94A3B8",
  },

  queueBanner: {
  flexDirection: "row",
  alignItems: "center",
  marginHorizontal: 14,
  marginVertical: 5,
  paddingHorizontal: 12,
  paddingVertical: 9,
  borderRadius: 12,
  gap: 8,
},

queueText: {
  flex: 1,
  fontSize: 12,
  fontWeight: "600",
},

retryText: {
  color: "#DC2626",
  fontWeight: "800",
  fontSize: 13,
},

  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 10,
  },

  input: {
    flex: 1,
    height: 46,
    backgroundColor: "#F1F5F9",
    borderRadius: 24,
    paddingHorizontal: 16,
    fontSize: 14,
    color: "#0F172A",
  },

  sendButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#047857",
    alignItems: "center",
    justifyContent: "center",
  },

  voiceSetting: {
  flexDirection: "row",

  alignItems: "center",

  justifyContent: "space-between",

  marginHorizontal: 16,

  marginBottom: 10,

  paddingHorizontal: 12,

  backgroundColor: "#F0FDF4",

  borderRadius: 14,

  borderWidth: 1,

  borderColor: "#DCFCE7",

  minHeight: 46,
},

voiceSettingLeft: {
  flex: 1,

  flexDirection: "row",

  alignItems: "center",

  gap: 8,
},

voiceSettingText: {
  flexShrink: 1,

  fontSize: 13,

  fontWeight: "600",

  color: "#334155",
},

});