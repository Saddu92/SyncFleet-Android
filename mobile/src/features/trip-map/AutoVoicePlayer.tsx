import {
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";

import { AppState } from "react-native";

import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
} from "expo-audio";

import * as FileSystem from
  "expo-file-system/legacy";

import { socket } from "../../services/socket";

import type { ChatMessage } from "./useTripChat";

// ==========================================
// CONFIGURATION
// ==========================================

const MAX_QUEUE_SIZE = 10;

const DOWNLOAD_TIMEOUT = 15000;

const PLAYBACK_TIMEOUT = 25000;

// ==========================================
// TYPES
// ==========================================

type Props = {
  roomCode: string;

  currentUserId: string | null | undefined;

  enabled: boolean;

  connected: boolean;

  sosActive: boolean;

  paused: boolean;
};

type VoiceMessage = ChatMessage & {
  voiceId: string;
  expiresAt: number;
};

// ==========================================
// DOWNLOAD AUDIO
// ==========================================

async function downloadVoice(
  roomCode: string,
  voiceId: string
) {
  if (!FileSystem.cacheDirectory) {
    throw new Error("Cache unavailable");
  }

  if (!/^[a-f0-9-]{36}$/i.test(voiceId)) {
    throw new Error("Invalid voice ID");
  }

  const uri =
    FileSystem.cacheDirectory +
    `syncfleet-${voiceId}.m4a`;

  const existing =
    await FileSystem.getInfoAsync(uri);

  if (existing.exists && existing.size > 0) {
    console.log("📂 Auto voice cache hit");

    return uri;
  }

  if (!socket.connected) {
    throw new Error("Socket disconnected");
  }

  console.log("📥 Downloading incoming voice");

  const audio = await new Promise<string>(
    (resolve, reject) => {
      socket.timeout(DOWNLOAD_TIMEOUT).emit(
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
          if (
            error ||
            !result?.ok ||
            !result.audio
          ) {
            reject(
              new Error(
                result?.error ||
                "Voice download failed"
              )
            );

            return;
          }

          resolve(result.audio);
        }
      );
    }
  );

  await FileSystem.writeAsStringAsync(
    uri,
    audio,
    {
      encoding:
        FileSystem.EncodingType.Base64,
    }
  );

  return uri;
}

// ==========================================
// SINGLE VOICE PLAYBACK
// ==========================================

type PlaybackProps = {
  message: VoiceMessage;

  roomCode: string;

  paused: boolean;

  onComplete: (id: string) => void;
};

function PlayIncomingVoice({
  message,
  roomCode,
  paused,
  onComplete,
}: PlaybackProps) {
  const player = useAudioPlayer(null);

  const status =
    useAudioPlayerStatus(player);

  const [sourceReady, setSourceReady] =
    useState(false);

  const completed = useRef(false);

  const started = useRef(false);

  const finish = useCallback(() => {
    if (completed.current) return;

    completed.current = true;

    try {
      player.pause();
    } catch {
      // Player may already be released
    }

    onComplete(message.voiceId);
  }, [message.voiceId, onComplete, player]);

  // ==========================================
  // PREPARE AUDIO
  // ==========================================

  useEffect(() => {
    let cancelled = false;

    async function prepare() {
      try {
        if (Date.now() >= message.expiresAt) {
          finish();
          return;
        }

        const uri = await downloadVoice(
          roomCode,
          message.voiceId
        );

        if (cancelled || completed.current) {
          return;
        }

        player.replace({ uri });

        setSourceReady(true);

        console.log(
          "✅ Incoming voice prepared:",
          message.sender
        );
      } catch (error) {
        if (cancelled) return;

        console.error(
          "Auto voice preparation failed:",
          error
        );

        finish();
      }
    }

    void prepare();

    return () => {
      cancelled = true;
    };
  }, [
    message.voiceId,
    message.expiresAt,
    message.sender,
    roomCode,
    player,
    finish,
  ]);

  // ==========================================
  // AUTOMATIC PLAYBACK
  // ==========================================

  useEffect(() => {
    let cancelled = false;

    if (paused) {
      player.pause();

      return;
    }

    if (
      !sourceReady ||
      !status.isLoaded ||
      completed.current
    ) {
      return;
    }

    async function play() {
      try {
        if (Date.now() >= message.expiresAt) {
          finish();
          return;
        }

        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
          shouldRouteThroughEarpiece: false,
        });

        if (
          cancelled ||
          completed.current ||
          AppState.currentState !== "active"
        ) {
          return;
        }

        player.muted = false;
        player.volume = 1;

        started.current = true;

        player.play();

        console.log(
          "🔊 Auto playing:",
          message.sender
        );
      } catch (error) {
        if (cancelled) return;

        console.error(
          "Auto playback failed:",
          error
        );

        finish();
      }
    }

    void play();

    return () => {
      cancelled = true;
    };
  }, [
    sourceReady,
    status.isLoaded,
    paused,
    player,
    message.sender,
    message.expiresAt,
    finish,
  ]);

  // ==========================================
  // DETECT COMPLETION
  // ==========================================

  useEffect(() => {
    if (
      started.current &&
      status.didJustFinish
    ) {
      console.log(
        "✅ Automatic playback completed"
      );

      finish();
    }
  }, [status.didJustFinish, finish]);

  // ==========================================
  // PREVENT STUCK QUEUE
  // ==========================================

  useEffect(() => {
    if (paused) return;

    const timer = setTimeout(() => {
      console.warn(
        "Voice playback timeout, skipping"
      );

      finish();
    }, sourceReady ? PLAYBACK_TIMEOUT : 20000);

    return () => clearTimeout(timer);
  }, [paused, sourceReady, finish]);

  return null;
}

