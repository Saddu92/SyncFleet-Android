import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Circle,
  Polyline,
  useMap,
} from "@vis.gl/react-google-maps";

import { API_URL } from "../constants/config";
import { api } from "../services/api";
import { socket } from "../services/socket";

import {
  useWebGPS,
  type WebPoint,
} from "../features/trip-map/useWebGPS";

import { useTripSocket } from "../features/trip-map/useTripSocket";

import {
  GPS_STALE_MS,
  MIN_RADIUS,
  MAX_RADIUS,
  RADIUS_STEP,
} from "../features/trip-map/map.config";
import { formatLastSeen } from "../features/trip-map/lastSeen";
import { StationaryPrompt } from "../features/trip-map/StationaryPrompt";

// ==========================================
// GOOGLE MAPS CONFIGURATION
// ==========================================

const GOOGLE_MAPS_API_KEY =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

const DEFAULT_CENTER: WebPoint = {
  lat: 19.076,
  lng: 72.8777,
};

// ==========================================
// MEMBER ICONS
// ==========================================

const icons = {
  self: {
    color: "#2563EB",
    symbol: "▲",
  },

  leader: {
    color: "#7C3AED",
    symbol: "♛",
  },

  temporary: {
    color: "#9333EA",
    symbol: "T",
  },

  normal: {
    color: "#059669",
    symbol: "●",
  },

  outside: {
    color: "#FACC15",
    symbol: "!",
  },

  sos: {
    color: "#DC2626",
    symbol: "SOS",
  },

  stale: {
    color: "#64748B",
    symbol: "?",
  },

  destination: {
    color: "#DC2626",
    symbol: "⚑",
  },

  source: {
    color: "#059669",
    symbol: "S",
  },
};

type MapIcon = {
  color: string;
  symbol: string;
};

// ==========================================
// GOOGLE MAPS CUSTOM MARKER
// ==========================================

function MemberMarker({
  position,
  icon,
  title,
  onClick,
}: {
  position: WebPoint;
  icon: MapIcon;
  title: string;
  onClick?: () => void;
}) {
  const sos = icon.symbol === "SOS";
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!sos) return;
    const timer = setInterval(() => setFlash(value => !value), 550);
    return () => clearInterval(timer);
  }, [sos]);

  return (
    <AdvancedMarker
      position={position}
      title={title}
      anchorLeft="-50%"
      anchorTop="-50%"
      onClick={onClick}
      zIndex={
        icon.symbol === "SOS"
          ? 100
          : icon.symbol === "!"
            ? 90
            : 50
      }
    >
      <div
        style={{
          width: 42,
          height: 42,
          background: sos && flash ? "#FFFFFF" : icon.color,
          outline: sos ? "3px solid #DC2626" : undefined,
          borderRadius: "50%",
          border: "3px solid white",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: sos && flash
            ? "0 0 0 10px #ef444466, 0 0 24px #dc2626"
            : "0px 3px 12px #0005",
          fontWeight: 900,
          fontSize:
            icon.symbol === "SOS" ? 12 : 21,
          color: sos && flash ? "#B91C1C" :
            icon.symbol === "!"
              ? "#422006"
              : "#FFFFFF",
          cursor: "pointer",
          boxSizing: "border-box",
        }}
      >
        {icon.symbol}
      </div>
    </AdvancedMarker>
  );
}

// ==========================================
// GOOGLE MAP CAMERA
// ==========================================

function MapCamera({
  target,
  follow,
  location,
}: {
  target: WebPoint | null;
  follow: boolean;
  location: WebPoint | null;
}) {
  const map = useMap();

  const lat = location?.lat;
  const lng = location?.lng;

  useEffect(() => {
    if (!map || !target || follow) return;

    map.panTo(target);
    map.setZoom(15);
    map.setTilt(0);
    map.setHeading(0);
  }, [map, target, follow]);

  useEffect(() => {
    if (
      !map ||
      !follow ||
      lat == null ||
      lng == null
    ) {
      return;
    }

    map.panTo({
      lat,
      lng,
    });

    map.setZoom(17);
  }, [map, follow, lat, lng]);

  return null;
}

// ==========================================
// REUSABLE BUTTON
// ==========================================

type ButtonProps = {
  title: string;
  color?: string;
  disabled?: boolean;
  onClick: () => void;
};

