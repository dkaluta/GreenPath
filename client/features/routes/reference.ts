import type { Route } from "@shared/schemas/route";
import type { MapLine } from "../map/overlays";

/*
 * The short route (המסלול הקצר), for comparison only. Reviewers at the
 * mid-course talk questioned offering it: the point of the app is the
 * shade. So it is not a card to choose any more but a thin grey line on
 * the map and one sentence under the cards ("4 min faster, 17% less
 * shade"), and the shady routes stay the ones to pick.
 */

export type SplitRoutes = {
  /** The routes to choose from, in the server's order. */
  choices: Route[];
  /** The short route, to compare with; null when there is none to show. */
  reference: Route | null;
};

/**
 * The routes to choose from and the one to compare with. The server marks
 * the shortest walk to a destination "fastest" (free walks have none).
 * When it is the only route, it stays a choice: there is nothing else to
 * walk.
 */
export function splitRoutes(routes: Route[]): SplitRoutes {
  const reference = routes.find((route) => route.kind === "fastest") ?? null;
  if (!reference || routes.length < 2)
    return { choices: routes, reference: null };
  return {
    choices: routes.filter((route) => route !== reference),
    reference,
  };
}

/**
 * The short route as a map line, drawn under the others. Its id is not
 * "<route id>:<n>", so tapping it chooses nothing.
 */
export function referenceLine(route: Route): MapLine {
  return {
    id: `reference:${route.id}`,
    coordinates: route.geometry.coordinates,
    kind: "reference",
  };
}

/**
 * What the short route saves and costs against the chosen one: whole
 * minutes faster (0 or more) and percentage points of shade it lacks
 * (negative when it has more).
 */
export function compareWithReference(chosen: Route, reference: Route) {
  return {
    fasterS: Math.max(0, chosen.duration_s - reference.duration_s),
    lessShade: chosen.shade - reference.shade,
  };
}
