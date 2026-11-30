import { useEffect, useMemo, useState } from "react";
import type { LatLng } from "@shared/schemas/route";
import {
  readPlaces,
  searchPlaces,
  type PlaceIndex,
  type PlacesFile,
} from "./search";

let loading: Promise<PlaceIndex> | null = null;

/** The streets, house numbers and landmarks, fetched once, when first needed. */
export function loadPlaces() {
  loading ??= import("./places.json").then((module) =>
    readPlaces(module.default as unknown as PlacesFile),
  );
  return loading;
}

/**
 * The places matching `query`, best first. The list loads the first time
 * the query is not empty; until then, and while it loads, `ready` is false.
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

  const results = useMemo(
    () => (places ? searchPlaces(places, query, { near }) : []),
    [places, query, near],
  );
  return { ready: places !== null, results };
}
