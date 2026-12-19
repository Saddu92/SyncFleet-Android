import { useEffect, useState } from "react";
import {
  Alert,
  Keyboard,
  ScrollView,
  Pressable,
  TextInput,
  Text,
  View,
  StyleSheet,
} from "react-native";
import { Stack, router } from "expo-router";
import axios from "axios";
import { createRoom } from "../services/room";
import LocationActions from "../components/LocationActions";

import { notify, showError } from "../services/toast";

type Place = { lat: number; lon: number; displayName: string };
type Feature = {
  geometry: { coordinates: number[] };
  properties: Record<string, string>;
};
const endpoint =
  process.env.EXPO_PUBLIC_PHOTON_URL || "https://photon.komoot.io/api/";
const cache = new Map<string, Place[]>();
function Field({
  label,
  value,
  pick,
  disabled,
}: {
  label: string;
  value: Place | null;
  pick: (v: Place | null) => void;
  disabled: boolean;
}) {
  const [text, edit] = useState("");
  const [results, show] = useState<Place[]>([]);
  const [feedback, info] = useState("");
  const [retry, again] = useState(0);
  useEffect(() => {
    const q = text.trim();
    if (q.length < 3 || value) return;
    const key = q.toLowerCase();
    const cached = cache.get(key);
    if (cached) {
      show(cached);
      info("");
      return;
    }
    const request = new AbortController();
    const timer = setTimeout(async () => {
      info("Searching…");
      try {
        const { data } = await axios.get<{ features: Feature[] }>(endpoint, {
          params: { q, limit: 6, lang: "en" },
          timeout: 9000,
          signal: request.signal,
        });
        if (request.signal.aborted) return;
        const found: Place[] = [];
        for (const f of data.features) {
          const [lon, lat] = f.geometry.coordinates;
          const p = f.properties;
          const displayName = [
            ...new Set(
              [p.name, p.street, p.district, p.city, p.state, p.country].filter(
                Boolean,
              ),
            ),
          ].join(", ");
          if (
            displayName &&
            Number.isFinite(lat) &&
            Number.isFinite(lon) &&
            !found.some((x) => x.displayName === displayName)
          )
            found.push({ displayName, lat, lon });
        }
        if (cache.size >= 40) cache.clear();
        if (found.length) cache.set(key, found);
        show(found);
        info(found.length ? "" : "No matches. Add a city or landmark.");
      } catch {
        if (!request.signal.aborted) info("Search unavailable. Tap to retry.");
      }
    }, 550);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [text, value, retry]);
  return (
    <View style={s.card}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        editable={!disabled}
        value={text}
        style={s.input}
        placeholder="Search a town, station or landmark"
        placeholderTextColor="#667982"
        onChangeText={(v) => {
          pick(null);
          edit(v);
          show([]);
          info("");
        }}
      />
      <LocationActions
        label={label}
        value={value}
        disabled={disabled}
        onPick={(place) => {
          edit(place.displayName);

          pick(place);

          show([]);

          info("");
        }}
      />
      {value ? <Text style={s.label}>✓ {value.displayName}</Text> : null}
      {!!feedback && (
        <Pressable onPress={() => again((n) => n + 1)}>
          <Text style={s.row}>{feedback}</Text>
        </Pressable>
      )}
      {results.map((p) => (
        <Pressable
          disabled={disabled}
          key={p.displayName}
          onPress={() => {
            edit(p.displayName);
            pick(p);
            show([]);
            info("");
            Keyboard.dismiss();
          }}
        >
          <Text style={s.row}>{p.displayName}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export default function CreateTripScreen() {
  const [from, start] = useState<Place | null>(null),
    [to, end] = useState<Place | null>(null),
    [busy, setBusy] = useState(false);
  async function submit() {
    if (busy) return;

    if (!from || !to) {
      notify.missingFields();
      return;
    }

    if (from.lat === to.lat && from.lon === to.lon) {
      notify.sameLocation();
      return;
    }

    setBusy(true);

    try {
      const name =
        from.displayName.split(",")[0] + " to " + to.displayName.split(",")[0];

      const data = await createRoom(name, from, to);

      const code = data?.room?.code;

      if (!code) {
        throw new Error("Trip code missing.");
      }

      router.replace("/home");

      notify.tripCreated(code);
    } catch (error: any) {
      showError(
        "Could not create trip",
        error.response?.data?.message ||
          "Please check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: "#f3f7f6" }}
      contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 100 }}
    >
      <Stack.Screen options={{ title: "Create trip" }} />
      <Text style={{ fontSize: 27, fontWeight: "800", color: "#123833" }}>
        Where are you going?
      </Text>
      <Text>
        Type at least 3 characters and select each place. Driving directions
        start from your live location.
      </Text>
      <Text style={{ color: "#536968" }}>
        Search text goes to Photon · © OpenStreetMap contributors
      </Text>
      <Field label="Starting point" value={from} pick={start} disabled={busy} />
      <Field label="Destination" value={to} pick={end} disabled={busy} />
      <Pressable
        disabled={!from || !to || busy}
        onPress={submit}
        style={{
          padding: 18,
          borderRadius: 16,
          backgroundColor: from && to && !busy ? "#00664b" : "#647875",
        }}
      >
        <Text
          style={{
            color: "white",
            textAlign: "center",
            fontSize: 17,
            fontWeight: "700",
          }}
        >
          {busy ? "Creating…" : "Create trip"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 16, padding: 15, gap: 8 },
  label: { color: "#00664b", fontWeight: "700" },
  input: {
    backgroundColor: "#eff5f5",
    color: "#153037",
    fontSize: 16,
    borderRadius: 12,
    padding: 14,
  },
  row: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: "#e6eeee",
    color: "#153037",
    fontSize: 15,
  },
});
