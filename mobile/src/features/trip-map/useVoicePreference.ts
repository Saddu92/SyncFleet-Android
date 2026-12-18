import {
  useEffect,
  useState,
  useRef,
} from "react";

import * as SecureStore from "expo-secure-store";

import { Alert } from "react-native";

const STORAGE_KEY = "syncfleet_auto_voice";

export function useVoicePreference() {
  const [autoVoice, setAutoVoice] =
    useState(false);

  const [ready, setReady] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const savingRef = useRef(false);

  // ==========================================
  // LOAD SAVED PREFERENCE
  // ==========================================

  useEffect(() => {
    let mounted = true;

    async function loadPreference() {
      try {
        const value =
          await SecureStore.getItemAsync(
            STORAGE_KEY
          );

        if (mounted) {
          setAutoVoice(value === "true");
        }
      } catch (error) {
        console.error(
          "Voice preference loading failed:",
          error
        );
      } finally {
        if (mounted) {
          setReady(true);
        }
      }
    }

    void loadPreference();

    return () => {
      mounted = false;
    };
  }, []);

  // ==========================================
  // SAVE PREFERENCE
  // ==========================================

  async function toggleAutoVoice(
    enabled: boolean
  ) {
    if (!ready || savingRef.current) return;

    savingRef.current = true;
    setSaving(true);

    // Stop immediately when disabled

    if (!enabled) {
      setAutoVoice(false);
    }

    try {
      await SecureStore.setItemAsync(
        STORAGE_KEY,
        String(enabled)
      );

      setAutoVoice(enabled);

      console.log(
        "🔊 Automatic voice playback:",
        enabled ? "ON" : "OFF"
      );
    } catch (error) {
      console.error(
        "Preference save failed:",
        error
      );

      Alert.alert(
        "Settings",
        "Could not save your voice preference."
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return {
    autoVoice,
    toggleAutoVoice,
    ready,
    saving,
  };
}