import { useSyncExternalStore } from "react";

/*
 * Demo mode, for showing the app live: it adds the made-up trees of
 * shared/demo.ts to the map. Off unless turned on, and kept on this device
 * only (localStorage; on the phone, the localStorage expo-sqlite provides).
 * The server is only asked for the class's level-up (./classLevelUp.ts) and
 * told, with a photo to identify, that it is on (./recognise.ts).
 *
 * Turning it on and off is hidden: on the web, ?demo=1 or ?demo=0 in the
 * address, or holding the map legend; on the phone, holding the "report a
 * tree" button, or greenpath://?demo=1.
 */

export const DEMO_STORAGE_KEY = "greenpath:demo";

const listeners = new Set<() => void>();
let cached: boolean | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function isDemoMode(): boolean {
  if (cached === null) {
    try {
      cached = storage()?.getItem(DEMO_STORAGE_KEY) === "1";
    } catch {
      cached = false;
    }
  }
  return cached;
}

export function setDemoMode(on: boolean) {
  try {
    if (on) storage()?.setItem(DEMO_STORAGE_KEY, "1");
    else storage()?.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Not saved, but on for this visit all the same.
  }
  if (cached === on) return;
  cached = on;
  for (const listener of listeners) listener();
}

export function toggleDemoMode() {
  setDemoMode(!isDemoMode());
}

export function subscribeDemoMode(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether demo mode is on; re-renders when it changes. */
export function useDemoMode(): boolean {
  return useSyncExternalStore(subscribeDemoMode, isDemoMode, () => false);
}

/**
 * Reads ?demo=1 (on) or ?demo=0 (off) from a query string. Returns the
 * setting it asks for, or null when it asks for none.
 */
export function demoParam(search: string): boolean | null {
  const value = new URLSearchParams(search).get("demo");
  if (value === null) return null;
  if (["1", "on", "true", ""].includes(value)) return true;
  if (["0", "off", "false"].includes(value)) return false;
  return null;
}

/**
 * Applies ?demo= from the page's address, then takes it out of the
 * address, so a shared link or a screenshot does not give it away.
 */
export function applyDemoParam(location: Location, history: History) {
  const wanted = demoParam(location.search);
  if (wanted === null) return;
  setDemoMode(wanted);
  const params = new URLSearchParams(location.search);
  params.delete("demo");
  const search = params.toString();
  history.replaceState(
    history.state,
    "",
    `${location.pathname}${search ? `?${search}` : ""}${location.hash}`,
  );
}

/** Forgets the cached value; for tests. */
export function resetDemoModeCache() {
  cached = null;
}
