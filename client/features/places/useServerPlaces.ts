import type { PlacesResponse } from "@shared/schemas/places";
import type { LatLng } from "@shared/schemas/route";
import { api } from "../../lib/api";
import { useServerSearch } from "./serverPlaces";

export { mergePlaces, toPlace } from "./serverPlaces";

/** The server's search over the whole country, from the web app. */
export function useServerPlaces(query: string, near?: LatLng | null) {
  return useServerSearch(query, near, (params, signal) =>
    api<PlacesResponse>(`/api/places?${params}`, { signal }),
  );
}
