// import {
//   useEffect,
//   useState,
// } from "react";

// // import {
// //   MapContainer,
// //   TileLayer,
// //   Marker,
// //   Polyline,
// //   Popup,
// //   Circle,
// //   useMap,
// // } from "react-leaflet";

// // import L from "leaflet";

// // import "leaflet/dist/leaflet.css";
// import {
//   APIProvider,
//   Map as GoogleMap,
//   AdvancedMarker,
//   Circle,
//   Polyline,
//   useMap,
// } from "@vis.gl/react-google-maps";

// import { API_URL } from "../constants/config";

// import { api } from "../services/api";

// import { socket } from "../services/socket";

// import {
//   useWebGPS,
//   type WebPoint,
// } from "../features/trip-map/useWebGPS";

// import { useTripSocket } from "../features/trip-map/useTripSocket";

// import {
//   GPS_STALE_MS,
//   MIN_RADIUS,
//   MAX_RADIUS,
//   RADIUS_STEP,
// } from "../features/trip-map/map.config";

// // ==========================================
// // CUSTOM MAP MARKER
// // ==========================================

// // function createIcon(
// //   color: string,
// //   symbol: string
// // ) {
// //   return L.divIcon({
// //     className: "",

// //     html:
// //       '<div style="' +
// //       "width:38px;" +
// //       "height:38px;" +
// //       "border-radius:50%;" +
// //       "background:" + color + ";" +
// //       "border:3px solid white;" +
// //       "display:flex;" +
// //       "align-items:center;" +
// //       "justify-content:center;" +
// //       "font-size:18px;" +
// //       "font-weight:900;" +
// //       "box-shadow:0 3px 10px #0004;" +
// //       'color:white;">' +
// //       symbol +
// //       "</div>",

// //     iconSize: [44, 44],

// //     iconAnchor: [22, 22],
// //   });
// // }

// // const icons = {
// //   self: createIcon("#2563EB", "▲"),

// //   leader: createIcon("#7C3AED", "♛"),

// //   temporary: createIcon("#9333EA", "T"),

// //   normal: createIcon("#059669", "●"),

// //   outside: createIcon("#EAB308", "!"),

// //   sos: createIcon("#DC2626", "SOS"),

// //   stale: createIcon("#64748B", "?"),
// // };

// // ==========================================
// // GOOGLE MAPS MARKERS
// // ==========================================

// const icons = {
//   self: {
//     color: "#2563EB",
//     symbol: "▲",
//   },

//   leader: {
//     color: "#7C3AED",
//     symbol: "♛",
//   },

//   temporary: {
//     color: "#9333EA",
//     symbol: "T",
//   },

//   normal: {
//     color: "#059669",
//     symbol: "●",
//   },

//   outside: {
//     color: "#EAB308",
//     symbol: "!",
//   },

//   sos: {
//     color: "#DC2626",
//     symbol: "SOS",
//   },

//   stale: {
//     color: "#64748B",
//     symbol: "?",
//   },
// };

// type MapIcon = {
//   color: string;
//   symbol: string;
// };

// function GoogleMemberMarker({
//   position,
//   icon,
//   title,
// }: {
//   position: WebPoint;
//   icon: MapIcon;
//   title: string;
// }) {
//   return (
//     <AdvancedMarker
//       position={position}
//       title={title}
//       anchorLeft="-50%"
//       anchorTop="-50%"
//     >
//       <div
//         style={{
//           width: 42,
//           height: 42,
//           borderRadius: "50%",
//           backgroundColor: icon.color,
//           border: "3px solid white",
//           display: "flex",
//           alignItems: "center",
//           justifyContent: "center",
//           boxShadow: "0 3px 12px #0005",
//           color:
//             icon.symbol === "!"
//               ? "#422006"
//               : "#FFFFFF",
//           fontSize:
//             icon.symbol === "SOS" ? 12 : 21,
//           fontWeight: 900,
//           cursor: "pointer",
//         }}
//       >
//         {icon.symbol}
//       </div>
//     </AdvancedMarker>
//   );
// }

// // ==========================================
// // MAP CAMERA
// // ==========================================

// function Recenter({
//   point,
// }: {
//   point: WebPoint | null;
// }) {
//   const map = useMap();

