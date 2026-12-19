  import { useEffect, useState,  useMemo,
  memo,  useCallback, } from "react";

  import {
    View,
    Text,
    ActivityIndicator,
    Pressable,
    Alert,
  } from "react-native";

  import { Stack, router } from "expo-router";

  import MapView, {
    Circle,
    Marker,
    Polyline,
    PROVIDER_GOOGLE,
  } from "react-native-maps";

  import { useSafeAreaInsets } from "react-native-safe-area-context";

  import {
    type Coordinate,
    getForwardCoordinate,
    getRemainingRoute,
  } from "../../services/navigation";

  import { socket } from "../../services/socket";

  import { GPS_STALE_MS } from "./map.config";

  import { styles } from "./map.styles";

  import type {
    MemberLocation,
    RoomMember,
  } from "./map.types";

  // ==========================================
  // CUSTOM HOOKS
  // ==========================================

  import { useTrip } from "./useTrip";
  import { useGPS } from "./useGPS";
  import { useTripNavigation } from "./useTripNavigation";
  import { useDrivingCamera } from "./useDrivingCamera";
  import { useTripSocket } from "./useTripSocket";

  import { useTripChat } from "./useTripChat";

  import { CommunicationButton } from
    "./CommunicationButton";

  import { CommunicationSheet } from
    "./CommunicationSheet";

    import { MessageToast } from "./MessageToast";
  // ==========================================
  // UI COMPONENTS
  // ==========================================

  import {
    MemberMarker,
    getMemberBadge,
  } from "./MemberMarker";

  import { TripMembersSheet } from "./TripMembersSheet";
  import { GeofenceToast } from "./GeofenceToast";
  import { NavigationBanner } from "./NavigationBanner";
  import {
  TripBottomPanel,
  useTripMapUI,
} from "./TripBottomPanel";
  import { StationaryPrompt } from "./StationaryPrompt";
  import { AutoVoicePlayer } from "./AutoVoicePlayer";

  import { useVoicePreference } from
    "./useVoicePreference";

  import {
    getOfflineDatabase,
    cleanupExpiredMessages,
  } from "../../services/offlineQueue";

  import { SOSAlert } from "./SOSAlert";
  import { useHazards } from "./useHazards";

import { HazardMarker } from "./HazardMarker";

import { useBatteryStatus } from "./useBatteryStatus";

import { LowBatteryBadge } from "./LowBatteryBadge";

