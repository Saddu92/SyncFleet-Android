import { api } from "./api";
import type { Location } from "../types/location";

type GeocodingResponse = {
  lat: number;
  lng: number;
  displayName: string;
};

export const geocodeLocation = async (
  searchText: string
): Promise<Location> => {
  const response = await api.get<GeocodingResponse>(
    "/ors/geocode",
    {
      params: {
        text: searchText.trim(),
      },
    }
  );

  const result = response.data;

  return {
    displayName: result.displayName,
    lat: result.lat,
    lon: result.lng,
  };
};