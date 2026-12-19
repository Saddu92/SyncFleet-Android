import { View, Text } from "react-native";
import { Marker } from "react-native-maps";

import { GPS_STALE_MS } from "./map.config";
import { styles } from "./map.styles";

import type {
  MemberLocation,
  LeadershipState,
} from "./map.types";
import { formatLastSeen } from "./lastSeen";

import { memo } from "react";
// ==========================================
// DETERMINE MEMBER MARKER APPEARANCE
// ==========================================

export function getMemberBadge(
  member: MemberLocation,
  now: number,
  leadership: LeadershipState | null,
  sosUsers: Record<string, boolean>,
  checkedAt: Record<string, number>
) {
  const id = member.userId ?? "";

  const fresh =
    now - member.receivedAt <= GPS_STALE_MS;
// ==========================================
// DISCONNECTED MEMBER
// ==========================================

if (member.isDisconnected) {
  const lastSeen = formatLastSeen(
    member.lastSeen ?? member.receivedAt,
    now
  );

  return {
    color: "#64748B",

    glyph: sosUsers[id] ? "SOS" : "×",

    label: sosUsers[id]
      ? "SOS · Disconnected · " + lastSeen
      : "Disconnected · " + lastSeen,

    z: sosUsers[id] ? 95 : 20,
  };
}

  // Priority 1 — SOS
  if (sosUsers[id]) {
    return {
      color: "#DC2626",
      glyph: "SOS",
      label: fresh ? "SOS" : "SOS · Last position",
      z: 90,
    };
  }

  // Priority 2 — Stale GPS
  if (!fresh) {
    return {
      color: "#64748B",
      glyph: "?",
      label: "Last position",
      z: 10,
    };
  }

  // Priority 3 — Active leader
  if (
    leadership?.leaderId === id &&
    (
      leadership.phase === "ACTIVE" ||
      leadership.phase === "STABILIZING"
    )
  ) {
    return {
      color: "#7C3AED",
      glyph: leadership.isTemporary ? "T" : "♛",
      label: leadership.isTemporary
        ? "Temporary leader"
        : "Trip leader",
      z: 70,
    };
  }

  // Priority 4 — Pending geofence evaluation
  if (
    leadership?.phase !== "ACTIVE" ||
    now - (checkedAt[id] ?? 0) > GPS_STALE_MS
  ) {
    return {
      color: "#64748B",
      glyph: "·",
      label: "Fence status pending",
      z: 15,
    };
  }

  // Priority 5 — Outside geofence
  if (member.isOutside) {
    return {
      color: "#FACC15",
      glyph: "!",
      label: "Outside geofence",
      z: 80,
    };
  }

  // Normal member
  return {
    color: "#059669",
    glyph:
      member.username.slice(0, 1).toUpperCase() || "•",
    label: "Inside geofence",
    z: 30,
  };
}

export type Badge = ReturnType<typeof getMemberBadge>;

// ==========================================
// MEMBER MARKER COMPONENT
// ==========================================

type Props = {
  member: MemberLocation;
  badge: Badge;
};

function MemberMarkerComponent({
  member,
  badge,
}: Props) {
  return (
    <Marker
    identifier={"trip-member:" + member.socketId}
     key={member.socketId + badge.color + badge.glyph}
      coordinate={{
        latitude: member.coords.lat,
        longitude: member.coords.lng,
      }}
      title={member.username}
      description={badge.label}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={badge.z}
      tracksViewChanges={false}
    >
      <View
        collapsable={false}
        style={[
          styles.memberMarker,
          {
            backgroundColor: badge.color,
          },
        ]}
      >
        <Text
          style={{
            color:
              badge.glyph === "!"
                ? "#422006"
                : "#FFFFFF",
            fontSize: badge.glyph === "SOS" ? 12 : 21,
            fontWeight: "900",
          }}
        >
          {badge.glyph}
        </Text>
      </View>
    </Marker>
  );
}

// ==========================================
// SHALLOW OBJECT COMPARISON
// ==========================================

function sameFields<T extends object>(
  previous: T,
  next: T
): boolean {
  if (previous === next) {
    return true;
  }

  const keys = Object.keys(
    previous
  ) as Array<keyof T>;

  if (
    keys.length !== Object.keys(next).length
  ) {
    return false;
  }

  return keys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(
        next,
        key
      ) &&
      Object.is(
        previous[key],
        next[key]
      )
  );
}

// ==========================================
// OPTIMIZED MEMBER MARKER
// ==========================================

export const MemberMarker = memo(
  MemberMarkerComponent,

  (previous, next) => {
    return (
      sameFields(
        previous.member,
        next.member
      ) &&

      sameFields(
        previous.badge,
        next.badge
      )
    );
  }
);