//   useEffect(() => {
//     if (!point) return;

//     map.setView(
//       [point.lat, point.lng],
//       15,
//       {
//         animate: true,
//       }
//     );
//   }, [point, map]);

//   return null;
// }

// // ==========================================
// // BUTTON COMPONENT
// // ==========================================

// type ButtonProps = {
//   title: string;
//   color?: string;
//   disabled?: boolean;
//   onClick: () => void;
// };

// function ActionButton({
//   title,
//   color = "#2563EB",
//   disabled = false,
//   onClick,
// }: ButtonProps) {
//   return (
//     <button
//       disabled={disabled}
//       onClick={onClick}
//       style={{
//         background: color,
//         color: "white",
//         padding: "10px 14px",
//         border: "none",
//         borderRadius: 9,
//         fontWeight: 700,
//         fontSize: 13,
//         cursor: disabled
//           ? "not-allowed"
//           : "pointer",
//         opacity: disabled ? 0.45 : 1,
//       }}
//     >
//       {title}
//     </button>
//   );
// }

// // ==========================================
// // MAIN WEB MAP
// // ==========================================

// export default function TripLeafletMap({
//   code,
// }: {
//   code: string;
// }) {
//   return <Dashboard key={code} code={code} />;
// }

// function Dashboard({
//   code,
// }: {
//   code: string;
// }) {
//   const [tripName, setTripName] =
//     useState("SyncFleet Trip");

//   const [route, setRoute] =
//     useState<WebPoint[]>([]);

//   const [center, setCenter] =
//     useState<WebPoint>({
//       lat: 19.076,
//       lng: 72.8777,
//     });

//   const [cameraTarget, setCameraTarget] =
//     useState<WebPoint | null>(null);

//   const [message, setMessage] =
//     useState("Loading trip…");

//   const [events, setEvents] =
//     useState<string[]>([]);

//   // ==========================================
//   // GPS
//   // ==========================================

//   const {
//     now,
//     fix,
//     gpsError,
//     simulationEnabled,
//     distance,
//     moving,
//     setMoving,
//     startSimulation,
//     stopSimulation,
//     simulateDistance,
//   } = useWebGPS();

//   // ==========================================
//   // SHARED SOCKET AND GEOFENCE HOOK
//   // ==========================================

//   const session = useTripSocket(
//     code,
//     fix,
//     now
//   );

//   const {
//     socketConnected,
//     roomJoined,
//     currentUserId,
//     others,
//     onlineCount,
//     leadership,
//     geofence,
//     mineOutside,
//     checkedAt,
//     sosUsers,
//     notices,
//     setNotices,
//     canAdjustGeofence,
//     isCurrentLeader,
//     isTemporaryLeader,
//     changeRadius,
//     radiusUpdating,
//     error,
//   } = session;

//   const joined =
//     socketConnected && roomJoined;

//   const mySOS =
//     sosUsers[currentUserId ?? ""] === true;

//   const notice = notices[0];

//   const radius = geofence?.radius ?? 300;

//   // ==========================================
//   // LOAD TRIP
//   // ==========================================

//   useEffect(() => {
//     let active = true;

//     const controller = new AbortController();

//     async function loadTrip() {
//       try {
//         const response = await api.get(
//           "/room/" + encodeURIComponent(code),
//           {
//             signal: controller.signal,
//           }
//         );

//         if (!active) return;

//         const data = response.data;

//         const trip =
//           data.room ??
//           data.data?.room ??
//           data.data ??
//           data;

//         setTripName(
//           trip.name ||
//             trip.roomName ||
//             "SyncFleet Trip"
//         );

//         const source = trip.source;

//         const destination = trip.destination;

//         if (
//           source?.lat == null ||
//           source?.lon == null
//         ) {
//           setMessage("Trip source unavailable.");
//           return;
//         }

//         const start = {
//           lat: Number(source.lat),
//           lng: Number(source.lon),
//         };

//         setCenter(start);

//         setCameraTarget((previous) =>
//           previous ?? start
//         );

//         setMessage("Trip loaded");

//         if (
//           destination?.lat == null ||
//           destination?.lon == null
//         ) {
//           return;
//         }

