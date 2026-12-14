import {
  outsideEnd,
  type CoverageResponse,
  type OutsideEnd,
} from "@shared/schemas/coverage";
import type { RouteRequest } from "@shared/schemas/route";

/**
 * What to say when the server answers `outside_pilot_area`: which end of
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
): string {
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
