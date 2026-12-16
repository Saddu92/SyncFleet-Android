// ==========================================
// TRIP TYPES
// ==========================================

export type Location = {
  displayName: string;
  lat: number;
  lon: number;
};

export type Trip = {
  name: string;
  code: string;
  source?: Location;
  destination?: Location;
};

// ==========================================
// LEADERSHIP TYPES
// ==========================================

export type LeadershipPhase =
  | "ACTIVE"
  | "RECONNECTING"
  | "STABILIZING"
  | "PAUSED";

export type LeadershipState = {
  roomCode: string;
  leaderId: string | null;
  originalLeaderId: string;
  isTemporary: boolean;
  phase: LeadershipPhase;
  deadline: number | null;
};

// ==========================================
// GEOFENCE TYPES
// ==========================================

export type Geofence = {
  lat: number;
  lng: number;
  radius: number;
};

export type GeofenceSnapshot = {
  roomCode: string;
  version: number;
  leaderId: string | null;
  radius: number;
  members: Record<string, "inside" | "outside">;
  sequences: Record<string, number>;
  checkedAt?: Record<string, number>;
  serverNow?: number;
};

export type GeofenceState = {
  roomCode: string;
  version: number;
  radius: number;
  leaderId: string | null;
  phase?: LeadershipPhase;
  centerTs?: number;
  center: {
    lat: number;
    lng: number;
  } | null;
};

export type GeofenceUpdate = {
  roomCode: string;
  userId: string;
  username?: string;
  isOutside: boolean;
  version: number;
  seq: number;
  distance?: number;
  radius?: number;
  checkedAt?: number;
  serverNow?: number;
};

export type GeofenceAlert = {
  roomCode: string;
  userId: string;
  username?: string;
  type: string;
  event: "EXIT" | "RETURN";
  message?: string;
  version: number;
  seq: number;
};

// ==========================================
// MEMBER TYPES
// ==========================================

export type MemberLocation = {
  socketId: string;

  userId?: string;

  username: string;

  coords: {
    lat: number;
    lng: number;
  };

  isCreator?: boolean;

  isOutside?: boolean;

  timestamp?: number;

  receivedAt: number;

  // Connection information

  isDisconnected?: boolean;

  disconnectedAt?: number;

  lastSeen?: number;
};

export type RoomMember = {
  socketId: string;

  userId?: string;

  username: string;

  isCreator?: boolean;

  online: boolean;

  disconnectedAt?: number;

  lastSeen?: number;
};  

// ==========================================
// NOTIFICATION TYPES
// ==========================================

export type Notice = {
  userId: string;
  kind: "EXIT" | "RETURN" | "ERROR";
  message: string;
};