//         const params = new URLSearchParams({
//           startLat: String(start.lat),
//           startLng: String(start.lng),
//           endLat: String(destination.lat),
//           endLng: String(destination.lon),
//         });

//         const directions = await fetch(
//           API_URL +
//             "/ors/directions?" +
//             params.toString(),
//           {
//             signal: controller.signal,
//           }
//         );

//         if (!directions.ok) {
//           throw new Error("Route unavailable.");
//         }

//         const result = await directions.json();

//         const points: WebPoint[] = (
//           result.route ?? []
//         )
//           .map((point: number[]) => ({
//             lat: Number(point[0]),
//             lng: Number(point[1]),
//           }))
//           .filter(
//             (point: WebPoint) =>
//               Number.isFinite(point.lat) &&
//               Number.isFinite(point.lng)
//           );

//         if (active) {
//           setRoute(points);
//           setMessage("Map ready");
//         }
//       } catch (err) {
//         if (!active) return;

//         setMessage(
//           err instanceof Error
//             ? err.message
//             : "Unable to load trip."
//         );
//       }
//     }

//     void loadTrip();

//     return () => {
//       active = false;
//       controller.abort();
//     };
//   }, [code]);

//   // ==========================================
//   // AUTO DISMISS GEOFENCE NOTIFICATION
//   // ==========================================

//   useEffect(() => {
//     if (!notice) return;

//     const timer = setTimeout(() => {
//       setNotices((previous) =>
//         previous[0] === notice
//           ? previous.slice(1)
//           : previous
//       );
//     }, 5000);

//     return () => clearTimeout(timer);
//   }, [notice, setNotices]);

//   // ==========================================
//   // SOCKET EVENT MONITOR
//   // ==========================================

//   useEffect(() => {
//     if (!__DEV__) return;

//     const monitoredEvents = [
//       "room-users",
//       "user-joined",
//       "user-left",
//       "geofence-init",
//       "geofence-update",
//       "geofence-reset",
//       "geofence-state-update",
//       "leadership-state",
//       "anomaly-alert",
//       "geofence-error",
//       "join-error",
//       "user-sos",
//       "user-sos-cleared",
//     ];

//     const logEvent = (
//       event: string,
//       payload: unknown
//     ) => {
//       if (!monitoredEvents.includes(event)) {
//         return;
//       }

//       const time =
//         new Date().toLocaleTimeString();

//       setEvents((previous) =>
//         [
//           time + " · " + event,
//           ...previous,
//         ].slice(0, 20)
//       );

//       console.log(
//         "[SyncFleet]",
//         event,
//         payload
//       );
//     };

//     socket.onAny(logEvent);

//     return () => {
//       socket.offAny(logEvent);
//     };
//   }, []);

//   // ==========================================
//   // START GPS SIMULATION
//   // ==========================================

//   function beginSimulation() {
//     if (!geofence || !joined) {
//       window.alert(
//         "Waiting for the leader's geofence."
//       );

//       return;
//     }

//     const reference = {
//       lat: geofence.lat,
//       lng: geofence.lng,
//     };

//     startSimulation(reference);

//     setCameraTarget(reference);
//   }

//   // ==========================================
//   // RECENTER CAMERA
//   // ==========================================

//   function recenter() {
//     if (fix) {
//       setCameraTarget({
//         lat: fix.latitude,
//         lng: fix.longitude,
//       });

//       return;
//     }

//     setCameraTarget({ ...center });
//   }

//   function focusLeader() {
//     if (!geofence) return;

//     setCameraTarget({
//       lat: geofence.lat,
//       lng: geofence.lng,
//     });
//   }

//   // ==========================================
//   // SOS TEST
//   // ==========================================

//   function toggleSOS() {
//     if (!joined || !__DEV__) return;

//     if (
//       !mySOS &&
//       !window.confirm(
//         "Send a real SOS event to this test room?"
//       )
//     ) {
//       return;
//     }

//     socket.emit(
//       mySOS ? "clear-sos" : "manual-sos",
//       {
//         roomCode: code,
//       }
//     );
//   }

//   // ==========================================
//   // CURRENT USER ICON
//   // ==========================================

