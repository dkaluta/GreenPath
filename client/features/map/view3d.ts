import { useSyncExternalStore } from "react";

/*
 * 2D or 3D: whether the map lies flat, as the Figma draws it, or tilts,
 * with the buildings and trees standing at their height. The person picks
 * it with the map's 2D/3D button (chrome.tsx, View3DButton), as in Apple
 * Maps; the choice is kept on this device. Turn-by-turn sets it back to 2D
 * as it opens, and the button tilts it from there. The phone app keeps
 * its choice the same way (expo-sqlite gives it localStorage).
 */

const STORAGE_KEY = "greenpath.map3d";

const listeners = new Set<() => void>();
// Read on first use: on the phone, localStorage is installed at start-up.
let solid: boolean | undefined;

function read(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    // Private browsing can refuse storage: start flat.
    return false;
  }
}

export function isMap3D() {
  solid ??= read();
  return solid;
}

export function setMap3D(next: boolean) {
  if (next === isMap3D()) return;
  solid = next;
  try {
    if (next) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Not saved, but it holds until the page is closed.
  }
  for (const listener of listeners) listener();
}

export function subscribeMap3D(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** Whether the map is in 3D, kept up to date. */
export function useMap3D() {
  return useSyncExternalStore(subscribeMap3D, isMap3D, () => false);
}