import GlobalLoader from "../../components/GlobalLoader";

  // ==========================================
  // MAIN TRIP MAP SCREEN
  // ==========================================

  type Props = {
    roomCode: string;
    
  };

  export default function TripMapScreen({
    roomCode,
  }: Props) {
    const insets = useSafeAreaInsets();
    const mapUI = useTripMapUI();

    // ==========================================
    // LOCAL UI STATE
    // ==========================================

    const [follow, setFollow] = useState(true);

    // ==========================================
// MEMBERS PANEL
// ==========================================

const [showMembers, setShowMembers] =
  useState(false);

const [selectedId, selectMember] =
  useState<string | null>(null);

// Close members panel and restore ETA

const closeSheet = useCallback(() => {
  setShowMembers(false);
  selectMember(null);
}, []);

// Open all trip members

const openMembers = useCallback(() => {
  selectMember(null);
  setShowMembers(true);
}, []);

    // ==========================================
    // TRIP DATA
    // ==========================================

    const {
      trip,
      loading,
      error: tripError,
    } = useTrip(roomCode);

    // ==========================================
    // GPS TRACKING
    // ==========================================
const {
  now,
  fix,
  preview,
  myLocation,
  gpsError,
  retryGPS,

  backgroundEnabled,
  toggleBackgroundTracking,
  trackingBusy,

  gpsSenderRef,
  trackingModeRef,
} = useGPS();
    // ==========================================
    // SOCKET AND GEOFENCE SESSION
    // ==========================================

    const session = useTripSocket(
  roomCode,
  fix,
  now,
  gpsSenderRef
);

    const {
      error: joinError,
      memberLocations,
      onlineCount,
      others,
      sosUsers,
      leadership,
      geofence,
      checkedAt,
      mineOutside,
      currentUserId,
      notices,
      setNotices,
      socketConnected,
      roomJoined,
    } = session;

    const chat = useTripChat(
    roomCode,
    currentUserId,
    roomJoined
  );
  // ==========================================
  // OFFLINE MESSAGE STORAGE
  // ==========================================

  useEffect(() => {
    async function prepareOfflineStorage() {
      try {
        await getOfflineDatabase();

        await cleanupExpiredMessages();

        console.log(
          "✅ Offline messaging initialized"
        );
      } catch (error) {
        console.error(
          "❌ Offline storage initialization failed:",
          error
        );
      }
    }

    void prepareOfflineStorage();
  }, []);

  // ==========================================
  // AUTOMATIC VOICE PREFERENCE
  // ==========================================

  const {
    autoVoice,
    toggleAutoVoice,
    ready: voiceReady,
    saving: voiceSaving,
  } = useVoicePreference();

  const sosActive =
    Object.values(sosUsers).some(Boolean);
    const lowBatteryUsers = useBatteryStatus(
  roomCode,
  socketConnected && roomJoined
);
// ==========================================
// ADAPTIVE GPS OPTIMIZATION
// ==========================================

const myBatteryLow =
  socketConnected &&
  roomJoined &&
  lowBatteryUsers[socket.id ?? ""] === true;

useEffect(() => {
  trackingModeRef.current = {
    low: myBatteryLow,

    urgent: sosActive || mineOutside === true,
  };
}, [
  myBatteryLow,
  sosActive,
  mineOutside,
  trackingModeRef,
]);

    // ==========================================
// CURRENT USER SOS
// ==========================================

const mySOS =
  sosUsers[currentUserId ?? ""] === true;

// ==========================================
// CLEAR OWN SOS
// ==========================================

function clearMySOS() {
  if (!mySOS) return;

  Alert.alert(
    "End SOS?",

    "Are you safe now? This will clear your SOS alert for the entire group.",

    [
      {
        text: "Cancel",
        style: "cancel",
      },

      {
        text: "Yes, I'm Safe",

        onPress: () => {
          if (!socket.connected || !roomJoined) {
            Alert.alert(
              "Connection lost",
              "Reconnect to clear your SOS."
            );

            return;
          }

          socket.volatile.emit("clear-sos", {
            roomCode,
          });

          console.log("✅ Clear SOS requested");
        },
      },
    ]
  );
}
    // ROAD HAZARDS

const {
  hazards,
  reportHazard,
} = useHazards(
  roomCode,
  socketConnected && roomJoined
);

    const incomingSOS = Object.keys(
  sosUsers
).some(
  (id) =>
    sosUsers[id] &&
    id !== currentUserId
);

useEffect(() => {
  if (!incomingSOS) return;

  closeSheet();
}, [incomingSOS, closeSheet]);

useEffect(() => {
  if (!incomingSOS) return;

  if (chat.visible) {
    chat.closeChat();
  }
}, [incomingSOS, chat.visible, chat.closeChat]);

    const error = tripError || joinError;

    // ==========================================
    // NAVIGATION
    // ==========================================

    const {
      route,
      progress,
      status,
      retryNow,
    } = useTripNavigation(
      trip?.destination,
      fix
    );

    const road = useMemo(
      () => route?.coordinates ?? [],
      [route]
    );

    // Show remaining route while driving

    const visibleRoad = useMemo(() => {
      if (!route) return [];

      if (!follow) {
        return route.coordinates;
      }

      if (!progress || progress.isOffRoute) {
        return [];
      }

      return getRemainingRoute(
        route,
        progress
      );
    }, [route, progress, follow]);

    // ==========================================
    // DRIVING CAMERA
    // ==========================================

    const {
      mapRef,
      mapLoaded,
      setMapLoaded,
      heading,
    } = useDrivingCamera(
      fix,
      preview,
      progress,
      visibleRoad,
      follow
    );

    // ==========================================
    // MEMBER MARKER STYLE
    // ==========================================

    const memberStyle = (
      member: MemberLocation
    ) =>
      getMemberBadge(
        member,
        now,
        leadership,
        sosUsers,
        checkedAt
      );

    // ==========================================
    // LOADING SCREEN
    // ==========================================

    if (loading) {
      return (
        <View style={styles.center}>
  <Stack.Screen
    options={{ headerShown: false }}
  />

  <GlobalLoader
    size={160}
    message="Preparing your navigation..."
  />
</View>
      );
    }
  // ==========================================
  // TRIP COMMUNICATION
  // ==========================================


    // ==========================================
    // ERROR SCREEN
    // ==========================================

    if (
      error ||
      !trip?.source ||
      !trip?.destination
    ) {
      return (
        <View style={styles.center}>
          <Text style={styles.errorText}>
            {error || "Trip unavailable"}
          </Text>

          <Pressable
            style={styles.greenButton}
            onPress={() => router.back()}
          >
            <Text style={styles.whiteText}>
              Go back
            </Text>
          </Pressable>
        </View>
      );
    }

    // ==========================================
    // SOURCE AND DESTINATION
    // ==========================================

    const source = trip.source;

    const destination = trip.destination;

    const start = {
      latitude: source.lat,
      longitude: source.lon,
    };

    const end = {
      latitude: destination.lat,
      longitude: destination.lon,
    };

    // ==========================================
    // FOCUS INDIVIDUAL MEMBER
    // ==========================================

    function focusMemberOnMap(
      member: RoomMember
    ) {
      if (!mapLoaded) {
        return;
      }

      // Current user

      if (member.socketId === socket.id) {
        if (!fix) return;

        setFollow(true);
        setShowMembers(false);

        return;
      }

      // Other group members

      const coords =
        memberLocations[member.socketId]?.coords;

      if (!coords) return;

      setFollow(false);
      setShowMembers(false);

      mapRef.current?.animateCamera(
        {
          center: {
            latitude: coords.lat,
            longitude: coords.lng,
          },
          pitch: 0,
          heading: 0,
          zoom: 17,
        },
        {
          duration: 600,
        }
      );
    }

    // ==========================================
    // COMPLETE ROUTE OVERVIEW
    // ==========================================

    function overview() {
      if (!mapLoaded) return;

      setFollow(false);
      setShowMembers(false);

      const points: Coordinate[] = [
        start,
        end,
        ...road,
      ];

      if (fix) {
        points.push({
          latitude: fix.latitude,
          longitude: fix.longitude,
        });
      }

      mapRef.current?.fitToCoordinates(points, {
        edgePadding: {
          top: 170,
          left: 45,
          right: 45,
          bottom: 165 + insets.bottom,
        },
        animated: true,
      });
    }

    // ==========================================
    // GROUP OVERVIEW
    // ==========================================

    function groupView() {
      if (!mapLoaded || !mapRef.current) {
        return;
      }

      const points: Coordinate[] = others
      .filter(
    (member) =>
      member.isDisconnected ||
      now - member.receivedAt <=
        GPS_STALE_MS ||
      sosUsers[member.userId ?? ""]
  ) 
        .map((member) => ({
          latitude: member.coords.lat,
          longitude: member.coords.lng,
        }));

      // Include current user

      if (fix) {
        points.push({
          latitude: fix.latitude,
          longitude: fix.longitude,
        });
      }

      // Include entire geofence boundary

      if (
        geofence &&
        leadership?.phase === "ACTIVE"
      ) {
        const center = {
          latitude: geofence.lat,
          longitude: geofence.lng,
        };

        for (const direction of [
          0, 90, 180, 270,
        ]) {
          points.push(
            getForwardCoordinate(
              center,
              direction,
              geofence.radius
            )
          );
        }
      }

      // No GPS available

      if (!points.length) {
        setNotices((previous) => [
          ...previous,
          {
            userId: "",
            kind: "ERROR",
            message: "Waiting for group GPS.",
          },
        ]);

        return;
      }

      setFollow(false);
      setShowMembers(false);

      mapRef.current.setCamera({
        pitch: 0,
        heading: 0,
      });

      // All users at same location

      const sameLocation = points.every(
        (point) =>
          point.latitude === points[0].latitude &&
          point.longitude === points[0].longitude
      );

      if (sameLocation) {
        mapRef.current.animateCamera(
          {
            center: points[0],
            zoom: 16,
            pitch: 0,
            heading: 0,
          },
          {
            duration: 500,
          }
        );

        return;
      }

      // Fit group members in camera

      mapRef.current.fitToCoordinates(points, {
        edgePadding: {
          top: 175,
          bottom: 160 + insets.bottom,
          left: 45,
          right: 45,
        },
        animated: true,
      });
    }

    // ==========================================
    // MAP UI
    // ==========================================

    return (
      <View
        style={[
          styles.container,
          {
            marginTop: insets.top,
          },
        ]}
      >
        <Stack.Screen
          options={{ headerShown: false }}
        />

        {/* GOOGLE MAP */}

        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          style={styles.map}
          userInterfaceStyle={mapUI.dark ? "dark" : "light"}
customMapStyle={mapUI.mapStyle}
onMarkerPress={({ nativeEvent }) => {
  const id = nativeEvent.id;

  if (
    chat.visible ||
    !id?.startsWith("trip-member:")
  ) {
    return;
  }

  const socketId = id.slice(
    "trip-member:".length
  );

  if (!session.roomMembers[socketId]) {
    return;
  }

  selectMember(socketId);

  setShowMembers(true);
}}

onPress={(event) => {
  if (
    event.nativeEvent.action ===
    "marker-press"
  ) {
    return;
  }

  if (showMembers) {
    closeSheet();
    return;
  }

  mapUI.collapse();
}}
          initialRegion={{
            latitude:
              fix?.latitude ??
              preview?.coords.latitude ??
              start.latitude,

            longitude:
              fix?.longitude ??
              preview?.coords.longitude ??
              start.longitude,

            latitudeDelta: 0.025,
            longitudeDelta: 0.025,
          }}
          onMapReady={() => setMapLoaded(true)}
          onPanDrag={() => setFollow(false)}
          onRegionChangeComplete={(_, details) => {
            if (details?.isGesture) {
              setFollow(false);
            }
          }}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          showsTraffic={false}
          showsBuildings={true}
          toolbarEnabled={false}
          rotateEnabled={true}
          pitchEnabled={true}
          zoomEnabled={true}
        >
          {/* ROUTE WHITE OUTLINE */}

          {visibleRoad.length > 1 && (
            <Polyline
              coordinates={visibleRoad}
              strokeColor="#FFFFFF"
              strokeWidth={10}
              lineCap="round"
              lineJoin="round"
              zIndex={2}
            />
          )}

          {/* MAIN NAVIGATION ROUTE */}

          {visibleRoad.length > 1 && (
            <Polyline
              coordinates={visibleRoad}
              strokeColor="#2563EB"
              strokeWidth={6}
              lineCap="round"
              lineJoin="round"
              zIndex={3}
            />
          )}

          {/* SHARED GEOFENCE */}

          {geofence &&
            leadership?.phase === "ACTIVE" && (
              <Circle
                center={{
                  latitude: geofence.lat,
                  longitude: geofence.lng,
                }}
                radius={geofence.radius}
                fillColor={
  mineOutside
    ? mapUI.dark
      ? "#FACC1528"
      : "#F59E0B30"
    : mapUI.dark
      ? "#10B98125"
      : "#05966930"
}

strokeColor={
  mineOutside
    ? mapUI.dark
      ? "#FACC15"
      : "#B45309"
    : mapUI.dark
      ? "#34D399"
      : "#047857"
}

strokeWidth={3}
                
                zIndex={1}
              />
            )}

{/* ROAD HAZARD MARKERS */}

{hazards
  .filter(
    (hazard) => hazard.expiresAt > now
  )
  .map((hazard) => (
    <HazardMarker
      key={hazard.id}
      hazard={hazard}
    />
  ))}

          {/* SOURCE MARKER */}

          {!follow && (
            <Marker
              coordinate={start}
              title="Trip start"
              description={source.displayName}
              pinColor="green"
            />
          )}

          {/* DESTINATION MARKER */}

          <Marker
            coordinate={end}
            title="Destination"
            description={destination.displayName}
            pinColor="red"
          />

          {/* OTHER GROUP MEMBERS */}

        {/* OTHER GROUP MEMBERS */}

  {others.map((member) =>
    sosUsers[member.userId ?? ""] ? (
      <BlinkingSOS
        key={member.socketId}
        coordinate={{
          latitude: member.coords.lat,
          longitude: member.coords.lng,
        }}
        title={member.username}
        description="🚨 SOS Active"
      />
    ) : (
      <MemberMarker
        key={member.socketId}
        member={member}
        badge={memberStyle(member)}
      />
    )
  )}

          {/* Separate badges stay upright when the navigation arrow rotates. */}
    

          {/* CACHED GPS POSITION */}

          {preview && !fix && (
            <Marker
              coordinate={{
                latitude: preview.coords.latitude,
                longitude: preview.coords.longitude,
              }}
              title="Last known position"
              pinColor="gray"
            />
          )}

          {/* CURRENT USER NAVIGATION ARROW */}

        {/* CURRENT USER NAVIGATION ARROW */}

  {fix && (
    sosUsers[currentUserId ?? ""] ? (
      <BlinkingSOS
        coordinate={{
          latitude: fix.latitude,
          longitude: fix.longitude,
        }}
        title="You"
        description="🚨 SOS Active"
      />
    ) : (
      <Marker
        coordinate={{
          latitude: fix.latitude,
          longitude: fix.longitude,
        }}
        anchor={{
          x: 0.5,
          y: 0.5,
        }}
        title="You"
        flat={false}
        rotation={follow ? 0 : heading}
        zIndex={100}
      >
        <View
          collapsable={false}
          style={[
            styles.myMarker,
            {
              borderColor: mineOutside
                ? "#FACC15"
                : "#FFFFFF",
            },
          ]}
        >
          <Text style={styles.myArrow}>
            ▲
          </Text>
        </View>
      </Marker>
    )
  )}
  {/* OTHER MEMBERS LOW BATTERY */}

{others.map((member) =>
  lowBatteryUsers[member.socketId] &&
  !member.isDisconnected &&
  !sosUsers[member.userId ?? ""] ? (
    <LowBatteryBadge
      key={`battery-${member.socketId}`}
      latitude={member.coords.lat}
      longitude={member.coords.lng}
    />
  ) : null
)}

{/* CURRENT USER LOW BATTERY */}

{fix &&
  lowBatteryUsers[socket.id ?? ""] &&
  !sosUsers[currentUserId ?? ""] && (
    <LowBatteryBadge
      latitude={fix.latitude}
      longitude={fix.longitude}
    />
  )}
        </MapView>
        <StationaryPrompt roomCode={roomCode} />

        {/* AUTOMATIC VOICE PLAYBACK */}
        {/* SOS EMERGENCY ALERT */}

<SOSAlert
   key={`sos-${roomCode}`}
  sosUsers={sosUsers}
  currentUserId={currentUserId}
  roomMembers={session.roomMembers}
/>

  <AutoVoicePlayer
    key={`${roomCode}-${currentUserId}`}
    roomCode={roomCode}
    currentUserId={currentUserId}
    enabled={autoVoice && voiceReady}
    connected={socketConnected && roomJoined}
    sosActive={sosActive}
    paused={chat.visible}
  />

        {/* NAVIGATION INSTRUCTIONS */}

        <NavigationBanner
          fix={fix}
          gpsError={gpsError}
          preview={!!preview}
          myLocation={myLocation}
          progress={progress}
          status={status}
          roomCode={roomCode}
          retryNow={retryNow}
          retryGPS={retryGPS}
        />

    {/* TOP ACTION BUTTONS */}

<View style={styles.actionRow}>
  <Pressable
    style={styles.exitButton}
    onPress={() => router.back()}
  >
    <Text style={styles.exitText}>
      ‹ Exit
    </Text>
  </Pressable>

  <View style={{ flex: 1 }} />

  {mySOS && (
    <Pressable
      style={[
        styles.groupButton,
        {
          backgroundColor: "#DC2626",
          borderWidth: 2,
          borderColor: "#FFFFFF",
        },
      ]}
      onPress={clearMySOS}
    >
      <Text style={styles.whiteText}>
        End SOS
      </Text>
    </Pressable>
  )}
</View>

        {/* GEOFENCE NOTIFICATIONS */}

        <GeofenceToast
          currentNotice={notices[0]}
          setNotices={setNotices}
        />

        {/* MEMBERS PANEL */}


{showMembers && !chat.visible && (
  <TripMembersSheet
    session={session}

    fix={fix}

    progress={progress}

    status={status}

    dark={mapUI.dark}

    selectedId={selectedId}

    onClose={closeSheet}

    onAll={openMembers}

    onGroup={groupView}

    mapLoaded={mapLoaded}

    memberStyle={memberStyle}

    focusMemberOnMap={focusMemberOnMap}

    backgroundEnabled={
      backgroundEnabled
    }

    onToggleBackground={
      toggleBackgroundTracking
    }

    trackingBusy={trackingBusy}

    lowBatteryUsers={lowBatteryUsers}
  />
)}

        {/* BOTTOM TRAVEL DASHBOARD */}

       {/* BOTTOM TRAVEL DASHBOARD */}

{!showMembers && !chat.visible && (
  <TripBottomPanel
    ui={mapUI}

  onMembers={openMembers}

  onlineCount={onlineCount}
    fix={fix}

    progress={progress}

    status={status}

    socketConnected={socketConnected}

    roomJoined={roomJoined}

    mineOutside={mineOutside}

    otherCount={others.length}

    mapLoaded={mapLoaded}

    follow={follow}

    onToggle={() => {
      if (follow) {
        overview();
      } else {
        setShowMembers(false);
        setFollow(true);
      }
    }}
  />
)}
        {/* TRIP COMMUNICATION BUTTON */}

        {/* INCOMING MESSAGE NOTIFICATION */}

  {!chat.visible &&
    !showMembers &&
    socketConnected &&
    roomJoined &&
    !!currentUserId &&
    !notices[0] &&
    !sosActive && (
      <MessageToast
        key={`toast-${roomCode}`}
        roomCode={roomCode}
        currentUserId={currentUserId}
        onPress={() => {
          setShowMembers(false);
          chat.openChat();
        }}
      />
    )}

    {chat.visible && (
    <CommunicationSheet
     key={`chat-${roomCode}`}

      roomCode={roomCode}

      visible={chat.visible}

      messages={chat.messages}

      currentUserId={currentUserId}

      connected={
        socketConnected && roomJoined
      }

      onClose={chat.closeChat}

      onSend={chat.sendMessage}

      onSendVoice={chat.sendVoice}

      autoVoice={autoVoice}

      onToggleAutoVoice={toggleAutoVoice}

      voicePreferenceReady={
        voiceReady && !voiceSaving


      }

      pendingCount={chat.pendingCount}

  queueError={chat.queueError}

  onRetry={chat.retryPending}
  onReportHazard={reportHazard}
    />
  )}

{!showMembers &&
  !chat.visible &&
  !sosActive &&
  mapUI.panel !== "expanded" && (
    <CommunicationButton
      unread={chat.unread}
      onPress={() => {
        setShowMembers(false);
        chat.openChat();
      }}
    />
  )}

  {/* TRIP COMMUNICATION SHEET */}

      </View>
    );
  }


  // ==========================================
