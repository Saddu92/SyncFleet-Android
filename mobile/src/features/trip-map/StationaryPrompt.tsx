import {
  useEffect,
  useState,
} from "react";

import {
  AppState,
  Modal,
  Pressable,
  Text,
  View,
  StyleSheet,
} from "react-native";

import { socket } from "../../services/socket";

// ==========================================
// TYPES
// ==========================================

type SafetyCheck = {
  id: string;

  roomCode: string;

  deadline: number;

  serverNow: number;

  waitMs: number;

  auto: boolean;
};

type Props = {
  roomCode: string;
};

// ==========================================
// STATIONARY CONFIRMATION
// ==========================================

export function StationaryPrompt({
  roomCode,
}: Props) {
  const [check, setCheck] =
    useState<SafetyCheck | null>(null);

  const [now, setNow] =
    useState(Date.now());

  const [error, setError] =
    useState("");

  const [active, setActive] = useState(
    AppState.currentState === "active"
  );

  // ==========================================
  // SOCKET LISTENERS
  // ==========================================

  useEffect(() => {
    const subscription =
      AppState.addEventListener(
        "change",
        (state) => {
          setActive(state === "active");
        }
      );

    function handleConfirmation(
      payload: SafetyCheck
    ) {
      if (
        payload?.roomCode !== roomCode ||
        !payload.id ||
        !Number.isFinite(
          payload.deadline - payload.serverNow
        )
      ) {
        return;
      }

      const time = Date.now();

      setNow(time);

      setError("");

      // Convert server deadline into local time

      setCheck({
        ...payload,

        deadline:
          time +
          payload.deadline -
          payload.serverNow,
      });
    }

    function handleDismiss(payload: {
      id: string;
    }) {
      setCheck((previous) =>
        previous?.id === payload.id
          ? null
          : previous
      );
    }

    function handleDisconnect() {
      setCheck(null);
    }

    function handleError(payload: {
      message: string;
    }) {
      setError(payload.message);
    }

    socket.on(
      "stationary-confirm",
      handleConfirmation
    );

    socket.on(
      "stationary-dismiss",
      handleDismiss
    );

    socket.on(
      "stationary-error",
      handleError
    );

    socket.on(
      "disconnect",
      handleDisconnect
    );

    return () => {
      subscription.remove();

      socket.off(
        "stationary-confirm",
        handleConfirmation
      );

      socket.off(
        "stationary-dismiss",
        handleDismiss
      );

      socket.off(
        "stationary-error",
        handleError
      );

      socket.off(
        "disconnect",
        handleDisconnect
      );
    };
  }, [roomCode]);

  // ==========================================
  // COUNTDOWN
  // ==========================================

  useEffect(() => {
    if (!check) return;

    const timer = setInterval(() => {
      setNow(Date.now());
    }, 250);

    return () => clearInterval(timer);
  }, [check]);

  // ==========================================
  // RESPONSE HANDLER
  // ==========================================

  function reply(
    response: "shown" | "yes" | "help"
  ) {
    if (!check || !socket.connected) {
      return;
    }

    socket.timeout(3500).emit(
      "stationary-response",

      {
        roomCode,

        id: check.id,

        response,
      },

      (
        err: unknown,
        result?: { ok: boolean }
      ) => {
        if (
          (err || !result?.ok) &&
          response !== "shown"
        ) {
          setError(
            "Response unconfirmed. Check your connection and contact your group."
          );
        }
      }
    );
  }

  const seconds = check
    ? Math.max(
        0,
        Math.ceil(
          (check.deadline - now) / 1000
        )
      )
    : 0;

  const minutes = check
    ? check.waitMs / 60000
    : 0;

  const displayTime =
    String(Math.floor(seconds / 60))
      .padStart(2, "0") +
    ":" +
    String(seconds % 60)
      .padStart(2, "0");

  if (!active || (!check && !error)) {
    return null;
  }

  // ==========================================
  // POPUP UI
  // ==========================================

  return (
    <Modal
      key={check?.id ?? "error"}
      visible
      transparent
      animationType="fade"
      onShow={() => reply("shown")}
      onRequestClose={() => {}}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          {check && (
            <>
              <View style={styles.iconBox}>
                <Text style={styles.icon}>
                  ⚠️
                </Text>
              </View>

              <Text style={styles.title}>
                Are you okay?
              </Text>

              <Text style={styles.description}>
                You have been near the same
                location for{" "}
                {minutes >= 1
                  ? minutes + " minutes"
                  : check.waitMs / 1000 +
                    " seconds"}.
              </Text>

              <Text style={styles.description}>
                {check.auto
                  ? "Your group will receive an SOS if you don't respond."
                  : "Test mode. Automatic SOS is disabled."}
              </Text>

              {/* COUNTDOWN */}

              <View style={styles.timerBox}>
                <Text style={styles.timerLabel}>
                  TIME REMAINING
                </Text>

                <Text
                  style={[
                    styles.timer,
                    {
                      color:
                        seconds <= 10
                          ? "#DC2626"
                          : "#D97706",
                    },
                  ]}
                >
                  {displayTime}
                </Text>
              </View>

              {/* SAFE RESPONSE */}

              <Pressable
                disabled={!seconds}
                style={[
                  styles.safeButton,
                  {
                    opacity: seconds ? 1 : 0.5,
                  },
                ]}
                onPress={() => reply("yes")}
              >
                <Text style={styles.buttonText}>
                  ✓ I'm Okay
                </Text>
              </Pressable>

              {/* HELP RESPONSE */}

              <Pressable
                disabled={!seconds}
                style={[
                  styles.helpButton,
                  {
                    opacity: seconds ? 1 : 0.5,
                  },
                ]}
                onPress={() => reply("help")}
              >
                <Text style={styles.buttonText}>
                  I Need Help
                </Text>
              </Pressable>

              <Text style={styles.footer}>
                SyncFleet Safety Check
              </Text>
            </>
          )}

          {!!error && (
            <Text style={styles.errorText}>
              {error}
            </Text>
          )}

          {!check && (
            <Pressable
              onPress={() => setError("")}
              style={styles.safeButton}
            >
              <Text style={styles.buttonText}>
                Close
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ==========================================
// STYLING
// ==========================================

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },

  card: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    padding: 24,
    elevation: 15,
  },

  iconBox: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#FEF3C7",
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  icon: {
    fontSize: 35,
  },

  title: {
    fontSize: 27,
    color: "#0F172A",
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 10,
  },

  description: {
    color: "#64748B",
    textAlign: "center",
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 8,
  },

  timerBox: {
    backgroundColor: "#FFF7ED",
    padding: 16,
    borderRadius: 18,
    alignItems: "center",
    marginVertical: 18,
  },

  timerLabel: {
    color: "#92400E",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.5,
  },

  timer: {
    fontSize: 40,
    fontWeight: "900",
    marginTop: 5,
    fontVariant: ["tabular-nums"],
  },

  safeButton: {
    backgroundColor: "#059669",
    borderRadius: 15,
    paddingVertical: 17,
    alignItems: "center",
    marginBottom: 12,
  },

  helpButton: {
    backgroundColor: "#DC2626",
    borderRadius: 15,
    paddingVertical: 17,
    alignItems: "center",
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
  },

  footer: {
    color: "#94A3B8",
    fontSize: 12,
    textAlign: "center",
    marginTop: 18,
  },

  errorText: {
    color: "#DC2626",
    marginVertical: 12,
    textAlign: "center",
  },
});