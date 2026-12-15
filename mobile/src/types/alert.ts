export type AlertType =
  | "STOP"
  | "DELAY"
  | "BREAKDOWN"
  | "SOS"
  | "GEOFENCE"
  | "HAZARD";

export type Alert = {
  id: string;
  type: AlertType;
  message: string;
  userId: string;
  timestamp: number;
};