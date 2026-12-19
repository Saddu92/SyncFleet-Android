import { api } from "./api";

type LocationInput = {
  displayName: string;
  lat: number;
  lon: number;
};

export const createRoom = async (
  name: string,
  source: LocationInput,
  destination: LocationInput
) => {
  const response = await api.post("/room/createRoom", {
    name,
    source,
    destination,
  });
  return response.data;
};

export const joinRoom = async (code: string) => {
  const response = await api.post("/room/joinRoom", {
    code: code.trim().toUpperCase(),
  });
  return response.data;
};

export const getMyRooms = async (signal?: AbortSignal) => {
  const response = await api.get("/room/myRooms", {
    signal,
    timeout: 15000,
  });
  return response.data;
};

export const getRoomByCode = async (code: string) => {
  const response = await api.get(
    `/room/${encodeURIComponent(code)}`
  );
  return response.data;
};

