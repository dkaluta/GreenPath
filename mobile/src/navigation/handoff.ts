import type { NavigationState } from "@client/features/routes/navigation";
import { startWalk } from "@client/features/walks/session";

/*
 * The route chosen on /route, handed to /navigate. Screen parameters are
 * text, and a route is a few hundred points, so it waits here instead:
 * the web passes the same NavigationState as location state.
 */

/**
 * The web's NavigationState, and whether the route is מסלול הגילוי (the
 * free walk's last loop), which prompts for trees much more often.
 */
export type WalkState = NavigationState & { discovery?: boolean };

let pending: WalkState | null = null;

/** "Let's go": the route for /navigate, and a new walk for /summary. */
export function handOff(state: WalkState) {
  pending = state;
  startWalk(state.route.shade);
}

/** The route to navigate, or null when the screen was opened without one. */
export function takeHandOff(): WalkState | null {
  return pending;
}
