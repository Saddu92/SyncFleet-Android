import { io } from "socket.io-client";

import { API_URL } from "../constants/config";

const SOCKET_URL = API_URL.replace(
  /\/api\/?$/,
  ""
);

// ==========================================
// SOCKET CONNECTION
// ==========================================

export const socket = io(SOCKET_URL, {
  autoConnect: false,

  transports: [
    "websocket",
    "polling",
  ],
});

// ==========================================
// CONNECTION EVENTS
// ==========================================

socket.on("connect", () => {
  if (__DEV__) {
    console.log("🟢 Socket connected");
  }
});

socket.on("connect_error", (error) => {
  if (__DEV__) {
    console.log(
      "Socket connection error:",
      error.message
    );
  }
});

// ==========================================
// DISCONNECT DURING LOGOUT
// ==========================================

export function disconnectSocket() {
  socket.disconnect();

  socket.auth = {};

  // Discard unsent events from the old session

  socket.sendBuffer.length = 0;

  if (__DEV__) {
    console.log(
      "🔴 Socket session disconnected"
    );
  }
}