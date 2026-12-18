
import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Alert,
  AppState,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import {
  AudioModule,
  RecordingPresets,
  useAudioRecorder,
  setAudioModeAsync,
} from "expo-audio";

// ==========================================
// CONFIGURATION
// ==========================================

const MAX_DURATION = 15000;
const MIN_DURATION = 700;

type Props = {
  disabled?: boolean;

  onRecorded: (
    uri: string,
    duration: number
  ) => void | Promise<void>;
};

// ==========================================
// VOICE RECORDER
// ==========================================

export function VoiceRecorder({
  disabled = false,
  onRecorded,
}: Props) {
  const recorder = useAudioRecorder(
    RecordingPresets.HIGH_QUALITY
  );

  const [recording, setRecording] =
    useState(false);

  const [seconds, setSeconds] =
    useState(0);

  const [busy, setBusy] =
    useState(false);

  const startTime = useRef(0);

  const holding = useRef(false);

  const active = useRef(false);

  const preparing = useRef(false);

  const stopping = useRef(false);

  const mounted = useRef(true);

  const intervalRef = useRef<
    ReturnType<typeof setInterval> | null
  >(null);

  const timeoutRef = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);

  // ==========================================
  // CLEAR TIMERS
  // ==========================================

  function clearTimers() {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }

  // ==========================================
  // STOP RECORDING
  // ==========================================

  async function stopRecording(
    cancel = false
  ) {
    holding.current = false;

    if (!active.current || stopping.current) {
      return;
    }

    stopping.current = true;
    active.current = false;

    clearTimers();

    const duration = Math.min(
      Date.now() - startTime.current,
      MAX_DURATION
    );

    if (mounted.current) {
      setRecording(false);
      setBusy(true);
      setSeconds(0);
    }

    try {
      await recorder.stop();

      const uri = recorder.uri;

      if (
        !cancel &&
        mounted.current &&
        uri &&
        duration >= MIN_DURATION
      ) {
        console.log("🎙️ Voice recorded");
        console.log("Duration:", duration);

        await onRecorded(uri, duration);
      }
    } catch (error) {
      console.error(
        "Voice recording failed:",
        error
      );

      if (mounted.current) {
        Alert.alert(
          "Voice message failed",
          "Please try again."
        );
      }
    } finally {
      await setAudioModeAsync({
        allowsRecording: false,
      }).catch(console.error);

      stopping.current = false;

      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  // ==========================================
  // START RECORDING
  // ==========================================

  async function startRecording() {
    if (
      disabled ||
      active.current ||
      preparing.current ||
      stopping.current
    ) {
      return;
    }

    holding.current = true;
    preparing.current = true;

    try {
      const permission =
        await AudioModule.getRecordingPermissionsAsync();

      if (!permission.granted) {
        holding.current = false;

        const result =
          await AudioModule.requestRecordingPermissionsAsync();

        if (!result.granted) {
          Alert.alert(
            "Microphone permission",
            "Allow microphone access to send voice messages."
          );
        } else {
          Alert.alert(
            "Microphone ready",
            "Hold the microphone again to record."
          );
        }

        return;
      }

      if (!holding.current || !mounted.current) {
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();

      if (!holding.current || !mounted.current) {
        await recorder.stop().catch(() => {});

        await setAudioModeAsync({
          allowsRecording: false,
        });

        return;
      }

      recorder.record();

      active.current = true;

      startTime.current = Date.now();

      setRecording(true);
      setSeconds(0);

      console.log("🎙️ Recording started");

      intervalRef.current = setInterval(() => {
        setSeconds(
          Math.floor(
            (Date.now() - startTime.current) / 1000
          )
        );
      }, 250);

      // Automatically stop after 15 seconds

      timeoutRef.current = setTimeout(() => {
        void stopRecording();
      }, MAX_DURATION);
    } catch (error) {
      console.error(
        "Recording start failed:",
        error
      );

      clearTimers();

      active.current = false;

      if (mounted.current) {
        setRecording(false);

        Alert.alert(
          "Recording unavailable",
          "Could not start the microphone."
        );
      }

      await setAudioModeAsync({
        allowsRecording: false,
      }).catch(console.error);
    } finally {
      preparing.current = false;
    }
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  useEffect(() => {
    mounted.current = true;

    const subscription =
      AppState.addEventListener(
        "change",
        (state) => {
          if (state !== "active") {
            holding.current = false;

            if (active.current) {
              void stopRecording(true);
            }
          }
        }
      );

    return () => {
      mounted.current = false;
      holding.current = false;

      subscription.remove();

      clearTimers();

      if (active.current) {
        active.current = false;

        void recorder.stop().catch(() => {});

        void setAudioModeAsync({
          allowsRecording: false,
        }).catch(() => {});
      }
    };
  }, [recorder]);

  // ==========================================
  // UI
  // ==========================================

  return (
    <View style={styles.container}>
      {recording && (
        <View style={styles.timerBox}>
          <View style={styles.redDot} />

          <Text style={styles.timer}>
            00:{String(seconds).padStart(2, "0")}
          </Text>
        </View>
      )}

      <Pressable
        accessibilityLabel="Hold to record voice message"
        disabled={(disabled && !recording) || busy}
        onPressIn={() => void startRecording()}
        onPressOut={() => void stopRecording()}
        style={[
          styles.micButton,
          recording && styles.recordingButton,
          {
            opacity:
              (disabled && !recording) || busy
                ? 0.5
                : 1,
          },
        ]}
      >
        <Ionicons
          name="mic"
          size={23}
          color="#FFFFFF"
        />
      </Pressable>
    </View>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  micButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#047857",
    alignItems: "center",
    justifyContent: "center",
  },

  recordingButton: {
    backgroundColor: "#DC2626",
    transform: [{ scale: 1.08 }],
    elevation: 5,
  },

  timerBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 15,
    gap: 6,
  },

  redDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
  },

  timer: {
    color: "#DC2626",
    fontWeight: "800",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
});