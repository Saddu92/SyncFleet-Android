import type { Location } from "./location";

export type Trip = {
  code: string;
  source: Location;
  destination: Location;
  createdBy: string;
  members: string[];
};