import {
  View,
  Pressable,
  Text,
  ActivityIndicator,
  ScrollView,
    Switch,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  MIN_RADIUS,
  MAX_RADIUS,
  RADIUS_STEP,
} from "./map.config";

import { styles } from "./map.styles";

import type {
  MemberLocation,
  RoomMember,
} from "./map.types";

import type { GPSLocation } from "../../services/location";

import { socket } from "../../services/socket";

import type { TripSession } from "./useTripSocket";
import type { Badge } from "./MemberMarker";

type Props = {
  session: TripSession;
  fix: GPSLocation | null;
  memberStyle: (member: MemberLocation) => Badge;
  focusMemberOnMap: (member: RoomMember) => void;
  backgroundEnabled: boolean;

onToggleBackground: (
  enabled: boolean
) => Promise<void>;

trackingBusy: boolean;
};

export function MembersPanel({
  session,
  fix,
  memberStyle,
  focusMemberOnMap,

  backgroundEnabled,
  onToggleBackground,
  trackingBusy,
}: Props) {
  const insets = useSafeAreaInsets();

  const {
    roomMembers,
    memberLocations,
    leadership,
    isCurrentLeader,
    isTemporaryLeader,
    canAdjustGeofence,
    geofence,
    showGeofenceControls,
    setShowGeofenceControls,
    sosUsers,
    mineOutside,
    changeRadius,
    radiusUpdating,
    onlineCount,
  } = session;

  return (
    <View
      style={[
        styles.membersPanel,
        {
          bottom: insets.bottom + 135,
        },
      ]}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text style={styles.membersTitle}>
          Trip Members ({onlineCount})
        </Text>

        {/* BACKGROUND LOCATION TRACKING */}

<View
  style={{
    flexDirection: "row",
    alignItems: "center",

    backgroundColor: backgroundEnabled
      ? "#ECFDF5"
      : "#F1F5F9",

    padding: 12,

    borderRadius: 14,

    marginTop: 12,
    marginBottom: 14,

    borderWidth: 1,

    borderColor: backgroundEnabled
      ? "#A7F3D0"
      : "#E2E8F0",
  }}
>
  <View style={{ flex: 1 }}>
    <Text
      style={{
        fontSize: 14,
        fontWeight: "800",
        color: "#0F172A",
      }}
    >
      Background Tracking
    </Text>

    <Text
      style={{
        marginTop: 4,
        fontSize: 11,
        lineHeight: 16,

        color: backgroundEnabled
          ? "#047857"
          : "#64748B",
      }}
    >
      {trackingBusy
        ? "Updating GPS service..."
        : backgroundEnabled
          ? "Tracking enabled while screen is locked"
          : "Enable tracking when minimized"}
    </Text>
  </View>

  <Switch
    value={backgroundEnabled}

    disabled={
      trackingBusy ||
      (!backgroundEnabled &&
        !session.roomJoined)
    }

    onValueChange={(value) => {
      void onToggleBackground(value);
    }}

    trackColor={{
      false: "#CBD5E1",
      true: "#86EFAC",
    }}

    thumbColor={
      backgroundEnabled
        ? "#047857"
        : "#FFFFFF"
    }
  />
</View>

        {/* Leadership status */}

        {leadership && (
          <View
            style={[
              styles.roleCard,
              {
                backgroundColor:
                  leadership.phase === "ACTIVE"
                    ? "#DCFCE7"
                    : "#FEF3C7",
              },
            ]}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: "700",
                color:
                  leadership.phase === "ACTIVE"
                    ? "#166534"
                    : "#92400E",
              }}
            >
              {leadership.phase === "RECONNECTING"
                ? "⏳ Waiting for leader to reconnect"
                : leadership.phase === "PAUSED"
                  ? "📡 Waiting for leader GPS"
                  : leadership.phase === "STABILIZING"
                    ? "🔄 Updating geofence"
                    : isTemporaryLeader
                      ? "🛡️ You are the temporary leader"
                      : isCurrentLeader
                        ? "👑 You are the trip leader"
                        : "Group tracking active"}
            </Text>
          </View>
        )}

        {/* Geofence radius */}

        {geofence && (
          <Text style={styles.fenceText}>
            Geofence ·{" "}
            {geofence.radius >= 1000
              ? Number(
                  (geofence.radius / 1000).toFixed(2)
                ) + " km"
              : Math.round(geofence.radius) + " m"}
          </Text>
        )}

        {/* Personal geofence warning */}

        {mineOutside && (
          <View style={styles.outsideCard}>
            <Text
              style={{
                color: "#92400E",
                fontWeight: "700",
              }}
            >
              ⚠ You are outside the group geofence
            </Text>
          </View>
        )}

        {/* Leader-only controls */}

        {canAdjustGeofence && (
          <View
            style={{
              alignItems: "flex-start",
              marginBottom: 12,
            }}
          >
            <Pressable
              style={styles.fenceButton}
              onPress={() =>
                setShowGeofenceControls(
                  (visible) => !visible
                )
              }
            >
              <Text style={styles.whiteText}>
                Adjust fence
              </Text>
            </Pressable>

            {showGeofenceControls && geofence && (
              <View style={styles.radiusAdjuster}>
                {/* Decrease radius */}

                <Pressable
                  disabled={
                    radiusUpdating ||
                    geofence.radius <= MIN_RADIUS
                  }
                  style={[
                    styles.radiusButton,
                    {
                      opacity:
                        radiusUpdating ||
                        geofence.radius <= MIN_RADIUS
                          ? 0.4
                          : 1,
                    },
                  ]}
                  onPress={() =>
                    changeRadius(-RADIUS_STEP)
                  }
                >
                  <Text style={styles.radiusSymbol}>
                    −
                  </Text>
                </Pressable>

                {/* Current radius */}

                <View style={styles.radiusValueBox}>
                  {radiusUpdating ? (
                    <ActivityIndicator
                      size="small"
                      color="#7C3AED"
                    />
                  ) : (
                    <Text style={styles.radiusText}>
                      {geofence.radius} m
                    </Text>
                  )}
                </View>

                {/* Increase radius */}

                <Pressable
                  disabled={
                    radiusUpdating ||
                    geofence.radius >= MAX_RADIUS
                  }
                  style={[
                    styles.radiusButton,
                    {
                      opacity:
                        radiusUpdating ||
                        geofence.radius >= MAX_RADIUS
                          ? 0.4
                          : 1,
                    },
                  ]}
                  onPress={() =>
                    changeRadius(RADIUS_STEP)
                  }
                >
                  <Text style={styles.radiusSymbol}>
                    +
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

        {/* Members list */}

        {Object.values(roomMembers)
          .sort(
            (a, b) =>
              Number(
                b.userId === leadership?.leaderId
              ) -
              Number(
                a.userId === leadership?.leaderId
              )
          )
          .map((member) => {
            const self =
              member.socketId === socket.id;

            const location =
              memberLocations[member.socketId];

            const leader =
              member.userId &&
              member.userId === leadership?.leaderId;

            const badge = location
              ? memberStyle(location)
              : null;

            const isSOS =
              sosUsers[member.userId ?? ""];

            const label = isSOS
              ? "SOS"
              : self
                ? mineOutside
                  ? "Outside"
                  : fix
                    ? "You"
                    : "Waiting for GPS"
                : badge?.label || "Waiting for GPS";

            return (
              <Pressable
                key={member.socketId}
                style={styles.memberRow}
                onPress={() =>
                  focusMemberOnMap(member)
                }
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>
                    {member.username}
                    {self ? " (You)" : ""}
                  </Text>

                  {leader &&
                    leadership?.phase !==
                      "RECONNECTING" && (
                      <Text style={styles.leaderBadge}>
                        {leadership?.isTemporary
                          ? "TEMPORARY LEADER"
                          : "TRIP LEADER"}
                      </Text>
                    )}
                </View>

                <View style={styles.statusContainer}>
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: isSOS
                          ? "#DC2626"
                          : self
                            ? mineOutside
                              ? "#EAB308"
                              : "#2563EB"
                            : badge?.color ||
                              "#94A3B8",
                      },
                    ]}
                  />

                  <Text style={styles.statusText}>
                    {label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
      </ScrollView>
    </View>
  );
}