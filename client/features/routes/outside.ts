import {
  outsideEnd,
  type CoverageResponse,
  type OutsideEnd,
} from "@shared/schemas/coverage";
import type { RouteRequest } from "@shared/schemas/route";

/**
 * The server's codes for a walk it cannot route there: `outside_pilot_area`
 * (outside where routes are found) and `outside_cities` (outside the bundled
 * cities while the routing service for the rest of the country is down).
 */
export const OUTSIDE_CODES: readonly string[] = [
  "outside_pilot_area",
  "outside_cities",
];

/**
 * What to say when the server answers one of OUTSIDE_CODES: which end of
 * the walk is outside the cities with shade data, and what to change. The
 * web and the phone app both use it, each with its own strings.
 */
export function outsideText(
  words: {
    outsideArea: string;
    outsideCountry: string;
    outside: Record<OutsideEnd, string>;
  },
  request: RouteRequest | null,
  coverage: CoverageResponse | undefined,
  code = "outside_pilot_area",
): string {
  // The country's routing is down: only the bundled cities, whichever end
  // is outside them (the coverage is the country's, so it cannot tell).
  if (code === "outside_cities") return words.outsideArea;
  if (coverage?.country) return words.outsideCountry;
  if (!request || !coverage) return words.outsideArea;
  return words.outside[
    outsideEnd(
      {
        from: request.from,
        to: request.kind === "destination" ? request.to : undefined,
      },
      coverage,
    )
  ];
}
