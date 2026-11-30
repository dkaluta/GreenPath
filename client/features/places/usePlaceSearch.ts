import { useEffect, useMemo, useState } from "react";
import type { LatLng } from "@shared/schemas/route";
import {
  readPlaces,
  searchPlaces,
  type PlaceIndex,
  type PlacesFile,
} from "./search";
import { mergePlaces, useServerPlaces } from "./useServerPlaces";

let loading: Promise<PlaceIndex> | null = null;

/** The streets, house numbers and landmarks, fetched once, when first needed. */
export function loadPlaces() {
  loading ??= import("./places.json").then((module) =>
    readPlaces(module.default as unknown as PlacesFile),
  );
  return loading;
}

/**
 * The places matching `query`, best first: the bundled cities' streets from
 * the device, then the server's search over the whole country
 * (useServerPlaces.ts). The device's list loads the first time the query is
 * not empty; until then, and while it loads, `ready` is false.
 */
export function usePlaceSearch(query: string, near?: LatLng | null) {
  const [places, setPlaces] = useState<PlaceIndex | null>(null);
  const wanted = query.trim() !== "";

  useEffect(() => {
    if (!wanted || places) return;
    let current = true;
    loadPlaces().then(
      (loaded) => {
        if (current) setPlaces(loaded);
      },
      (error: unknown) => console.warn("Could not load the places", error),
    );
    return () => {
      current = false;
    };
  }, [wanted, places]);

  const server = useServerPlaces(query, near);
  const results = useMemo(
    () =>
      mergePlaces(places ? searchPlaces(places, query, { near }) : [], server),
    [places, query, near, server],
  );
  return { ready: places !== null, results };
}