//   const currentIcon = mySOS
//     ? icons.sos
//     : mineOutside
//       ? icons.outside
//       : isTemporaryLeader
//         ? icons.temporary
//         : isCurrentLeader
//           ? icons.leader
//           : icons.self;

//   // ==========================================
//   // UI
//   // ==========================================

//   return (
//     <div
//       style={{
//         display: "flex",
//         flexDirection: "column",
//         minHeight: 700,
//         height: "100%",
//         background: "#F1F5F9",
//         fontFamily: "Arial, sans-serif",
//       }}
//     >
//       {/* DASHBOARD HEADER */}

//       <div
//         style={{
//           background: "#0F172A",
//           padding: 18,
//           color: "#FFFFFF",
//         }}
//       >
//         <div
//           style={{
//             fontSize: 22,
//             fontWeight: 800,
//           }}
//         >
//           SyncFleet
//         </div>

//         <div
//           style={{
//             marginTop: 6,
//             color: "#CBD5E1",
//           }}
//         >
//           {tripName} · Room {code}
//         </div>

//         <div
//           style={{
//             display: "flex",
//             gap: 20,
//             flexWrap: "wrap",
//             marginTop: 15,
//             fontSize: 14,
//           }}
//         >
//           <strong
//             style={{
//               color: joined
//                 ? "#4ADE80"
//                 : "#FBBF24",
//             }}
//           >
//             {joined
//               ? "● Connected"
//               : socketConnected
//                 ? "Joining room…"
//                 : "Disconnected"}
//           </strong>

//           <span>
//             Members · {onlineCount}
//           </span>

//           <span>
//             Geofence · {geofence
//               ? radius + " m"
//               : "Waiting"}
//           </span>

//           <span>
//             Role ·{" "}
//             {isTemporaryLeader
//               ? "Temporary leader"
//               : isCurrentLeader
//                 ? "Original leader"
//                 : "Member"}
//           </span>

//           <span>
//             Status ·{" "}
//             {leadership?.phase ?? "WAITING"}
//           </span>
//         </div>
//       </div>

//       {/* ERRORS */}

//       {(error || gpsError) && (
//         <div
//           style={{
//             padding: 12,
//             background: "#FEE2E2",
//             color: "#991B1B",
//           }}
//         >
//           {error || gpsError}
//         </div>
//       )}

//       {/* GEOFENCE NOTIFICATION */}

//       {notice && (
//         <div
//           style={{
//             padding: 15,
//             background:
//               notice.kind === "RETURN"
//                 ? "#DCFCE7"
//                 : "#FEF3C7",

//             color:
//               notice.kind === "RETURN"
//                 ? "#166534"
//                 : "#92400E",

//             fontWeight: 700,
//             display: "flex",
//             justifyContent: "space-between",
//           }}
//         >
//           <span>
//             {notice.kind === "RETURN"
//               ? "✓ "
//               : "⚠ "}

//             {notice.message}
//           </span>

//           <button
//             onClick={() =>
//               setNotices((previous) =>
//                 previous.slice(1)
//               )
//             }
//           >
//             ✕
//           </button>
//         </div>
//       )}

//       {/* PERSONAL WARNING */}

//       {mineOutside && (
//         <div
//           style={{
//             padding: 12,
//             color: "#92400E",
//             background: "#FDE68A",
//             fontWeight: 700,
//           }}
//         >
//           ⚠ You are outside the group geofence.
//         </div>
//       )}

//       {/* SIMULATOR */}

//       {__DEV__ && (
//         <div
//           style={{
//             padding: 15,
//             background: "#FFFFFF",
//             borderBottom:
//               "1px solid #E2E8F0",
//           }}
//         >
//           <div
//             style={{
//               display: "flex",
//               alignItems: "center",
//               gap: 12,
//               flexWrap: "wrap",
//             }}
//           >
//             <strong>
//               🧪 GPS Simulator
//             </strong>

//             <ActionButton
//               title={
//                 simulationEnabled
//                   ? "Stop Simulation"
//                   : "Start Simulation"
//               }
//               color={
//                 simulationEnabled
//                   ? "#DC2626"
//                   : "#059669"
//               }
//               disabled={
//                 !simulationEnabled &&
//                 (!geofence || !joined)
//               }
//               onClick={
//                 simulationEnabled
//                   ? stopSimulation
//                   : beginSimulation
//               }
//             />

