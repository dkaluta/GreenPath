import type { PlaceHit, PlacesResponse } from "@shared/schemas/places";
import type { LatLng } from "@shared/schemas/route";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { landmarkKind } from "@shared/landmarks";
import {
  isLandmarkKind,
  normalize,
  placeTown,
  type LandmarkKind,
  type Place,
} from "./search";

/*
 * The server's search over the whole country (GET /api/places): streets,
 * addresses with house numbers, and places, wherever routes go. It adds to
 * the on-device list of the bundled cities' streets (usePlaceSearch.ts).
 * What is typed is sent to our server for this; it is not logged. When the
 * server has no search (503), this finds nothing and the device's list is
 * all there is. See docs/07-country-routing.markdown.
 */

/** Asks GET /api/places, with the `q` and `near` given: each app has its own client. */
export type FetchPlaces = (
  params: URLSearchParams,
  signal: AbortSignal,
) => Promise<PlacesResponse>;

/** Wait this long after the last key before asking. */
const DEBOUNCE_MS = 250;

export function useServerSearch(
  query: string,
  near: LatLng | null | undefined,
  fetchPlaces: FetchPlaces,
) {
  const text = useDebounced(query.trim(), DEBOUNCE_MS);
  const nearParam = near
    ? `${near.lat.toFixed(3)},${near.lng.toFixed(3)}`
    : undefined;
  const result = useQuery({
    queryKey: ["places", text, nearParam],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ q: text });
      if (nearParam) params.set("near", nearParam);
      return fetchPlaces(params, signal);
    },
    enabled: text.length >= 2,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  return result.data?.places.map(toPlace) ?? [];
}

/** A search hit as the picker's Place: an address's number in its name. */
export function toPlace(hit: PlaceHit): Place {
  const withNumber = (name: string) =>
    name && hit.number ? `${name} ${hit.number}` : name;
  return {
    id: `server:${hit.id}`,
    city: "",
    lat: hit.lat,
    lng: hit.lng,
    name: {
      he: withNumber(hit.name.he),
      en: withNumber(hit.name.en),
      ar: withNumber(hit.name.ar),
    },
    town: hit.town,
    kind: hit.kind === "place" ? "landmark" : hit.kind,
    landmark: hit.kind === "place" ? categoryKind(hit) : undefined,
  };
}

/** A place's kind from its OSM category ("railway=tram_stop"), if it has one. */
function categoryKind(hit: PlaceHit): LandmarkKind | undefined {
  const [key, value] = hit.category?.split("=") ?? [];
  if (!key || !value) return undefined;
  const kind = landmarkKind({ [key]: value, name: hit.name.he });
  return kind && isLandmarkKind(kind) ? kind : undefined;
}

/**
 * The device's results first, then the server's that are not the same
 * place, at most `limit`. The same place is the same Hebrew name within
 * about 200 m; for streets, the same name in the same town however far
 * apart, since a long street's two points can be a kilometre or more
 * apart.
 */
export function mergePlaces(
  local: readonly Place[],
  server: readonly Place[],
  limit = 8,
) {
  const merged = [...local];
  for (const place of server) {
    if (merged.length >= limit) break;
    if (!merged.some((other) => samePlace(other, place))) merged.push(place);
  }
  return merged.slice(0, limit);
}

function samePlace(a: Place, b: Place) {
  if (normalize(a.name.he) !== normalize(b.name.he)) return false;
  if (isStreet(a) && isStreet(b)) {
    const town = normalize(placeTown(a, "he"));
    if (town && town === normalize(placeTown(b, "he"))) return true;
  }
  return Math.abs(a.lat - b.lat) < 0.002 && Math.abs(a.lng - b.lng) < 0.002;
}

/** Older recents have no kind: they are streets. */
function isStreet(place: Place) {
  return (place.kind ?? "street") === "street";
}

function useDebounced<T>(value: T, ms: number) {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setCurrent(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return current;
}
