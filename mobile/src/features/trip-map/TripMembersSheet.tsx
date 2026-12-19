import { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Switch,
  ActivityIndicator,
  ScrollView,
  PanResponder,
  StyleSheet,
  BackHandler,
  AccessibilityInfo,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { socket } from "../../services/socket";
import {
  calculateDistance,
  formatDuration,
  formatDistance,
  getArrivalTime,
  type NavigationProgress,
} from "../../services/navigation";
import type { GPSLocation } from "../../services/location";
import {
  MIN_RADIUS,
  MAX_RADIUS,
  RADIUS_STEP,
  GPS_STALE_MS,
} from "./map.config";
import type { TripSession } from "./useTripSocket";
import type { RoomMember, MemberLocation } from "./map.types";

type Props = {
  session: TripSession;
  fix: GPSLocation | null;
  progress: NavigationProgress | null;
  status: string;
  dark: boolean;
  onClose: () => void;
  memberStyle: (m: MemberLocation) => { label: string };
  focusMemberOnMap: (m: RoomMember) => void;
  backgroundEnabled: boolean;
  trackingBusy: boolean;
  onToggleBackground: (enabled: boolean) => void;
  lowBatteryUsers?: Readonly<Record<string, boolean>>;
  selectedId: string | null;

onAll: () => void;

onGroup: () => void;

mapLoaded: boolean;
};

const colors = ["#D8C7FF", "#BEE1FF", "#FACBE6", "#AAE8D8", "#FFE0AF"];

function SOSBadge() {
  const [dim, setDim] = useState(false);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    function start(reduced: boolean) {
      clearInterval(timer);
      if (!active) return;
      setDim(false);
      if (!reduced) timer = setInterval(() => setDim((v) => !v), 800);
    }
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(start)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      start,
    );
    return () => {
      active = false;
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return (
    <Text
      style={{
        opacity: dim ? 0.72 : 1,
        color: "white",
        backgroundColor: "#B91C1C",
        fontWeight: "900",
        padding: 5,
        borderRadius: 6,
      }}
    >
      SOS
    </Text>
  );
}

export function TripMembersSheet({
  session,
  fix,
  progress,
  status,
  dark,
  onClose,

  selectedId,
  onAll,
  onGroup,
  mapLoaded,

  memberStyle,
  focusMemberOnMap,
  backgroundEnabled,
  trackingBusy,
  onToggleBackground,
  lowBatteryUsers,
}: Props) {
  const {
    roomMembers,
    memberLocations,
    leadership,
    geofence,
    canAdjustGeofence,
    showGeofenceControls,
    setShowGeofenceControls,
    changeRadius,
    radiusUpdating,
    mineOutside,
    sosUsers,
    onlineCount,
    currentUserId,
    socketConnected,
    roomJoined,
  } = session;
  const { bottom, top } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const fg = dark ? "#F5F9FF" : "#101828";
  const muted = dark ? "#BDD0DF" : "#475569";
  const good = dark ? "#79EDCA" : "#006548";
  const warn = dark ? "#FFD16C" : "#914700";
  const danger = dark ? "#FDA4AF" : "#B91C1C";
  const border = dark ? "#35485F" : "#DFE7EE";
  const connected = socketConnected && roomJoined;
  const battery =
    lowBatteryUsers ??
    (session as TripSession & { lowBatteryUsers?: Record<string, boolean> })
      .lowBatteryUsers;
  const now = Date.now();
  const rows = Object.values(roomMembers);
  const self = (m: RoomMember) =>
    m.socketId === socket.id ||
    Boolean(currentUserId && m.userId === currentUserId);
  const leader = (m: RoomMember) =>
    Boolean(m.userId && m.userId === leadership?.leaderId);
  const sos = (m: RoomMember) => Boolean(sosUsers[m.userId ?? ""]);
  const rank = (m: RoomMember) =>
    sos(m) ? 0 : leader(m) ? 1 : self(m) ? 2 : m.online ? 3 : 4;
  rows.sort((a, b) => rank(a) - rank(b));
  const phase = leadership?.phase;
  const info = !connected
    ? "Reconnecting to trip…"
    : phase === "RECONNECTING"
      ? "Waiting for leader to reconnect"
      : phase === "STABILIZING"
        ? "Updating geofence…"
        : phase === "PAUSED"
          ? "Waiting for leader GPS"
          : null;
  const expanded = canAdjustGeofence && showGeofenceControls && !!geofence;
  const drag = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          g.dy > 8 && g.dy > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 42 || g.vy > 0.65) onClose();
        },
      }),
    [onClose],
  );
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  const selected = rows.find(
  (member) =>
    member.socketId === selectedId
);
  const maxHeight = Math.min(
    height * 0.63,
    Math.max(160, height - top - bottom - 175),
  );
  return (
    <View
      style={[
        s.sheet,
        {
          backgroundColor: dark ? "#142438" : "white",
          maxHeight,
          paddingBottom: bottom + 6,
        },
      ]}
    >
      <View {...drag.panHandlers}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close trip members"
          onPress={onClose}
          style={s.header}
        >
          <View style={s.handle} />
          <View style={s.line}>
            <Text
              style={{ flex: 1, color: fg, fontSize: 21, fontWeight: "800" }}
            >
             {selected
  ? "Member details"
  : "Trip members"}
            </Text>
            <View
              style={[
                s.dot,
                { backgroundColor: connected ? "#16A34A" : "#94A3B8" },
              ]}
            />
            <Text style={{ color: fg, fontWeight: "600" }}>
              {connected ? onlineCount + " online" : "Offline"}
            </Text>
          </View>
          <Text
            style={{ color: fg, fontWeight: "600", fontSize: 15, marginTop: 7 }}
          >
            {progress ? (
              <>
                <Text style={{ color: good, fontWeight: "900", fontSize: 17 }}>
                  {formatDuration(progress.remainingDuration)}
                </Text>
                {"  ·  " +
                  formatDistance(progress.remainingDistance) +
                  "  ·  " +
                  getArrivalTime(progress.remainingDuration)}
              </>
            ) : (
              status || "Waiting for GPS"
            )}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        style={{ flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16 }}
        showsVerticalScrollIndicator
      >
        {!selected && (
  <Pressable
    disabled={!mapLoaded}

    accessibilityRole="button"

    onPress={onGroup}

    style={({ pressed }) => ({
      flexDirection: "row",

      justifyContent: "center",

      alignItems: "center",

      gap: 8,

      backgroundColor: dark
        ? "#193F43"
        : "#E1F7ED",

      borderRadius: 14,

      minHeight: 46,

      marginBottom: 10,

      opacity: !mapLoaded
        ? 0.5
        : pressed
          ? 0.7
          : 1,
    })}
  >
    <Ionicons
      name="map-outline"
      size={20}
      color={good}
    />

    <Text
      style={{
        color: good,
        fontWeight: "800",
        fontSize: 15,
      }}
    >
      Show group on map
    </Text>
  </Pressable>
)}
{!selected && (
  <>
        {info && (
          <Text style={{ color: warn, fontWeight: "600", marginBottom: 8 }}>
            {info}
          </Text>
        )}
        <View
          style={{
            backgroundColor: dark ? "#193F43" : "#E1F7ED",
            borderRadius: 14,
            paddingHorizontal: 12,
          }}
        >
          <View style={[s.line, { minHeight: 48 }]}>
            <Ionicons name="radio-button-off-outline" size={20} color={good} />
            <Text style={{ color: fg, fontWeight: "700", flex: 1 }}>
              Geofence ·{" "}
              {geofence ? formatDistance(geofence.radius) : "Pending"}
            </Text>
            {canAdjustGeofence && geofence && (
              <Pressable
                disabled={!connected}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setShowGeofenceControls((v) => !v)}
                style={[s.line, { minHeight: 44 }]}
              >
                <Text style={{ color: good, fontWeight: "800" }}>
                  {expanded ? "Done" : "Adjust"}
                </Text>
                <Ionicons
                  name={expanded ? "chevron-up" : "chevron-forward"}
                  size={16}
                  color={good}
                />
              </Pressable>
            )}
          </View>
          {expanded && geofence && (
            <View
              style={[
                s.line,
                { justifyContent: "space-between", paddingBottom: 6 },
              ]}
            >
              {[-1, 0, 1].map((direction) => {
                if (!direction)
                  return radiusUpdating ? (
                    <ActivityIndicator key="busy" color={good} />
                  ) : (
                    <Text key="radius" style={{ color: fg, fontWeight: "700" }}>
                      {geofence.radius} m
                    </Text>
                  );
                const disabled =
                  !connected ||
                  radiusUpdating ||
                  (direction < 0
                    ? geofence.radius <= MIN_RADIUS
                    : geofence.radius >= MAX_RADIUS);
                return (
                  <Pressable
                    key={direction}
                    disabled={disabled}
                    accessibilityRole="button"
                    accessibilityLabel={
                      direction < 0 ? "Decrease radius" : "Increase radius"
                    }
                    style={[s.step, { opacity: disabled ? 0.35 : 1 }]}
                    onPress={() => changeRadius(direction * RADIUS_STEP)}
                  >
                    <Ionicons
                      name={direction < 0 ? "remove" : "add"}
                      color="white"
                      size={22}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
        {mineOutside && (
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: warn, marginTop: 8, fontWeight: "700" }}
          >
            You are outside the group geofence
          </Text>
        )}
          </>
)}
{(selected ? [selected] : rows).map((m) => {
          const me = self(m),
            lead = leader(m),
            alarm = sos(m);
          const loc = memberLocations[m.socketId];
          const badge = loc ? memberStyle(loc) : null;
          const online = connected && m.online;
          const point = me
            ? fix
            : loc
              ? { latitude: loc.coords.lat, longitude: loc.coords.lng }
              : null;
          const fresh =
            online &&
            !!point &&
            (me || (!!loc && now - loc.receivedAt <= GPS_STALE_MS));
          const outside = me
            ? mineOutside
            : fresh &&
              !!loc?.isOutside &&
              phase === "ACTIVE" &&
              now - (session.checkedAt[m.userId ?? ""] ?? 0) <= GPS_STALE_MS;
          const meters =
            fresh && point && !lead && phase === "ACTIVE" && geofence
              ? calculateDistance(point, {
                  latitude: geofence.lat,
                  longitude: geofence.lng,
                })
              : null;
          const distance =
            meters !== null && Number.isFinite(meters)
              ? formatDistance(meters)
              : "";
          let label = !online
            ? point
              ? "Offline · Last position"
              : "Offline"
            : !point
              ? "Waiting for GPS"
              : !fresh
                ? "Last position"
                : outside
                  ? "Outside fence"
                  : me
                    ? "Sharing location"
                    : lead
                      ? "Leader location"
                      : badge?.label || "Location available";
          if (distance)
            label = outside
              ? label + " · " + distance
              : label === "Inside geofence" || me
                ? distance + " from leader"
                : label + " · " + distance;
          if (alarm) label = fresh ? "SOS active" : "SOS · " + label;
          const name = m.username?.trim() || "Trip member";
          // ==========================================
// INDIVIDUAL MEMBER DETAILS
// ==========================================

if (selected) {
  const known =
    phase === "ACTIVE" &&
    fresh &&
    (
      now -
        (session.checkedAt[
          m.userId ?? ""
        ] ?? 0) <= GPS_STALE_MS
    );

  return (
    <View
      key={m.socketId}
      style={{
        gap: 12,
        paddingVertical: 10,
      }}
    >
      {/* MEMBER PROFILE */}
{!selected && (
      <View style={s.line}>
        <View
          style={[
            s.avatar,
            {
              backgroundColor:
                colors[
                  name.charCodeAt(0) %
                    colors.length
                ],
            },
          ]}
        >
          <Text
            style={{
              fontSize: 18,
              fontWeight: "800",
              color: "#17243B",
            }}
          >
            {Array.from(name)[0].toUpperCase()}
          </Text>
        </View>

        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontWeight: "800",
              color: fg,
              fontSize: 19,
            }}
          >
            {name}
            {me ? " (You)" : ""}
          </Text>

          <Text
            style={{
              color: muted,
              marginTop: 4,
            }}
          >
            {online ? "Online" : "Offline"}

            {lead
              ? leadership?.isTemporary
                ? " · Temporary leader"
                : " · Leader"
              : ""}
          </Text>
        </View>

        {alarm && <SOSBadge />}
      </View>

      )}

      {/* DISTANCE */}

      {!!distance && (
        <View style={s.line}>
          <Ionicons
            name="navigate-outline"
            size={20}
            color={good}
          />

          <Text
            style={{
              color: fg,
              fontSize: 15,
              fontWeight: "600",
            }}
          >
            {distance} from leader
          </Text>
        </View>
      )}

      {/* GEOFENCE STATUS */}

      <View style={s.line}>
        <Ionicons
          name={
            outside
              ? "warning-outline"
              : "location-outline"
          }
          size={20}
          color={outside ? warn : good}
        />

        <Text
          style={{
            color: outside ? warn : muted,
            fontWeight: "600",
          }}
        >
          {!point
            ? "Waiting for GPS"
            : !fresh
              ? "Last known position"
              : lead
                ? "Group leader"
                : outside
                  ? "Outside geofence"
                  : known
                    ? "Inside geofence"
                    : "Fence status pending"}
        </Text>
      </View>

      {/* BATTERY WARNING */}

      {online && battery?.[m.socketId] && (
        <View style={s.line}>
          <Ionicons
            name="battery-dead-outline"
            size={22}
            color={danger}
          />

          <Text
            style={{
              color: danger,
              fontWeight: "700",
            }}
          >
            Low battery
          </Text>
        </View>
      )}

      {/* FOCUS MEMBER */}

      <Pressable
        accessibilityRole="button"

        disabled={!point || !mapLoaded}

        onPress={() =>
          focusMemberOnMap(m)
        }

        style={{
          flexDirection: "row",

          alignItems: "center",

          justifyContent: "center",

          gap: 8,

          minHeight: 48,

          backgroundColor: "#047857",

          borderRadius: 14,

          opacity:
            point && mapLoaded ? 1 : 0.45,
        }}
      >
        <Ionicons
          name="locate-outline"
          size={21}
          color="#FFFFFF"
        />

        <Text
          style={{
            color: "#FFFFFF",
            fontWeight: "800",
            fontSize: 15,
          }}
        >
          Focus on map
        </Text>
      </Pressable>

      {/* BACK TO MEMBERS */}

      <Pressable
        accessibilityRole="button"

        onPress={onAll}

        style={{
          flexDirection: "row",

          alignItems: "center",

          justifyContent: "center",

          gap: 8,

          minHeight: 46,

          backgroundColor: dark
            ? "#193F43"
            : "#E1F7ED",

          borderRadius: 14,
        }}
      >
        <Ionicons
          name="people"
          size={20}
          color={good}
        />

        <Text
          style={{
            color: good,
            fontWeight: "800",
            fontSize: 15,
          }}
        >
          All members
        </Text>
      </Pressable>
    </View>
  );
}
          return (
            <Pressable
              key={m.socketId}
              accessibilityRole="button"
              accessibilityHint={
                point ? "Focus on map" : "Location unavailable"
              }
              disabled={!point}
              onPress={() => focusMemberOnMap(m)}
              style={({ pressed }) => [
                s.line,
                s.member,
                {
                  borderBottomColor: border,
                  backgroundColor: alarm
                    ? dark
                      ? "#4A202C"
                      : "#FFF1F2"
                    : "transparent",
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
            >
              <View
                style={[
                  s.avatar,
                  {
                    backgroundColor: colors[name.charCodeAt(0) % colors.length],
                  },
                ]}
              >
                <Text
                  style={{ fontSize: 18, fontWeight: "800", color: "#17243B" }}
                >
                  {Array.from(name)[0].toUpperCase()}
                </Text>
                <View
                  style={[
                    s.dot,
                    s.presence,
                    { backgroundColor: online ? "#16A34A" : "#94A3B8" },
                  ]}
                />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={[s.line, { flexWrap: "wrap", gap: 4 }]}>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: fg,
                      fontWeight: "800",
                      fontSize: 16,
                      flexShrink: 1,
                    }}
                  >
                    {name}
                    {me ? " (You)" : ""}
                  </Text>
                  {lead && phase !== "RECONNECTING" && (
                    <Text style={s.leader}>
                      {leadership?.isTemporary ? "♛ Temp leader" : "♛ Leader"}
                    </Text>
                  )}
                </View>
                <Text
                  style={{
                    color: alarm ? danger : outside ? warn : muted,
                    fontSize: 13,
                  }}
                >
                  {outside && !alarm ? "⚠ " : ""}
                  {label}
                </Text>
              </View>
              {alarm && <SOSBadge />}
              {online && battery?.[m.socketId] && (
                <Ionicons
                  accessibilityLabel="Low battery"
                  name="battery-dead-outline"
                  size={21}
                  color={danger}
                />
              )}
              <Ionicons
                name="locate-outline"
                size={23}
                color={point ? fg : muted}
                style={{ opacity: point ? 1 : 0.35 }}
              />
            </Pressable>
          );
        })}
        {!rows.length && (
          <Text style={{ color: muted, paddingVertical: 16 }}>
            Waiting for members…
          </Text>
        )}
        <View style={[s.line, { minHeight: 58 }]}>
          <Ionicons name="navigate-outline" size={20} color={fg} />
          <Text style={{ color: fg, flex: 1, fontWeight: "600" }}>
            Background tracking
          </Text>
          {trackingBusy && <ActivityIndicator size="small" color={good} />}
          <Switch
            accessibilityLabel="Background tracking"
            value={backgroundEnabled}
            disabled={trackingBusy}
            onValueChange={onToggleBackground}
            trackColor={{ false: "#8493A6", true: "#059669" }}
            thumbColor="#FFFFFF"
          />
        </View>
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 15,
    elevation: 12,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: "hidden",
  },
  line: { flexDirection: "row", alignItems: "center", gap: 9 },
  header: { paddingHorizontal: 18, paddingVertical: 12 },
  handle: {
    width: 48,
    height: 5,
    borderRadius: 4,
    backgroundColor: "#98A6B5",
    alignSelf: "center",
    marginBottom: 12,
  },
  dot: { width: 9, height: 9, borderRadius: 6 },
  member: {
    minHeight: 68,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    height: 40,
    width: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  presence: {
    position: "absolute",
    bottom: 0,
    right: 0,
    height: 12,
    width: 12,
    borderWidth: 1.5,
    borderColor: "white",
  },
  leader: {
    fontSize: 11,
    fontWeight: "800",
    color: "#734409",
    backgroundColor: "#FFDF90",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  step: {
    height: 44,
    width: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#047857",
  },
});