//             <ActionButton
//               title={
//                 socketConnected
//                   ? "Disconnect"
//                   : "Reconnect"
//               }
//               color="#475569"
//               onClick={() => {
//                 if (socket.connected) {
//                   socket.disconnect();
//                 } else {
//                   socket.connect();
//                 }
//               }}
//             />

//             <ActionButton
//               title={
//                 mySOS
//                   ? "Clear SOS"
//                   : "Test SOS"
//               }
//               color="#DC2626"
//               disabled={!joined}
//               onClick={toggleSOS}
//             />
//           </div>

//           {simulationEnabled && (
//             <>
//               <div
//                 style={{
//                   display: "flex",
//                   gap: 8,
//                   flexWrap: "wrap",
//                   marginTop: 14,
//                 }}
//               >
//                 <ActionButton
//                   title="Same Location"
//                   color="#059669"
//                   onClick={() =>
//                     simulateDistance(0)
//                   }
//                 />

//                 <ActionButton
//                   title="Inside"
//                   color="#16A34A"
//                   onClick={() =>
//                     simulateDistance(
//                       Math.round(radius / 2)
//                     )
//                   }
//                 />

//                 <ActionButton
//                   title="Boundary"
//                   color="#D97706"
//                   onClick={() =>
//                     simulateDistance(radius)
//                   }
//                 />

//                 <ActionButton
//                   title="Outside"
//                   color="#CA8A04"
//                   onClick={() =>
//                     simulateDistance(
//                       radius + 150
//                     )
//                   }
//                 />

//                 <ActionButton
//                   title="Far Away"
//                   color="#DC2626"
//                   onClick={() =>
//                     simulateDistance(
//                       radius + 1000
//                     )
//                   }
//                 />

//                 <ActionButton
//                   title="Return"
//                   color="#2563EB"
//                   onClick={() =>
//                     simulateDistance(30)
//                   }
//                 />

//                 <ActionButton
//                   title={
//                     moving
//                       ? "Pause Movement"
//                       : "Auto Move"
//                   }
//                   color="#7C3AED"
//                   onClick={() =>
//                     setMoving(
//                       (previous) => !previous
//                     )
//                   }
//                 />
//               </div>

//               <div
//                 style={{
//                   display: "flex",
//                   gap: 15,
//                   alignItems: "center",
//                   marginTop: 15,
//                   flexWrap: "wrap",
//                 }}
//               >
//                 <input
//                   type="range"
//                   min={0}
//                   max={10000}
//                   step={5}
//                   value={distance}
//                   style={{ width: 300 }}
//                   onChange={(event) =>
//                     simulateDistance(
//                       Number(event.target.value)
//                     )
//                   }
//                 />

//                 <strong>
//                   Simulated offset · {distance} m
//                 </strong>

//                 <span>
//                   {moving
//                     ? "Moving"
//                     : "Stationary"}
//                 </span>
//               </div>
//             </>
//           )}
//         </div>
//       )}

//       {/* MAP CONTROLS */}

//       <div
//         style={{
//           padding: 12,
//           display: "flex",
//           gap: 10,
//           alignItems: "center",
//           flexWrap: "wrap",
//           background: "#F8FAFC",
//         }}
//       >
//         <ActionButton
//           title="My Location"
//           onClick={recenter}
//         />

//         <ActionButton
//           title="Focus Leader"
//           color="#7C3AED"
//           disabled={!geofence}
//           onClick={focusLeader}
//         />

//         {canAdjustGeofence && geofence && (
//           <>
//             <strong>
//               👑 Leader Controls
//             </strong>

//             <ActionButton
//               title="− 50 m"
//               color="#7C3AED"
//               disabled={
//                 radiusUpdating ||
//                 radius <= MIN_RADIUS
//               }
//               onClick={() =>
//                 changeRadius(-RADIUS_STEP)
//               }
//             />

//             <strong>
//               {radiusUpdating
//                 ? "Updating…"
//                 : radius + " m"}
//             </strong>