function ActionButton({
  title,
  color = "#2563EB",
  disabled = false,
  onClick,
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        backgroundColor: color,
        color: "#FFFFFF",
        padding: "11px 15px",
        borderRadius: 10,
        border: "none",
        fontSize: 13,
        fontWeight: 700,
        cursor: disabled
          ? "not-allowed"
          : "pointer",
        opacity: disabled ? 0.45 : 1,
        transition: "opacity 0.2s",
      }}
    >
      {title}
    </button>
  );
}

// ==========================================
// REUSABLE CARD
// ==========================================

function Card({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div
      style={{
        padding: 14,
        background: "#FFFFFF",
        borderRadius: 14,
        border: "1px solid #E2E8F0",
        marginBottom: 12,
      }}
    >
      {children}
    </div>
  );
}

// ==========================================
// GOOGLE MAPS PROVIDER
// ==========================================

export default function TripGoogleMap({
  code,
}: {
  code: string;
}) {
  const [mapError, setMapError] =
    useState("");

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div
        style={{
          padding: 30,
          background: "#FEF2F2",
          color: "#991B1B",
          fontFamily: "Arial",
        }}
      >
        <h2>Google Maps configuration missing</h2>

        <p>
          Add EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
          to your mobile/.env file.
        </p>
      </div>
    );
  }

  if (mapError) {
    return (
      <div
        style={{
          padding: 25,
          color: "#DC2626",
        }}
      >
        {mapError}
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      onLoad={() => {
        console.log(
          "Google Maps loaded successfully"
        );
      }}
      onError={(error) => {
        console.error(
          "Google Maps failed:",
          error
        );

        setMapError(
          "Unable to load Google Maps. Check API key and browser console."
        );
      }}
    >
      <Dashboard key={code} code={code} />
    </APIProvider>
  );
}

// ==========================================
// MAIN DASHBOARD
// ==========================================

const hazardIcons = { Pothole: "🕳️", Accident: "🚧", Roadblock: "⛔", Traffic: "🚦" };
type ReportKind = keyof typeof hazardIcons;
type RoadReport = { id: string; type: ReportKind; sender: string; lat: number; lng: number; expiresAt: number };

function useRoadReports(code: string, joined: boolean, now: number) {
  const [reports, setReports] = useState<RoadReport[]>([]);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
    setReports([]);
    setFeedback("");
    setBusy(false);
    if (!joined) return;
    function receive(data: { roomCode: string; items: RoadReport[]; now: number }) {
      if (data?.roomCode !== code || !Array.isArray(data.items) || !Number.isFinite(data.now)) return;
      const offset = Date.now() - data.now;
      setReports(data.items.filter(h => h && Object.prototype.hasOwnProperty.call(hazardIcons, h.type) &&
        Number.isFinite(h.lat) && Number.isFinite(h.lng) && Number.isFinite(h.expiresAt)
      ).map(h => ({ ...h, expiresAt: h.expiresAt + offset })));
    }
    socket.on("hazards", receive);
    socket.emit("get-hazards", { roomCode: code });
    return () => { generation.current++; socket.off("hazards", receive); };
  }, [code, joined]);

  function report(type: ReportKind) {
    if (!joined || !socket.connected || busy) return;
    const session = generation.current;
    setBusy(true);
    setFeedback("Sending…");
    socket.volatile.timeout(6000).emit("add-hazard", { roomCode: code, type },
      (err: unknown, ack?: {ok: boolean; error?: string}) => {
        if (session !== generation.current) return;
        setBusy(false);
        setFeedback(!err && ack?.ok ? type + " reported" : ack?.error || "Report unconfirmed. Check your connection.");
      });
  }
  return { reports: reports.filter(h => h.expiresAt > now), report, feedback, busy };
}

