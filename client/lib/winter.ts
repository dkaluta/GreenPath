import type { RoutePreference } from "@shared/schemas/route";
import { useSyncExternalStore } from "react";

/**
 * Winter mode: for cold days, the routes seek the sun instead of the shade.
 * The person turns it on or off in the app menu; the choice is kept on this
 * device in localStorage, like the theme (client/lib/theme.ts).
 *
 * It changes what the route screens ask the server for (`preference: "sun"`
 * on POST /api/routes), the labels ("% בשמש"), and the map: sunny stretches
 * are highlighted and shaded ones drawn cold. It also puts
 * `<html data-winter>` on the page, for any CSS that wants a winter look.
 *
 * In the cold months the home screen suggests it once a season
 * (`shouldSuggestWinter`), but it never turns itself on.
 */

const STORAGE_KEY = "greenpath.winter";
/** The season the suggestion was last answered in, e.g. "2026". */
const HINT_KEY = "greenpath.winterHint";

const listeners = new Set<() => void>();
let winter = read(STORAGE_KEY) === "on";
let hintAnswered = read(HINT_KEY) === winterSeason(new Date());

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    // Private browsing can refuse storage: winter mode starts off.
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not saved, but it still applies until the page is closed.
  }
}

function apply() {
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    if (winter) root.dataset.winter = "";
    else delete root.dataset.winter;
  }
  for (const listener of listeners) listener();
}

export function isWinter() {
  return winter;
}

export function setWinter(next: boolean) {
  winter = next;
  write(STORAGE_KEY, next ? "on" : null);
  // Choosing either way answers this season's suggestion.
  dismissWinterHint();
  apply();
}

/** What the route screens ask the server for. */
export function currentPreference(): RoutePreference {
  return winter ? "sun" : "shade";
}

/**
 * November to February: Israel's cold, rainy months, when a sunny street is
 * the pleasant one.
 */
export function isColdMonth(date: Date) {
  const month = date.getMonth();
  return month >= 10 || month <= 1;
}

/** One winter is one season: November 2026 to February 2027 is "2026". */
export function winterSeason(date: Date) {
  const year = date.getFullYear();
  return String(date.getMonth() <= 1 ? year - 1 : year);
}

export function dismissWinterHint() {
  hintAnswered = true;
  write(HINT_KEY, winterSeason(new Date()));
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** True in winter mode. Re-renders when it changes. */
export function useWinter(): boolean {
  return useSyncExternalStore(subscribe, isWinter);
}

/** The route preference, from winter mode. Re-renders when it changes. */
export function usePreference(): RoutePreference {
  return useSyncExternalStore(subscribe, currentPreference);
}

/**
 * True when the home screen should suggest winter mode: a cold month,
 * winter mode is off, and the suggestion was not answered this season.
 */
export function useWinterSuggestion(now = new Date()): boolean {
  const answered = useSyncExternalStore(subscribe, () => hintAnswered);
  const on = useWinter();
  return !on && !answered && isColdMonth(now);
}

apply();