//             <ActionButton
//               title="+ 50 m"
//               color="#7C3AED"
//               disabled={
//                 radiusUpdating ||
//                 radius >= MAX_RADIUS
//               }
//               onClick={() =>
//                 changeRadius(RADIUS_STEP)
//               }
//             />
//           </>
//         )}
//       </div>

//       {/* MAP AND SIDEBAR */}

//       <div
//         style={{
//           display: "flex",
//           flex: 1,
//           minHeight: 500,
//           flexWrap: "wrap",
//         }}
//       >
//         {/* LEAFLET MAP */}

//         <div
//           style={{
//             flex: "1 1 420px",
//             minHeight: 500,
//           }}
//         >
//           <MapContainer
//             center={[center.lat, center.lng]}
//             zoom={14}
//             style={{
//               width: "100%",
//               height: "100%",
//               minHeight: 500,
//             }}
//           >
//             <TileLayer
//               attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
//               url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
//             />

//             <Recenter point={cameraTarget} />

//             {/* TRIP ROUTE */}

//             {route.length > 1 && (
//               <Polyline
//                 positions={route.map(
//                   (point) =>
//                     [
//                       point.lat,
//                       point.lng,
//                     ] as [number, number]
//                 )}
//                 pathOptions={{
//                   color: "#2563EB",
//                   weight: 6,
//                 }}
//               />
//             )}

//             {/* SHARED GEOFENCE */}

//             {geofence &&
//               leadership?.phase === "ACTIVE" && (
//                 <Circle
//                   center={[
//                     geofence.lat,
//                     geofence.lng,
//                   ]}
//                   radius={geofence.radius}
//                   pathOptions={{
//                     color: mineOutside
//                       ? "#EAB308"
//                       : "#059669",

//                     fillColor: mineOutside
//                       ? "#FACC15"
//                       : "#10B981",

//                     fillOpacity: 0.12,

//                     weight: 3,
//                   }}
//                 />
//               )}

//             {/* CURRENT LAPTOP */}

//             {fix && (
//               <Marker
//                 position={[
//                   fix.latitude,
//                   fix.longitude,
//                 ]}
//                 icon={currentIcon}
//               >
//                 <Popup>
//                   <strong>This laptop</strong>

//                   <br />

//                   {simulationEnabled
//                     ? "Simulated GPS"
//                     : "Real GPS"}

//                   <br />

//                   {mySOS
//                     ? "SOS active"
//                     : mineOutside
//                       ? "Outside geofence"
//                       : "Tracking"}
//                 </Popup>
//               </Marker>
//             )}

//             {/* GROUP MEMBERS */}

//             {others.map((member) => {
//               const id = member.userId ?? "";

//               const stale =
//                 now - member.receivedAt >
//                 GPS_STALE_MS;

//               const leader =
//                 leadership?.leaderId === id;

//               const outside =
//                 member.isOutside &&
//                 leadership?.phase === "ACTIVE" &&
//                 now - (checkedAt[id] ?? 0) <=
//                   GPS_STALE_MS;

//               const icon = sosUsers[id]
//                 ? icons.sos
//                 : stale
//                   ? icons.stale
//                   : leader
//                     ? leadership?.isTemporary
//                       ? icons.temporary
//                       : icons.leader
//                     : outside
//                       ? icons.outside
//                       : leadership?.phase !==
//                             "ACTIVE" ||
//                           now -
//                             (checkedAt[id] ?? 0) >
//                             GPS_STALE_MS
//                         ? icons.stale
//                         : icons.normal;

//               return (
//                 <Marker
//                   key={member.socketId}
//                   position={[
//                     member.coords.lat,
//                     member.coords.lng,
//                   ]}
//                   icon={icon}
//                 >
//                   <Popup>
//                     <strong>
//                       {member.username}
//                     </strong>

//                     <br />

//                     {sosUsers[id]
//                       ? "Emergency SOS"
//                       : stale
//                         ? "Last known position"
//                         : leader
//                           ? "Group leader"
//                           : outside
//                             ? "Outside geofence"
//                             : "Tracking"}
//                   </Popup>
//                 </Marker>
//               );
//             })}
//           </MapContainer>
//         </div>

//         {/* SIDEBAR */}