function Dashboard({
  code,
}: {
  code: string;
}) {
  // ==========================================
  // LOCAL STATE
  // ==========================================

  const [tripName, setTripName] =
    useState("SyncFleet Trip");

  const [source, setSource] =
    useState<WebPoint | null>(null);

  const [destination, setDestination] =
    useState<WebPoint | null>(null);

  const [route, setRoute] =
    useState<WebPoint[]>([]);

  const [cameraTarget, setCameraTarget] =
    useState<WebPoint | null>(null);

  const [follow, setFollow] = useState(false);

  const [message, setMessage] =
    useState("Loading trip…");

  const [events, setEvents] =
    useState<string[]>([]);

  const [showSimulator, setShowSimulator] =
    useState(true);

  const [showMembers, setShowMembers] =
    useState(true);

  // ==========================================
  // GPS HOOK
  // ==========================================

  const {
    now,
    fix,
    gpsError,
    simulationEnabled,
    distance,
    moving,
    setMoving,
    startSimulation,
    stopSimulation,
    simulateDistance,
  } = useWebGPS();

  // ==========================================
  // SOCKET AND GEOFENCE HOOK
  // ==========================================

  const session = useTripSocket(
    code,
    fix,
    now
  );

  const {
    socketConnected,
    roomJoined,
    currentUserId,
    others,
    onlineCount,
    leadership,
    geofence,
    mineOutside,
    checkedAt,
    sosUsers,
    notices,
    setNotices,
    canAdjustGeofence,
    isCurrentLeader,
    isTemporaryLeader,
    changeRadius,
    radiusUpdating,
    error,
  } = session;

  const joined =
    socketConnected && roomJoined;

  const { reports, report, feedback, busy } = useRoadReports(code, joined, now);

  const mySOS =
    sosUsers[currentUserId ?? ""] === true;

  const radius = geofence?.radius ?? 300;

  const notice = notices[0];

  const myLocation: WebPoint | null = fix
    ? {
        lat: fix.latitude,
        lng: fix.longitude,
      }
    : null;

  // ==========================================
  // LOAD TRIP AND OSRM ROUTE
  // ==========================================

  useEffect(() => {
    let active = true;

    const controller = new AbortController();

    async function loadTrip() {
      try {
        const response = await api.get(
          "/room/" + encodeURIComponent(code),
          {
            signal: controller.signal,
          }
        );

        if (!active) return;

        const data = response.data;

        const trip =
          data.room ??
          data.data?.room ??
          data.data ??
          data;

        setTripName(
          trip.name ||
            trip.roomName ||
            "SyncFleet Trip"
        );

        if (
          trip.source?.lat == null ||
          trip.source?.lon == null
        ) {
          setMessage("Trip source unavailable.");
          return;
        }

        const start = {
          lat: Number(trip.source.lat),
          lng: Number(trip.source.lon),
        };

        if (
          !Number.isFinite(start.lat) ||
          !Number.isFinite(start.lng)
        ) {
          throw new Error(
            "Invalid source coordinates."
          );
        }

        setSource(start);

        setCameraTarget(
          (previous) => previous ?? start
        );

        if (
          trip.destination?.lat == null ||
          trip.destination?.lon == null
        ) {
          setMessage(
            "Trip destination unavailable."
          );

          return;
        }

        const end = {
          lat: Number(trip.destination.lat),
          lng: Number(trip.destination.lon),
        };

        if (
          !Number.isFinite(end.lat) ||
          !Number.isFinite(end.lng)
        ) {
          throw new Error(
            "Invalid destination coordinates."
          );
        }

        setDestination(end);

        const params = new URLSearchParams({
          startLat: String(start.lat),
          startLng: String(start.lng),
          endLat: String(end.lat),
          endLng: String(end.lng),
        });

        const directions = await fetch(
          API_URL +
            "/ors/directions?" +
            params.toString(),
          {
            signal: controller.signal,
          }
        );

        if (!directions.ok) {
          throw new Error(
            "Unable to load route."
          );
        }

        const result = await directions.json();

        const points: WebPoint[] = (
          result.route ?? []
        )
          .map((point: number[]) => ({
            lat: Number(point[0]),
            lng: Number(point[1]),
          }))
          .filter(
            (point: WebPoint) =>
              Number.isFinite(point.lat) &&
              Number.isFinite(point.lng)
          );

        if (active) {
          setRoute(points);
          setMessage("Map ready");
        }
      } catch (err) {
        if (!active) return;

        setMessage(
          err instanceof Error
            ? err.message
            : "Unable to load trip."
        );
      }
    }

    void loadTrip();

    return () => {
      active = false;
      controller.abort();
    };
  }, [code]);

  // ==========================================
  // GEOFENCE TOAST DISMISSAL
  // ==========================================

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => {
      setNotices((previous) =>
        previous[0] === notice
          ? previous.slice(1)
          : previous
      );
    }, 5000);

    return () => clearTimeout(timer);
  }, [notice, setNotices]);

  // ==========================================
  // SOCKET EVENT MONITOR
  // ==========================================

  useEffect(() => {
    if (!__DEV__) return;

    const monitoredEvents = [
      "room-users",
      "user-joined",
      "user-left",
      "geofence-init",
      "geofence-update",
      "geofence-reset",
      "geofence-state-update",
      "leadership-state",
      "anomaly-alert",
      "geofence-error",
      "join-error",
      "user-sos",
      "user-sos-cleared",
    ];

    function addEvent(event: string) {
      const time =
        new Date().toLocaleTimeString();

      setEvents((previous) =>
        [
          time + " · " + event,
          ...previous,
        ].slice(0, 25)
      );
    }

    function logEvent(
      event: string,
      payload: unknown
    ) {
      if (!monitoredEvents.includes(event)) {
        return;
      }

      addEvent(event);

      console.log(
        "[SyncFleet]",
        event,
        payload
      );
    }

    const onConnect = () =>
      addEvent("Connected");

    const onDisconnect = () =>
      addEvent("Disconnected");

    socket.onAny(logEvent);

    socket.on("connect", onConnect);

    socket.on("disconnect", onDisconnect);

    return () => {
      socket.offAny(logEvent);

      socket.off("connect", onConnect);

      socket.off("disconnect", onDisconnect);
    };
  }, []);

  // ==========================================
  // START SIMULATION
  // ==========================================

  function beginSimulation() {
    if (!joined || !geofence) {
      window.alert(
        "Waiting for leader GPS and geofence."
      );

      return;
    }

    const reference = {
      lat: geofence.lat,
      lng: geofence.lng,
    };

    startSimulation(reference);

    setFollow(false);
    setCameraTarget(reference);
  }

  // ==========================================
  // CAMERA CONTROLS
  // ==========================================

  function focusLeader() {
    if (!geofence) return;

    setFollow(false);

    setCameraTarget({
      lat: geofence.lat,
      lng: geofence.lng,
    });
  }

  function focusLocation(point: WebPoint) {
    setFollow(false);

    setCameraTarget({
      lat: point.lat,
      lng: point.lng,
    });
  }

  function focusMyLocation() {
    if (!myLocation) return;

    setFollow(true);
  }

  // ==========================================
  // SOS MANAGEMENT
  // ==========================================

  function toggleSOS() {
    if (!joined || !__DEV__) return;

    if (
      !mySOS &&
      !window.confirm(
        "This will send an SOS to everyone in the test room. Continue?"
      )
    ) {
      return;
    }

    socket.emit(
      mySOS ? "clear-sos" : "manual-sos",
      {
        roomCode: code,
      }
    );
  }

  // ==========================================
  // CURRENT USER MARKER
  // ==========================================

  const currentIcon = mySOS
    ? icons.sos
    : mineOutside
      ? icons.outside
      : isTemporaryLeader
        ? icons.temporary
        : isCurrentLeader
          ? icons.leader
          : icons.self;

  // ==========================================
  // MEMBER STATUS
  // ==========================================

  function getMemberStatus(
    member: (typeof others)[number]
  ) {
    const id = member.userId ?? "";

    // ==========================================
// DISCONNECTED MEMBER
// ==========================================

if (member.isDisconnected) {
  const lastSeen = formatLastSeen(
    member.lastSeen ?? member.receivedAt,
    now
  );

  return {
    icon: {
      color: "#64748B",

      symbol: sosUsers[id] ? "SOS" : "×",
    },

    label: sosUsers[id]
      ? "SOS · Disconnected · " + lastSeen
      : "Disconnected · " + lastSeen,
  };
}

    const stale =
      now - member.receivedAt > GPS_STALE_MS;

    const leader =
      leadership?.leaderId === id;

    const evaluated =
      leadership?.phase === "ACTIVE" &&
      now - (checkedAt[id] ?? 0) <=
        GPS_STALE_MS;

    if (sosUsers[id]) {
      return {
        icon: icons.sos,
        label: "SOS Active",
      };
    }

    if (stale) {
      return {
        icon: icons.stale,
        label: "Last known position",
      };
    }

    if (
      leader &&
      (
        leadership?.phase === "ACTIVE" ||
        leadership?.phase === "STABILIZING"
      )
    ) {
      return {
        icon: leadership.isTemporary
          ? icons.temporary
          : icons.leader,

        label: leadership.isTemporary
          ? "Temporary Leader"
          : "Original Leader",
      };
    }

    if (!evaluated) {
      return {
        icon: icons.stale,
        label: "Checking geofence",
      };
    }

    if (member.isOutside) {
      return {
        icon: icons.outside,
        label: "Outside Geofence",
      };
    }

    return {
      icon: icons.normal,
      label: "Inside Geofence",
    };
  }

  // ==========================================
  // DASHBOARD UI
  // ==========================================

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: 700,
        height: "100%",
        background: "#F1F5F9",
        fontFamily: "Arial, sans-serif",
        color: "#0F172A",
      }}
    >

      <StationaryPrompt roomCode={code} />
      {/* HEADER */}

      <div
        style={{
          background: "#064E3B",
          color: "white",
          padding: "18px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 15,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 25,
              fontWeight: 900,
            }}
          >
            SyncFleet
          </div>

          <div
            style={{
              marginTop: 5,
              color: "#D1FAE5",
              fontSize: 14,
            }}
          >
            {tripName} · {code}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 18,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <strong
            style={{
              color: joined
                ? "#86EFAC"
                : "#FDE68A",
            }}
          >
            {joined
              ? "● Connected"
              : socketConnected
                ? "Joining…"
                : "Disconnected"}
          </strong>

          <span>
            Members · {onlineCount}
          </span>

          <span>
            Fence ·{" "}
            {geofence
              ? radius + " m"
              : "Waiting"}
          </span>

          <span>
            {leadership?.phase ?? "WAITING"}
          </span>
        </div>
      </div>

      {/* ERROR MESSAGE */}

      {(error || gpsError) && (
        <div
          style={{
            background: "#FEE2E2",
            color: "#991B1B",
            padding: 12,
          }}
        >
          {error || gpsError}
        </div>
      )}

      {/* GEOFENCE ALERT */}

      {notice && (
        <div
          style={{
            padding: 15,
            fontWeight: 700,
            display: "flex",
            justifyContent: "space-between",

            background:
              notice.kind === "RETURN"
                ? "#DCFCE7"
                : "#FEF3C7",

            color:
              notice.kind === "RETURN"
                ? "#166534"
                : "#92400E",
          }}
        >
          <span>
            {notice.kind === "RETURN"
              ? "✓ "
              : "⚠ "}

            {notice.message}
          </span>

          <button
            onClick={() =>
              setNotices((previous) =>
                previous.slice(1)
              )
            }
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              fontSize: 18,
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* PERSONAL WARNING */}

      {mineOutside && (
        <div
          style={{
            background: "#FDE68A",
            padding: 12,
            color: "#92400E",
            fontWeight: 700,
          }}
        >
          ⚠ You are outside the group geofence.
        </div>
      )}

      {/* TOOLBAR */}

      <div
        style={{
          display: "flex",
          gap: 10,
          padding: 12,
          background: "white",
          flexWrap: "wrap",
          alignItems: "center",
          borderBottom: "1px solid #E2E8F0",
        }}
      >
        <ActionButton
          title="My Location"
          color="#047857"
          disabled={!fix}
          onClick={focusMyLocation}
        />

        <ActionButton
          title="Focus Leader"
          color="#7C3AED"
          disabled={!geofence}
          onClick={focusLeader}
        />

        <ActionButton
          title={
            showMembers
              ? "Hide Members"
              : "Show Members"
          }
          onClick={() =>
            setShowMembers(
              (previous) => !previous
            )
          }
        />

        {__DEV__ && (
          <ActionButton
            title={
              showSimulator
                ? "Hide Simulator"
                : "Show Simulator"
            }
            color="#475569"
            onClick={() =>
              setShowSimulator(
                (previous) => !previous
              )
            }
          />
        )}

        {/* LEADER CONTROLS */}

        {canAdjustGeofence && geofence && (
          <>
            <strong>
              👑 Leader Controls
            </strong>

            <ActionButton
              title="− 50 m"
              color="#7C3AED"
              disabled={
                radiusUpdating ||
                radius <= MIN_RADIUS
              }
              onClick={() =>
                changeRadius(-RADIUS_STEP)
              }
            />

            <strong>
              {radiusUpdating
                ? "Updating…"
                : radius + " m"}
            </strong>

            <ActionButton
              title="+ 50 m"
              color="#7C3AED"
              disabled={
                radiusUpdating ||
                radius >= MAX_RADIUS
              }
              onClick={() =>
                changeRadius(RADIUS_STEP)
              }
            />
          </>
        )}
      </div>

      {/* GPS SIMULATOR */}

      {__DEV__ && showSimulator && (
        <div
          style={{
            background: "#0F172A",
            color: "white",
            padding: 15,
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 10,
            }}
          >
            <strong>
              🧪 GPS Simulator
            </strong>

            <ActionButton
              title={
                simulationEnabled
                  ? "Stop Simulation"
                  : "Start Simulation"
              }
              color={
                simulationEnabled
                  ? "#DC2626"
                  : "#059669"
              }
              disabled={
                !simulationEnabled &&
                (
                  !joined ||
                  !geofence ||
                  leadership?.phase !== "ACTIVE"
                )
              }
              onClick={
                simulationEnabled
                  ? stopSimulation
                  : beginSimulation
              }
            />

            <ActionButton
              title={
                socketConnected
                  ? "Disconnect"
                  : "Reconnect"
              }
              color="#475569"
              onClick={() => {
                if (socket.connected) {
                  socket.disconnect();
                } else {
                  socket.connect();
                }
              }}
            />

            <ActionButton
              title={
                mySOS
                  ? "Clear SOS"
                  : "Test SOS"
              }
              color="#DC2626"
              disabled={!joined}
              onClick={toggleSOS}
            />
          </div>

          <section style={{margin: "12px 0", padding: 12, background: "#fffbeb", color: "#78350f", borderRadius: 14, border: "1px solid #fde68a"}}>
            <strong>Road hazards · {reports.length} active</strong>
            <div style={{fontSize:12, margin: "6px 0 10px"}}>
              {!joined ? "Join the trip to report." : !fix ? "Waiting for GPS…" : "Report at the last GPS position received by the server."}
            </div>
            <div style={{display:"flex", gap:6, flexWrap:"wrap"}}>
              {(Object.keys(hazardIcons) as ReportKind[]).map(type => (
                <ActionButton key={type} title={hazardIcons[type] + " " + type} color="#92400e"
                  disabled={!joined || !fix || busy} onClick={() => report(type)} />
              ))}
            </div>
            <div role="status" style={{fontSize:13, marginTop:6}}>{feedback}</div>
            {reports.length > 0 && <div style={{maxHeight:112, overflowY:"auto"}}>
              {reports.map(h => (
                <div key={h.id} style={{fontSize:13, padding:"6px 0"}}>
                  {hazardIcons[h.type]} {h.type} · {h.sender} · {Math.ceil((h.expiresAt-now)/1000)}s
                </div>
              ))}
            </div>}
          </section>

          {simulationEnabled && (
            <>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  marginTop: 15,
                }}
              >
                <ActionButton
                  title="Same Location"
                  color="#059669"
                  onClick={() =>
                    simulateDistance(0)
                  }
                />

                <ActionButton
                  title="Inside"
                  color="#16A34A"
                  onClick={() =>
                    simulateDistance(
                      Math.round(radius / 2)
                    )
                  }
                />

                <ActionButton
                  title="Boundary"
                  color="#D97706"
                  onClick={() =>
                    simulateDistance(radius)
                  }
                />

                <ActionButton
                  title="Outside"
                  color="#CA8A04"
                  onClick={() =>
                    simulateDistance(
                      radius + 150
                    )
                  }
                />

                <ActionButton
                  title="Far Away"
                  color="#DC2626"
                  onClick={() =>
                    simulateDistance(
                      radius + 1000
                    )
                  }
                />

                <ActionButton
                  title="Return"
                  color="#2563EB"
                  onClick={() =>
                    simulateDistance(30)
                  }
                />

                <ActionButton
                  title={
                    moving
                      ? "Pause Movement"
                      : "Auto Move"
                  }
                  color="#7C3AED"
                  onClick={() =>
                    setMoving(
                      (previous) => !previous
                    )
                  }
                />
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 15,
                  alignItems: "center",
                  marginTop: 15,
                  flexWrap: "wrap",
                }}
              >
                <input
                  type="range"
                  min={0}
                  max={10000}
                  step={5}
                  value={distance}
                  style={{ width: 300 }}
                  onChange={(event) =>
                    simulateDistance(
                      Number(event.target.value)
                    )
                  }
                />

                <strong>
                  Simulated offset · {distance} m
                </strong>

                <span>
                  {moving
                    ? "🚗 Moving"
                    : "Stationary"}
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {/* GOOGLE MAP AND SIDEBAR */}

      <div
        style={{
          display: "flex",
          flex: 1,
          minHeight: 550,
          flexWrap: "wrap",
        }}
      >
        {/* ACTUAL GOOGLE MAPS */}

        <div
          style={{
            flex: "1 1 420px",
            minHeight: 550,
            position: "relative",
          }}
        >
          <GoogleMap
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={14}
            mapId="DEMO_MAP_ID"
            mapTypeId="roadmap"
            gestureHandling="greedy"
            zoomControl={true}
            fullscreenControl={true}
            streetViewControl={false}
            mapTypeControl={false}
            clickableIcons={false}
            onDragstart={() => setFollow(false)}
            style={{
              width: "100%",
              height: "100%",
              minHeight: 550,
            }}
          >
            {reports.map(h => (
              <AdvancedMarker key={h.id} position={{lat:h.lat, lng:h.lng}}
                title={h.type + " · " + h.sender} zIndex={85}
                anchorLeft="-50%" anchorTop="-100%"
                onClick={() => window.alert(h.type + " reported by " + h.sender)}>
                <div style={{background:"#fef3c7",border:"2px solid #d97706",borderRadius:12,
                  boxShadow:"0 3px 9px #0003",padding:"5px 8px",fontSize:19,marginBottom:24}}>
                  {hazardIcons[h.type]}
                </div>
              </AdvancedMarker>
            ))}

            {/* CAMERA */}

            <MapCamera
              target={cameraTarget}
              follow={follow}
              location={myLocation}
            />

            {/* ROUTE OUTLINE */}

            {route.length > 1 && (
              <Polyline
                path={route}
                strokeColor="#FFFFFF"
                strokeOpacity={1}
                strokeWeight={10}
                zIndex={2}
              />
            )}

            {/* MAIN ROUTE */}

            {route.length > 1 && (
              <Polyline
                path={route}
                strokeColor="#2563EB"
                strokeOpacity={1}
                strokeWeight={6}
                zIndex={3}
              />
            )}

            {/* SHARED GEOFENCE */}

            {geofence &&
              leadership?.phase === "ACTIVE" && (
                <Circle
                  center={{
                    lat: geofence.lat,
                    lng: geofence.lng,
                  }}
                  radius={geofence.radius}
                  strokeColor={
                    mineOutside
                      ? "#EAB308"
                      : "#059669"
                  }
                  strokeOpacity={0.9}
                  strokeWeight={3}
                  fillColor={
                    mineOutside
                      ? "#FACC15"
                      : "#10B981"
                  }
                  fillOpacity={0.12}
                  clickable={false}
                  zIndex={1}
                />
              )}

            {/* SOURCE */}

            {source && (
              <MemberMarker
                position={source}
                icon={icons.source}
                title="Trip Source"
                onClick={() =>
                  focusLocation(source)
                }
              />
            )}

            {/* DESTINATION */}

            {destination && (
              <MemberMarker
                position={destination}
                icon={icons.destination}
                title="Trip Destination"
                onClick={() =>
                  focusLocation(destination)
                }
              />
            )}

            {/* CURRENT LAPTOP */}

            {myLocation && (
              <MemberMarker
                position={myLocation}
                icon={currentIcon}
                title={
                  simulationEnabled
                    ? "You · Simulated GPS"
                    : "You · Browser GPS"
                }
                onClick={focusMyLocation}
              />
            )}

            {/* OTHER GROUP MEMBERS */}

            {others.map((member) => {
              const status =
                getMemberStatus(member);

              return (
                <MemberMarker
                  key={member.socketId}
                  position={{
                    lat: member.coords.lat,
                    lng: member.coords.lng,
                  }}
                  icon={status.icon}
                  title={
                    member.username +
                    " · " +
                    status.label
                  }
                  onClick={() =>
                    focusLocation(member.coords)
                  }
                />
              );
            })}
          </GoogleMap>

          {/* FLOATING GPS INFORMATION */}

          <div
            style={{
              position: "absolute",
              bottom: 35,
              left: 15,
              padding: "13px 18px",
              background: "#FFFFFF",
              borderRadius: 14,
              boxShadow:
                "0px 4px 15px #0002",
              zIndex: 5,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                color: "#047857",
                fontWeight: 900,
                fontSize: 22,
              }}
            >
              {fix
                ? Math.round(
                    Math.max(
                      0,
                      fix.speed ?? 0
                    ) * 3.6
                  )
                : 0}{" "}
              km/h
            </div>

            <div
              style={{
                marginTop: 5,
                fontSize: 12,
                color: "#475569",
              }}
            >
              {simulationEnabled
                ? "Simulated GPS"
                : fix
                  ? "Live GPS"
                  : "Waiting for GPS"}
            </div>
          </div>
        </div>

        {/* SIDEBAR */}

        {showMembers && (
          <div
            style={{
              width: 290,
              background: "#F8FAFC",
              padding: 15,
              overflowY: "auto",
              maxHeight: 750,
              boxSizing: "border-box",
            }}
          >
            <h3
              style={{
                marginTop: 0,
                marginBottom: 15,
              }}
            >
              Trip Members ({onlineCount})
            </h3>

            {/* CURRENT USER */}

            <Card>
              <strong>
                You · Laptop
              </strong>

              <div
                style={{
                  marginTop: 8,
                  fontSize: 13,
                  color: "#7C3AED",
                  fontWeight: 700,
                }}
              >
                {isTemporaryLeader
                  ? "👑 Temporary Leader"
                  : isCurrentLeader
                    ? "👑 Original Leader"
                    : "Group Member"}
              </div>

              <div
                style={{
                  marginTop: 8,
                  fontSize: 13,
                }}
              >
                {mySOS
                  ? "🔴 SOS Active"
                  : mineOutside
                    ? "🟡 Outside Geofence"
                    : fix
                      ? "🟢 GPS Active"
                      : "⚪ Waiting for GPS"}
              </div>
            </Card>

            {/* OTHER MEMBERS */}

            {others.map((member) => {
              const status =
                getMemberStatus(member);

              return (
                <Card key={member.socketId}>
                  <div
                    style={{
                      cursor: "pointer",
                    }}
                    onClick={() =>
                      focusLocation(
                        member.coords
                      )
                    }
                  >
                    <strong>
                      {member.username}
                    </strong>

                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        marginTop: 8,
                        fontSize: 13,
                      }}
                    >
                      <div
                        style={{
                          width: 11,
                          height: 11,
                          borderRadius: "50%",
                          background:
                            status.icon.color,
                        }}
                      />

                      {status.label}
                    </div>
                  </div>
                </Card>
              );
            })}

            {/* GPS DETAILS */}

            <Card>
              <strong>
                GPS Information
              </strong>

              <div
                style={{
                  marginTop: 12,
                  fontSize: 13,
                  lineHeight: 1.9,
                }}
              >
                <div>
                  Mode ·{" "}
                  {simulationEnabled
                    ? "Simulation"
                    : "Real GPS"}
                </div>

                <div>
                  Latitude ·{" "}
                  {fix?.latitude.toFixed(6) ??
                    "—"}
                </div>

                <div>
                  Longitude ·{" "}
                  {fix?.longitude.toFixed(6) ??
                    "—"}
                </div>

                <div>
                  Accuracy ·{" "}
                  {fix?.accuracy != null
                    ? Math.round(
                        fix.accuracy
                      ) + " m"
                    : "—"}
                </div>
              </div>
            </Card>

            {/* GEOFENCE DETAILS */}

            <Card>
              <strong>
                Geofence Information
              </strong>

              <div
                style={{
                  marginTop: 12,
                  fontSize: 13,
                  lineHeight: 1.9,
                }}
              >
                <div>
                  Radius ·{" "}
                  {geofence
                    ? geofence.radius + " m"
                    : "Waiting"}
                </div>

                <div>
                  State ·{" "}
                  {leadership?.phase ??
                    "WAITING"}
                </div>

                <div>
                  Leader Type ·{" "}
                  {!leadership?.leaderId
                    ? "Unavailable"
                    : leadership.isTemporary
                      ? "Temporary"
                      : "Original"}
                </div>

                <div>
                  Edit Access ·{" "}
                  {canAdjustGeofence
                    ? "Allowed"
                    : "Restricted"}
                </div>
              </div>
            </Card>

            {/* SOCKET EVENT LOG */}

            {__DEV__ && (
              <Card>
                <div
                  style={{
                    display: "flex",
                    justifyContent:
                      "space-between",
                    alignItems: "center",
                  }}
                >
                  <strong>
                    Socket Events
                  </strong>

                  <button
                    onClick={() =>
                      setEvents([])
                    }
                    style={{
                      border: "none",
                      background: "transparent",
                      color: "#2563EB",
                      cursor: "pointer",
                    }}
                  >
                    Clear
                  </button>
                </div>

                <div
                  style={{
                    marginTop: 12,
                    maxHeight: 220,
                    overflowY: "auto",
                  }}
                >
                  {events.length === 0 && (
                    <small>
                      Waiting for events…
                    </small>
                  )}

                  {events.map((event, index) => (
                    <div
                      key={index}
                      style={{
                        fontSize: 11,
                        fontFamily: "monospace",
                        padding: "7px 0",
                        borderBottom:
                          "1px solid #E2E8F0",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {event}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <small
              style={{
                color: "#64748B",
              }}
            >
              {message}
            </small>
          </div>
        )}
      </div>
    </div>
  );
}
