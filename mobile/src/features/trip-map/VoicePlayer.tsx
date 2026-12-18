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
  ActivityIndicator,
  Alert,
} from "react-native";

import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
} from "expo-audio";
import * as FileSystem from
  "expo-file-system/legacy";

import { socket } from "../../services/socket";



type Props = {
  roomCode: string;
  voiceId: string;
  duration: number;
  mine: boolean;
  expiresAt?: number;
};

let pauseCurrentPlayer:
  | (() => void)
  | undefined;

export function VoicePlayer({
  roomCode,
  voiceId,
  duration,
  mine,
  expiresAt,
}: Props) {
  const player = useAudioPlayer(null);

  const status = useAudioPlayerStatus(player);
  useEffect(() => {
  console.log("🔊 AUDIO STATUS:", {
    loaded: status.isLoaded,
    playing: status.playing,
    duration: status.duration,
    currentTime: status.currentTime,
    buffering: status.isBuffering,
    finished: status.didJustFinish,
  });
}, [
  status.isLoaded,
  status.playing,
  status.duration,
  status.currentTime,
  status.isBuffering,
  status.didJustFinish,
]);

  const [loading, setLoading] =
    useState(false);

  const [pendingPlay, setPendingPlay] =
    useState(false);

  const [finished, setFinished] =
    useState(false);

  const mounted = useRef(true);

  const downloading = useRef(false);
  const audioAssigned = useRef(false);

  const pauseRef = useRef(() => {
    player.pause();
  });

  const expired =
    !!expiresAt && Date.now() >= expiresAt;

  // ==========================================
  // CLEANUP
  // ==========================================

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;

      if (
        pauseCurrentPlayer === pauseRef.current
      ) {
        pauseCurrentPlayer = undefined;
      }
    };
  }, []);

  // ==========================================
  // START PLAYBACK WHEN AUDIO IS READY
  // ==========================================

  useEffect(() => {
    if (!pendingPlay || !status.isLoaded) {
      return;
    }

    try {
      console.log("✅ Audio loaded:", voiceId);

      if (
        pauseCurrentPlayer &&
        pauseCurrentPlayer !== pauseRef.current
      ) {
        pauseCurrentPlayer();
      }

      pauseCurrentPlayer = pauseRef.current;

      player.play();

      console.log("▶ Playback requested:", voiceId);
    } catch (error) {
      console.error("Playback failed:", error);

      Alert.alert(
        "Playback failed",
        "Unable to play the voice message."
      );
    } finally {
      setLoading(false);
      setPendingPlay(false);
      setFinished(false);
    }
  }, [pendingPlay, status.isLoaded, player, voiceId]);

  // ==========================================
  // AUDIO LOADING TIMEOUT
  // ==========================================

  useEffect(() => {
    if (!pendingPlay || status.isLoaded) {
      return;
    }

    const timer = setTimeout(() => {
      setLoading(false);
      setPendingPlay(false);

      Alert.alert(
        "Audio loading failed",
        "Please try playing the message again."
      );
    }, 10000);

    return () => clearTimeout(timer);
  }, [pendingPlay, status.isLoaded]);

  // ==========================================
  // DETECT PLAYBACK COMPLETION
  // ==========================================

  useEffect(() => {
    if (status.didJustFinish) {
      console.log("✅ Playback completed");

      setFinished(true);
    }
  }, [status.didJustFinish]);

  // ==========================================
  // DOWNLOAD VOICE MESSAGE
  // ==========================================

  async function downloadAudio() {
    if (!FileSystem.cacheDirectory) {
      throw new Error("Cache unavailable");
    }

    const fileUri =
      FileSystem.cacheDirectory +
      `syncfleet-${voiceId}.m4a`;

    const existing =
      await FileSystem.getInfoAsync(fileUri);

    if (
      existing.exists &&
      existing.size > 0
    ) {
      console.log("📂 Playing cached audio");

      return fileUri;
    }

    if (!socket.connected) {
      throw new Error("No internet connection");
    }

    console.log("📥 Downloading voice:", voiceId);

    const audio = await new Promise<string>(
      (resolve, reject) => {
        socket.timeout(20000).emit(
          "voice-download",

          {
            roomCode,
            voiceId,
          },

          (
            error: unknown,
            result?: {
              ok: boolean;
              audio?: string;
              error?: string;
            }
          ) => {
            if (error) {
              reject(
                new Error("Download timed out")
              );

              return;
            }

            if (!result?.ok || !result.audio) {
              reject(
                new Error(
                  result?.error ||
                  "Audio unavailable"
                )
              );

              return;
            }

            resolve(result.audio);
          }
        );
      }
    );

    console.log("✅ Audio downloaded");

    await FileSystem.writeAsStringAsync(
      fileUri,
      audio,
      {
        encoding:
          FileSystem.EncodingType.Base64,
      }
    );

    console.log("✅ Audio saved to cache");

    return fileUri;
  }

  // ==========================================
  // PLAY / PAUSE / REPLAY
  // ==========================================

 async function togglePlayback() {
  console.log("🎧 Voice bubble pressed");

  if (loading || downloading.current) {
    return;
  }

  if (status.playing) {
    player.pause();

    console.log("⏸ Audio paused");

    return;
  }

  if (expiresAt && Date.now() >= expiresAt) {
    Alert.alert("Voice message expired");
    return;
  }

  downloading.current = true;

  setLoading(true);

  try {
    // Configure playback mode

    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: false,
    });

    if (!mounted.current) return;

    player.volume = 1;
    player.muted = false;

    // Explicitly assign the recorded audio

    if (!audioAssigned.current) {
      console.log("📥 Requesting audio file");

      const uri = await downloadAudio();

      if (!mounted.current) return;

      console.log("📁 Audio URI:", uri);

      const info =
        await FileSystem.getInfoAsync(uri);

      if (!info.exists || info.size === 0) {
        throw new Error("Audio file is empty");
      }

      console.log("📦 Audio size:", info.size);

      player.replace({ uri });

      audioAssigned.current = true;

      console.log("✅ Audio source assigned");
    }

    // Replay completed audio

    if (
      finished ||
      (
        status.duration > 0 &&
        status.currentTime >= status.duration - 0.1
      )
    ) {
      await player.seekTo(0);

      setFinished(false);
    }

    if (!mounted.current) return;

    setPendingPlay(true);

  } catch (error) {
    console.error("❌ Playback error:", error);

    audioAssigned.current = false;

    if (mounted.current) {
      setLoading(false);
      setPendingPlay(false);

      Alert.alert(
        "Playback failed",
        error instanceof Error
          ? error.message
          : "Unknown playback error"
      );
    }
  } finally {
    downloading.current = false;
  }
}

  // ==========================================
  // PROGRESS AND DURATION
  // ==========================================

  const totalSeconds = Math.max(
    1,
    Math.ceil(duration / 1000)
  );

  const currentSeconds = Math.floor(
    status.currentTime || 0
  );

  const progress =
    status.duration > 0
      ? Math.min(
          100,
          (status.currentTime /
            status.duration) *
            100
        )
      : 0;

  function formatTime(value: number) {
    return (
      Math.floor(value / 60) +
      ":" +
      String(value % 60).padStart(2, "0")
    );
  }

  const color = mine
    ? "#FFFFFF"
    : "#047857";

  // ==========================================
  // VOICE MESSAGE UI
  // ==========================================

  return (
    <Pressable
      onPress={togglePlayback}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={
        status.playing
          ? "Pause voice message"
          : "Play voice message"
      }
      style={({ pressed }) => [
        styles.container,
        {
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {/* PLAY BUTTON */}

      <View
        style={[
          styles.playButton,
          {
            backgroundColor: mine
              ? "#FFFFFF"
              : "#047857",
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator
            size="small"
            color={
              mine ? "#047857" : "#FFFFFF"
            }
          />
        ) : (
          <Text
            style={{
              color: mine
                ? "#047857"
                : "#FFFFFF",
              fontSize: 19,
              fontWeight: "900",
            }}
          >
            {status.playing
              ? "Ⅱ"
              : finished
                ? "↻"
                : "▶"}
          </Text>
        )}
      </View>

      {/* AUDIO INFORMATION */}

      <View style={styles.audioBody}>
        <Text
          style={[
            styles.label,
            { color },
          ]}
        >
          {expired
            ? "Expired"
            : loading
              ? "Loading..."
              : status.playing
                ? "Pause"
                : finished
                  ? "Replay"
                  : "Play voice"}
        </Text>

        {/* PROGRESS BAR */}

        <View
          style={[
            styles.track,
            {
              backgroundColor: mine
                ? "#FFFFFF50"
                : "#CBD5E1",
            },
          ]}
        >
          <View
            style={{
              width: `${progress}%`,
              height: 5,
              backgroundColor: color,
              borderRadius: 5,
            }}
          />
        </View>

        {/* DURATION */}

        <Text
          style={[
            styles.duration,
            { color },
          ]}
        >
          {formatTime(currentSeconds)}
          {" / "}
          {formatTime(totalSeconds)}
        </Text>
      </View>
    </Pressable>
  );
}

// ==========================================
// STYLES
// ==========================================

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    width: 200,
    minHeight: 58,
    gap: 12,
    paddingVertical: 5,
  },

  playButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  audioBody: {
    flex: 1,
    gap: 6,
  },

  label: {
    fontSize: 13,
    fontWeight: "700",
  },

  track: {
    height: 5,
    borderRadius: 5,
    overflow: "hidden",
  },

  duration: {
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});