// ==========================================
// AUTOMATIC VOICE QUEUE
// ==========================================

export function AutoVoicePlayer({
  roomCode,
  currentUserId,
  enabled,
  connected,
  sosActive,
  paused,
}: Props) {
  const [queue, setQueue] =
    useState<VoiceMessage[]>([]);

  const [foreground, setForeground] =
    useState(
      AppState.currentState === "active"
    );

  const seen = useRef(new Set<string>());

  const active =
    enabled &&
    connected &&
    foreground &&
    !sosActive &&
    !!currentUserId;

  // ==========================================
  // APP STATE
  // ==========================================

  useEffect(() => {
    const subscription =
      AppState.addEventListener(
        "change",
        (state) => {
          setForeground(state === "active");
        }
      );

    return () => subscription.remove();
  }, []);

  // ==========================================
  // CLEAR QUEUE WHEN DISABLED
  // ==========================================

  useEffect(() => {
    if (!active) {
      setQueue([]);

      console.log(
        "🔇 Automatic voice playback suspended"
      );
    }
  }, [active]);

  // ==========================================
  // RECEIVE LIVE VOICE MESSAGES
  // ==========================================

  useEffect(() => {
    if (!active) return;

    function receive(message: ChatMessage) {
      if (
        AppState.currentState !== "active" ||
        message?.type !== "voice" ||
        !message.voiceId ||
        !message.senderId ||
        message.senderId === currentUserId ||
        message.roomCode !== roomCode ||
        !message.expiresAt ||
        Date.now() >= message.expiresAt
      ) {
        return;
      }

      // Ignore duplicates

      if (
        seen.current.has(message.voiceId)
      ) {
        return;
      }

      if (seen.current.size >= 200) {
        seen.current.delete(
          seen.current.values().next().value!
        );
      }

      seen.current.add(message.voiceId);

      const voice: VoiceMessage = {
        ...message,
        voiceId: message.voiceId,
        expiresAt: message.expiresAt,
      };

      console.log(
        "🎙️ Incoming voice queued:",
        voice.sender
      );

      setQueue((previous) => {
        if (previous.length >= MAX_QUEUE_SIZE) {
          return previous;
        }

        return [...previous, voice];
      });
    }

    socket.on("chat-message", receive);

    return () => {
      socket.off("chat-message", receive);
    };
  }, [
    active,
    roomCode,
    currentUserId,
  ]);

  // ==========================================
  // NEXT MESSAGE
  // ==========================================

  const handleComplete = useCallback(
    (voiceId: string) => {
      setQueue((previous) =>
        previous.filter(
          (message) =>
            message.voiceId !== voiceId
        )
      );
    },
    []
  );

  if (!active || queue.length === 0) {
    return null;
  }

  const current = queue[0];

  return (
    <PlayIncomingVoice
      key={current.voiceId}
      message={current}
      roomCode={roomCode}
      paused={paused}
      onComplete={handleComplete}
    />
  );
}