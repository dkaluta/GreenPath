import type { WhereResponse } from "@shared/schemas/where";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type RefObject } from "react";
import { api } from "../../lib/api";
import { DEFAULT_CENTER } from "./defaults";
import type { MapHandle } from "./MapView";
import type { LngLat } from "./overlays";

/*
 * Where a map opens. Every screen makes its own map, so without this each
 * one started in Givatayim (DEFAULT_CENTER) and then panned to where it was
 * going. Instead the maps share one view: a new map opens where the last
 * one was left, and the very first opens roughly where the person is, from
 * their IP address (GET /api/where), until the browser gives a real
 * location. Givatayim is only the last resort.
 */

export type MapViewState = { center: LngLat; zoom: number };

const STORAGE_KEY = "greenpath.mapView";

let current: MapViewState | null = readSaved();

function readSaved(): MapViewState | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "");
    if (
      saved &&
      typeof saved === "object" &&
      "center" in saved &&
      "zoom" in saved &&
      Array.isArray(saved.center) &&
      saved.center.length === 2 &&
      saved.center.every((n) => typeof n === "number" && Number.isFinite(n)) &&
      typeof saved.zoom === "number"
    ) {
      return { center: [saved.center[0], saved.center[1]], zoom: saved.zoom };
    }
  } catch {
    // Nothing saved, or storage is off.
  }
  return null;
}

/** The view the last map was left at, or null on a first visit. */
export function lastView(): MapViewState | null {
  return current;
}

/** Called by every map when it stops moving. */
export function rememberView(view: MapViewState) {
  current = view;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(view));
  } catch {
    // Storage is off: remembered for this page only.
  }
}

/** Roughly where the person is, by IP; asked once per page load. */
export function useRoughLocation() {
  return useQuery({
    queryKey: ["where"],
    queryFn: ({ signal }) => api<WhereResponse>("/api/where", { signal }),
    staleTime: Infinity,
    retry: false,
  });
}

/** How close the rough location opens: a town, not a street. */
const ROUGH_ZOOM = 14;

/**
 * On a first visit, when the map opened in Givatayim for want of anything
 * better, moves it to the rough location as soon as that arrives, unless
 * the person has moved the map meanwhile.
 */
export function useOpenNearby(mapRef: RefObject<MapHandle | null>) {
  const [firstVisit] = useState(() => lastView() === null);
  const rough = useRoughLocation();
  const point = firstVisit ? rough.data?.point : null;
  useEffect(() => {
    if (!point) return;
    const map = mapRef.current?.getMap();
    if (!map) return;
    const here = map.getCenter();
    const untouched =
      Math.abs(here.lng - DEFAULT_CENTER[0]) < 1e-6 &&
      Math.abs(here.lat - DEFAULT_CENTER[1]) < 1e-6;
    if (untouched)
      map.jumpTo({ center: [point.lng, point.lat], zoom: ROUGH_ZOOM });
  }, [point, mapRef]);
}
