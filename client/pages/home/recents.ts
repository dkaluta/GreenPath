import type { Place } from "../../features/places/search";

/**
 * The last few destinations chosen, kept on this device only. Nothing here
 * is sent anywhere.
 */

const KEY = "greenpath.recents";
const MAX = 5;

export function readRecents(): Place[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    // Older versions kept the typed text; those are dropped.
    return Array.isArray(value) ? value.filter(isPlace) : [];
  } catch {
    return [];
  }
}

/** Adds a place to the front, without duplicates, and returns the list. */
export function addRecent(place: Place): Place[] {
  const next = [place, ...readRecents().filter((p) => p.id !== place.id)].slice(
    0,
    MAX,
  );
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing can refuse storage. The search still works.
  }
  return next;
}

function isPlace(value: unknown): value is Place {
  if (typeof value !== "object" || value === null) return false;
  const place = value as Partial<Place>;
  return (
    typeof place.id === "string" &&
    typeof place.city === "string" &&
    typeof place.lat === "number" &&
    typeof place.lng === "number" &&
    typeof place.name?.he === "string"
  );
}
