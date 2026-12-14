import { z } from "zod";

/*
 * Where shaded routes can be found, as GET /api/coverage answers it: the
 * whole country's outline when the routing service is on, else the bundled
 * cities' boundaries. The browser uses it to tell whether the person's
 * location can start a walk. See docs/07-country-routing.markdown.
 */

/** Rings of [lng, lat]; the first is the outer one, the rest are holes. */
const polygonSchema = z.array(z.array(z.tuple([z.number(), z.number()])));

export const coverageResponseSchema = z.object({
  /** True when routes cover the whole country, not only the cities. */
  country: z.boolean(),
  polygons: z.array(polygonSchema),
  /** When the outline was built, YYYY-MM-DD. */
  built: z.string(),
});

export type CoverageResponse = z.infer<typeof coverageResponseSchema>;

/** Even-odd per polygon: whether the point is inside any of them. */
export function insideCoverage(
  point: { lat: number; lng: number },
  coverage: Pick<CoverageResponse, "polygons">,
) {
  for (const polygon of coverage.polygons) {
    let inside = false;
    for (const ring of polygon) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (
          yi > point.lat !== yj > point.lat &&
          point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi
        )
          inside = !inside;
      }
    }
    if (inside) return true;
  }
  return false;
}

/**
 * Why a walk is outside the area, to tell the person what to change: the
 * start, the destination, both, or neither ("apart": each end is in a
 * covered city but not the same one, and a walk is found on one city's
 * streets). For a free walk only the start counts.
 */
export type OutsideEnd = "start" | "destination" | "both" | "apart";

export function outsideEnd(
  request: {
    from: { lat: number; lng: number };
    to?: { lat: number; lng: number };
  },
  coverage: Pick<CoverageResponse, "polygons">,
): OutsideEnd {
  const start = insideCoverage(request.from, coverage);
  if (!request.to) return "start";
  const destination = insideCoverage(request.to, coverage);
  if (!start && !destination) return "both";
  if (!start) return "start";
  if (!destination) return "destination";
  return "apart";
}
