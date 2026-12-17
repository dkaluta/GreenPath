import type { Route } from "@shared/schemas/route";
import type { MapLine } from "../map/overlays";

/**
 * The routes as map lines, as Ready for dev draws them (1058:525): the
 * others green underneath, the chosen one yellow on top. Ids are
 * "<route id>:<n>".
 */
export function routeLines(
  routes: Route[],
  selected: Route | undefined,
): MapLine[] {
  const lines: MapLine[] = routes
    .filter((route) => route !== selected)
    .map((route) => ({
      id: `${route.id}:0`,
      coordinates: route.geometry.coordinates,
      kind: "option",
    }));
  if (selected) {
    lines.push({
      id: `${selected.id}:0`,
      coordinates: selected.geometry.coordinates,
      kind: "chosen",
    });
  }
  return lines;
}