//         <div
//           style={{
//             width: 280,
//             padding: 16,
//             background: "#FFFFFF",
//             overflowY: "auto",
//             borderLeft:
//               "1px solid #E2E8F0",
//           }}
//         >
//           <h3 style={{ marginTop: 0 }}>
//             Group Members ({onlineCount})
//           </h3>

//           <div
//             style={{
//               padding: 12,
//               background: "#EFF6FF",
//               borderRadius: 10,
//               marginBottom: 12,
//             }}
//           >
//             <strong>You · Laptop</strong>

//             <div
//               style={{
//                 fontSize: 13,
//                 marginTop: 5,
//               }}
//             >
//               {isTemporaryLeader
//                 ? "👑 Temporary Leader"
//                 : isCurrentLeader
//                   ? "👑 Original Leader"
//                   : "Group Member"}
//             </div>

//             <div style={{ marginTop: 5 }}>
//               {mySOS
//                 ? "🔴 SOS Active"
//                 : mineOutside
//                   ? "🟡 Outside"
//                   : fix
//                     ? "🟢 GPS Active"
//                     : "Waiting for GPS"}
//             </div>
//           </div>

//           {others.map((member) => {
//             const id = member.userId ?? "";

//             const stale =
//               now - member.receivedAt >
//               GPS_STALE_MS;

//             const leader =
//               leadership?.leaderId === id;

//             const evaluated =
//               leadership?.phase === "ACTIVE" &&
//               now - (checkedAt[id] ?? 0) <=
//                 GPS_STALE_MS;

//             return (
//               <div
//                 key={member.socketId}
//                 onClick={() =>
//                   setCameraTarget({
//                     ...member.coords,
//                   })
//                 }
//                 style={{
//                   padding: 12,
//                   background: "#F8FAFC",
//                   borderRadius: 10,
//                   marginBottom: 10,
//                   cursor: "pointer",
//                 }}
//               >
//                 <strong>
//                   {member.username}
//                 </strong>

//                 <div
//                   style={{
//                     fontSize: 13,
//                     marginTop: 6,
//                   }}
//                 >
//                   {sosUsers[id]
//                     ? "🔴 SOS Active"
//                     : stale
//                       ? "⚪ GPS Stale"
//                       : leader
//                         ? leadership?.isTemporary
//                           ? "👑 Temporary Leader"
//                           : "👑 Original Leader"
//                         : !evaluated
//                           ? "⚪ Checking fence"
//                           : member.isOutside
//                             ? "🟡 Outside"
//                             : "🟢 Inside"}
//                 </div>
//               </div>
//             );
//           })}

//           <hr />

//           <h4>GPS Information</h4>

//           <div
//             style={{
//               fontSize: 13,
//               lineHeight: 1.8,
//             }}
//           >
//             <div>
//               Mode ·{" "}
//               {simulationEnabled
//                 ? "Simulation"
//                 : "Browser GPS"}
//             </div>

//             <div>
//               Lat ·{" "}
//               {fix?.latitude.toFixed(6) ?? "—"}
//             </div>

//             <div>
//               Lng ·{" "}
//               {fix?.longitude.toFixed(6) ?? "—"}
//             </div>

//             <div>
//               Accuracy ·{" "}
//               {fix?.accuracy != null
//                 ? Math.round(fix.accuracy) + " m"
//                 : "—"}
//             </div>
//           </div>

//           <hr />

//           <h4>Socket Events</h4>

//           {events.length === 0 && (
//             <small>Waiting for events…</small>
//           )}

//           {events.map((event, index) => (
//             <div
//               key={index}
//               style={{
//                 fontFamily: "monospace",
//                 fontSize: 11,
//                 padding: "6px 0",
//                 color: "#475569",
//                 borderBottom:
//                   "1px solid #E2E8F0",
//                 overflowWrap: "anywhere",
//               }}
//             >
//               {event}
//             </div>
//           ))}

//           <div
//             style={{
//               marginTop: 15,
//               fontSize: 12,
//               color: "#64748B",
//             }}
//           >
//             {message}
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }




import {
  useEffect,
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
          background: icon.color,
          borderRadius: "50%",
          border: "3px solid white",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0px 3px 12px #0005",
          fontWeight: 900,
          fontSize:
            icon.symbol === "SOS" ? 12 : 21,
          color:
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