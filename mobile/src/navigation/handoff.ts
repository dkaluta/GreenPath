import type { NavigationState } from "@client/features/routes/navigation";

/*
 * The route chosen on /route, handed to /navigate. Screen parameters are
 * text, and a route is a few hundred points, so it waits here instead:
 * the web passes the same NavigationState as location state.
 */

let pending: NavigationState | null = null;

export function handOff(state: NavigationState) {
  pending = state;
}

/** The route to navigate, or null when the screen was opened without one. */
export function takeHandOff(): NavigationState | null {
  return pending;
}
