import { View, Text, Pressable } from "react-native";
import {
  type NavigationProgress,
  formatDistance,
  formatDuration,
  getArrivalTime,
} from "../../services/navigation";
import type { GPSLocation } from "../../services/location";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Props = {
  fix: GPSLocation | null;
  progress: NavigationProgress | null;
  status: string;
  socketConnected: boolean;
  roomJoined: boolean;
  mineOutside: boolean;
  otherCount: number;
  mapLoaded: boolean;
  follow: boolean;
  onToggle: () => void;
  onMembers: () => void;

onlineCount: number;
};
import { useEffect, useState, useMemo } from "react";
import {
  AppState,
  PanResponder,
  StyleSheet,
  AccessibilityInfo,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { Ionicons } from "@expo/vector-icons";

type Mode = "Auto" | "Light" | "Dark";
type Panel = "compact" | "expanded" | "hidden";
const key = "syncfleet.map.mode";
const modes: Mode[] = ["Auto", "Light", "Dark"];
const night = () => {
  const h = new Date().getHours();
  return h >= 19 || h < 6;
};
const darkMap = [
  { elementType: "geometry", stylers: [{ color: "#19293c" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#b8c9d9" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#152135" }] },
  {
    featureType: "road",
    elementType: "geometry.fill",
    stylers: [{ color: "#40556c" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#213348" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.fill",
    stylers: [{ color: "#61738b" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#09203c" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#163d38" }],
  },
];
const lightMap: typeof darkMap = [
  {
    elementType: "geometry",
    stylers: [{ color: "#F5F5F5" }],
  },
  {
    elementType: "labels.text.fill",
    stylers: [{ color: "#374151" }],
  },
  {
    elementType: "labels.text.stroke",
    stylers: [{ color: "#FFFFFF" }],
  },
  {
    featureType: "road",
    elementType: "geometry.fill",
    stylers: [{ color: "#FFFFFF" }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: "#D1D5DB" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.fill",
    stylers: [{ color: "#FDE68A" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#A5D8FF" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#C8E6C9" }],
  },
  {
    featureType: "landscape.natural",
    elementType: "geometry",
    stylers: [{ color: "#E2F0D9" }],
  },
];
let writes = Promise.resolve();
export function useTripMapUI() {
  const [mode, setMode] = useState<Mode>("Auto");
  const [panel, setPanel] = useState<Panel>("compact");
  const [isNight, update] = useState(night);
  const [saveError, fail] = useState(false);
  const [changed, mark] = useState(false);
  useEffect(() => {
    if (changed) return;
    let alive = true;
    void writes
      .then(() => SecureStore.getItemAsync(key))
      .then((value) => {
        if (
          alive &&
          (value === "Light" || value === "Dark" || value === "Auto")
        )
          setMode(value);
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [changed]);
  useEffect(() => {
    if (mode !== "Auto") return;
    function sync() {
      update(night());
    }
    sync();
    const timer = setInterval(sync, 60000);
    const sub = AppState.addEventListener("change", sync);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [mode]);
  function choose(value: Mode) {
    mark(true);
    setMode(value);
    fail(false);
    writes = writes
      .then(() => SecureStore.setItemAsync(key, value))
      .catch(() => fail(true));
  }
  const dark = mode === "Dark" || (mode === "Auto" && isNight);
  return {
    mode,
    choose,
    saveError,
    dark,
    mapStyle: dark ? darkMap : lightMap,
    panel,
    setPanel,
    collapse: () => setPanel((old) => (old === "expanded" ? "compact" : old)),
  };
}

export function TripBottomPanel({
  ui,
  fix,
  progress,
  status,
  socketConnected,
  roomJoined,
  mineOutside,
  otherCount,
  mapLoaded,
  follow,
  onToggle,
  onMembers,
onlineCount,
}: Props & { ui: ReturnType<typeof useTripMapUI> }) {
  const { panel, setPanel, dark } = ui;
  const { bottom } = useSafeAreaInsets();
  const [activity, touch] = useState(0);
  const [reader, setReader] = useState(false);
  const expanded = panel === "expanded";
  const hidden = panel === "hidden";
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setReader);
    const sub = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setReader,
    );
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!expanded || reader) return;
    const t = setTimeout(() => setPanel("compact"), 8000);
    return () => clearTimeout(t);
  }, [expanded, activity, reader, setPanel]);
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dy) > 7 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dy) < 18) return;
          setPanel((old) =>
            g.dy < 0
              ? old === "hidden"
                ? "compact"
                : "expanded"
              : old === "expanded"
                ? "compact"
                : "hidden",
          );
        },
      }),
    [setPanel],
  );
  const card = { backgroundColor: dark ? "#132338" : "#fff" };
  const color = dark ? "#f4f8ff" : "#102137";
  const accent = dark ? "#68edc3" : "#00664b";
  const speed = fix?.speed;
  const alert = [
    mineOutside ? "Outside geofence" : "",
    !socketConnected ? "Reconnecting…" : !roomJoined ? "Joining trip…" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const time = progress
    ? formatDuration(progress.remainingDuration)
    : status || "Waiting for GPS";
  const details = progress
    ? formatDistance(progress.remainingDistance) +
      " · " +
      getArrivalTime(progress.remainingDuration)
    : "";
  return (
    <View
      pointerEvents="box-none"
      style={[s.root, { bottom: bottom + 8 }]}
      onTouchStart={() => {
        if (expanded) touch((n) => n + 1);
      }}
    >
      <View pointerEvents="box-none" style={s.row}>
        <View style={[s.badge, card]}>
          <Text style={{ color, fontWeight: "900", fontSize: 19 }}>
            {speed == null || speed < 0 ? "—" : Math.round(speed * 3.6)}
          </Text>
          <Text style={{ color, fontSize: 11 }}>km/h</Text>
        </View>
        {alert ? (
          <Text accessibilityLiveRegion="polite" style={s.warning}>
            {alert}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={follow ? "Overview" : "Recenter"}
          disabled={!mapLoaded}
          onPress={onToggle}
          style={[s.badge, card]}
        >
          <Ionicons
            name={follow ? "map-outline" : "locate-outline"}
            size={23}
            color={color}
          />
        </Pressable>
      </View>
      <View
        {...drag.panHandlers}
        style={[s.sheet, card, hidden && { alignSelf: "center" }]}
      >{/* ETA AND MEMBERS */}

<View style={s.row}>
  <Pressable
    accessibilityRole="button"

    accessibilityLabel={
      hidden
        ? "Show ETA"
        : expanded
          ? "Collapse trip details"
          : "Expand trip details"
    }

    onPress={() =>
      setPanel(
        hidden || expanded
          ? "compact"
          : "expanded"
      )
    }

    style={[
      s.line,
      !hidden && { flex: 1 },
    ]}
  >
    {hidden ? (
      <View
        style={{
          width: 30,
          height: 4,
          borderRadius: 4,
          backgroundColor: "#94A3B8",
        }}
      />
    ) : (
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: accent,
            fontWeight: "800",
            fontSize: expanded ? 24 : 16,
          }}
        >
          {time}

          {!expanded && details ? (
            <Text
              style={{
                color,
                fontSize: 14,
              }}
            >
              {" · " + details}
            </Text>
          ) : null}
        </Text>

        {expanded && details ? (
          <Text
            style={{
              color,
              fontSize: 16,
              marginTop: 4,
            }}
          >
            {details}
          </Text>
        ) : null}
      </View>
    )}

    <Ionicons
      name={
        expanded
          ? "chevron-down"
          : "chevron-up"
      }
      size={20}
      color={color}
    />
  </Pressable>

  {/* MEMBERS BUTTON */}

  <Pressable
    accessibilityRole="button"

    accessibilityLabel={
      `Trip members, ${onlineCount} online`
    }

    onPress={onMembers}

    style={({ pressed }) => ({
      flexDirection: "row",

      alignItems: "center",

      justifyContent: "center",

      gap: 6,

      backgroundColor: dark
        ? "#19433D"
        : "#DDF7EA",

      minHeight: 44,

      minWidth: 58,

      borderRadius: 14,

      paddingHorizontal: 10,

      opacity: pressed ? 0.7 : 1,
    })}
  >
    <Ionicons
      name="people"
      size={21}
      color={accent}
    />

    <Text
      style={{
        color: accent,
        fontSize: 16,
        fontWeight: "800",
      }}
    >
      {socketConnected && roomJoined
        ? onlineCount
        : "–"}
    </Text>
  </Pressable>
</View>
        {expanded ? (
          <View style={{ gap: 9, paddingBottom: 10 }}>
            {socketConnected && roomJoined ? (
              <Text style={{ color }}>
                Connected · {otherCount} {otherCount === 1 ? "other" : "others"}{" "}
                on map
              </Text>
            ) : null}
            <View style={s.row}>
              <Text style={{ color, fontWeight: "700" }}>Map</Text>
              {modes.map((m) => (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityState={{ selected: m === ui.mode }}
                  onPress={() => ui.choose(m)}
                  style={[
                    s.action,
                    {
                      backgroundColor:
                        m === ui.mode
                          ? "#047857"
                          : dark
                            ? "#263950"
                            : "#edf2f6",
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: m === ui.mode ? "white" : color,
                      fontWeight: "700",
                    }}
                  >
                    {m}
                  </Text>
                </Pressable>
              ))}
            </View>
            {ui.saveError ? (
              <Text style={{ color }}>
                Map preference unavailable on this device.
              </Text>
            ) : null}
            <View style={s.row}>
              <Pressable
                disabled={!mapLoaded}
                onPress={onToggle}
                style={[s.action, { backgroundColor: "#047857" }]}
              >
                <Text style={s.white}>{follow ? "Overview" : "Recenter"}</Text>
              </Pressable>
              <Pressable onPress={() => setPanel("hidden")} style={s.action}>
                <Text style={{ color }}>Hide ETA</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  root: { position: "absolute", left: 12, right: 12, gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  badge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
  },
  sheet: { borderRadius: 18, paddingHorizontal: 12, elevation: 6 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingVertical: 8,
  },
  warning: {
    flexShrink: 1,
    color: "#fff",
    backgroundColor: "#9a3412",
    fontWeight: "700",
    padding: 8,
    borderRadius: 12,
    textAlign: "center",
  },
  action: {
    minHeight: 44,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
  },
  white: { color: "white", fontWeight: "700" },
});