// OPTIMIZED BLINKING SOS MARKER
// ==========================================

const BlinkingSOS = memo(
  function BlinkingSOSComponent({
    coordinate,
    title,
    description,
  }: {
    coordinate: Coordinate;
    title: string;
    description: string;
  }) {
    const [visible, setVisible] =
      useState(true);

    // ==========================================
    // SOS BLINKING ANIMATION
    // ==========================================

    useEffect(() => {
      if (__DEV__) {
        console.log("🚨 SOS blinking started");
      }

      const timer = setInterval(() => {
        setVisible(
          (previous) => !previous
        );
      }, 500);

      return () => clearInterval(timer);
    }, []);

    return (
      <Marker
        coordinate={coordinate}
        title={title}
        description={description}
        opacity={visible ? 1 : 0.25}
        anchor={{ x: 0.5, y: 0.5 }}
        zIndex={500}
        tracksViewChanges={false}
      >
        <View
          collapsable={false}
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: "#DC2626",
            borderWidth: 3,
            borderColor: "#FFFFFF",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              color: "#FFFFFF",
              fontSize: 13,
              fontWeight: "900",
            }}
          >
            SOS
          </Text>
        </View>
      </Marker>
    );
  },

  // ==========================================
  // PREVENT UNNECESSARY PARENT RENDERS
  // ==========================================

  (previous, next) => {
    return (
      previous.coordinate.latitude ===
        next.coordinate.latitude &&

      previous.coordinate.longitude ===
        next.coordinate.longitude &&

      previous.title === next.title &&

      previous.description === next.description
    );
  }
);