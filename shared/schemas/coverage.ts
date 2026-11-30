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
