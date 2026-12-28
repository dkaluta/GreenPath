import { readNavigationState, type NavigationState } from "./navigation";

/*
 * The route being walked, kept while the person is off the navigation
 * screen: checking a tree, reporting, at the camera. Those come back to
 * /navigate without a route in the location state, and the walk goes on
 * from where it was.
 *
 * In sessionStorage, as a phone may drop the tab while the camera is open.
 * The home map and the summary clear it: there the walk is over.
 */

const KEY = "greenpath.route";

/** With it, how far along the route the person had got, in metres. */
export type KeptRoute = NavigationState & { along?: number };

export function keepRoute(route: KeptRoute) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(route));
  } catch {
    // Private mode or a full store: the route just is not there to return to.
  }
}

export function readKeptRoute(): KeptRoute | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw
      ? (readNavigationState(JSON.parse(raw)) as KeptRoute | null)
      : null;
  } catch {
    return null;
  }
}

export function clearKeptRoute() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Back from a check: to the walk, or to the home map when there is none. */
export function afterCheck(): "/navigate" | "/" {
  return readKeptRoute() ? "/navigate" : "/";
}
