
import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { API_URL } from "../constants/config";
import { api } from "../services/api";
import { getUser } from "../services/storage";
import { socket } from "../services/socket";

type Point = { lat: number; lng: number };
type Member = { id: string; name: string; point: Point };

const markerIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

function Recenter({ point }: { point: Point | null }) {
  const map = useMap();
  useEffect(() => {
    if (point) map.setView([point.lat, point.lng], 14);
  }, [point, map]);
  return null;
}

export default function TripLeafletMap({ code }: { code: string }) {
  const [center, setCenter] = useState<Point>({ lat: 19.076, lng: 72.8777 });
  const [myLocation, setMyLocation] = useState<Point | null>(null);
  const [route, setRoute] = useState<Point[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [tripName, setTripName] = useState("SyncFleet Trip");
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState("Loading trip…");
  const cleanupRef = useRef<(() => void) | null>(null);
  const currentUserIdRef = useRef<string | null>(null);

  // Load the trip and route.
  useEffect(() => {
    let cancelled = false;

    async function loadTrip() {
      try {
        // This endpoint is protected. Use the shared Axios client so the
        // saved bearer token is attached on web as well as native.
        const response = await api.get(
          `/room/${encodeURIComponent(code)}`
        );

        const json = response.data;
        const trip = json.room ?? json.data?.room ?? json.data ?? json;

        if (cancelled) return;
        setTripName(trip.name || trip.roomName || "SyncFleet Trip");

        const source = trip.source;
        const destination = trip.destination;

        if (source?.lat != null && source?.lon != null) {
          const start = { lat: Number(source.lat), lng: Number(source.lon) };
          setCenter(start);

          if (destination?.lat != null && destination?.lon != null) {
            const end = { lat: Number(destination.lat), lng: Number(destination.lon) };
            const directions = await fetch(
              `${API_URL}/ors/directions?startLat=${start.lat}&startLng=${start.lng}&endLat=${end.lat}&endLng=${end.lng}`
            );

            if (directions.ok) {
              const data = await directions.json();
              const points: Point[] = (data.route ?? []).map(
                (p: number[]) => ({ lat: Number(p[0]), lng: Number(p[1]) })
              );
              if (!cancelled) setRoute(points);
            }
          }
        }

        if (!cancelled) setMessage("Map ready");
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "Unable to load trip");
        }
      }
    }

    loadTrip();
    return () => { cancelled = true; };
  }, [code]);

  // Browser location. Geolocation requires localhost or a secure (HTTPS) context.
  useEffect(() => {
    if (!navigator.geolocation) {
      setMessage("Browser location is unavailable; map can still be used.");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setMyLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => setMessage(`Map loaded; location unavailable: ${error.message}`),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Join the trip's Socket.IO room.
  useEffect(() => {
    let active = true;

    async function connectToTrip() {
      const user = await getUser();
      if (!active) return;

      if (!user?.id || !user?.name) {
        setMessage("Please log in to join this trip.");
        return;
      }
      currentUserIdRef.current = user.id;

      const onConnect = () => {
        setConnected(true);
        socket.emit("join-room", {
          roomCode: code,
          username: user.name,
          userId: user.id,
        });
      };

      const onDisconnect = () => setConnected(false);

      const onLocation = (data: any) => {
        if (!data?.coords) return;

        const lat = Number(data.coords.lat);
        const lng = Number(data.coords.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        // A user may have this trip open on both laptop and phone. Treat
        // their other sessions as the same user so they don't get a second pin.
        if (
          (data.socketId && data.socketId === socket.id) ||
          (data.userId && data.userId === currentUserIdRef.current)
        ) return;

        const id = String(data.socketId || data.userId || data.username || "member");
        setMembers((previous) => [
          ...previous.filter((member) => member.id !== id),
          {
            id,
            name: data.username || "Trip member",
            point: { lat, lng },
          },
        ]);
      };

      socket.on("connect", onConnect);
      socket.on("disconnect", onDisconnect);
      socket.on("location-update", onLocation);

      cleanupRef.current = () => {
        socket.off("connect", onConnect);
        socket.off("disconnect", onDisconnect);
        socket.off("location-update", onLocation);
      };

      if (!socket.connected) socket.connect();
      else onConnect();
    }

    connectToTrip().catch((error) => {
      setMessage(error instanceof Error ? error.message : "Socket connection failed");
    });

    return () => {
      active = false;
      cleanupRef.current?.();
      cleanupRef.current = null;
      socket.disconnect();
    };
  }, [code]);

  // Share this laptop's location with other trip members.
  useEffect(() => {
    if (connected && myLocation) {
      socket.emit("location-update", {
        roomCode: code,
        coords: { lat: myLocation.lat, lng: myLocation.lng },
      });
    }
  }, [connected, myLocation, code]);

  return (
    <div style={{ height: "100%", minHeight: 500, display: "flex", flexDirection: "column" }}>
      <div style={{ padding: 12, background: "#fff", fontFamily: "sans-serif" }}>
        <strong>{tripName}</strong>
        <div>Trip code: {code}</div>
        <div>{connected ? "🟢 Connected" : "🟠 Connecting"} · Other members: {members.length}</div>
        <small>{message}</small>
      </div>

      <div style={{ flex: 1, minHeight: 420 }}>
        <MapContainer
          center={[center.lat, center.lng]}
          zoom={12}
          style={{ width: "100%", height: "100%" }}
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <Recenter point={myLocation} />

          {route.length > 0 && (
            <Polyline
              positions={route.map((p) => [p.lat, p.lng] as [number, number])}
              pathOptions={{ color: "#2563eb", weight: 5 }}
            />
          )}

          {myLocation && (
            <Marker position={[myLocation.lat, myLocation.lng]} icon={markerIcon}>
              <Popup>This laptop</Popup>
            </Marker>
          )}

          {members.map((member) => (
            <Marker
              key={member.id}
              position={[member.point.lat, member.point.lng]}
              icon={markerIcon}
            >
              <Popup>{member.name}</Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}
