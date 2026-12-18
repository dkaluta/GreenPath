import type { Route } from "@shared/schemas/route";
import type { MapLine } from "../map/overlays";
import { referenceLine } from "./reference";

/**
 * The routes as map lines, as Ready for dev draws them (1058:525): the
 * others green underneath, the chosen one yellow on top. Ids are
 * "<route id>:<n>". The short route, when given, lies thin and grey under
 * them all, to compare with (reference.ts).
 */
export function routeLines(
  routes: Route[],
  selected: Route | undefined,
  reference: Route | null = null,
): MapLine[] {
  const lines: MapLine[] = reference ? [referenceLine(reference)] : [];
  routes
    .filter((route) => route !== selected && route !== reference)
    .forEach((route) =>
      lines.push({
        id: `${route.id}:0`,
        coordinates: route.geometry.coordinates,
        kind: "option",
      }),
    );
  if (selected) {
    lines.push({
      id: `${selected.id}:0`,
      coordinates: selected.geometry.coordinates,
      kind: "chosen",
    });
  }
  return lines;
}
