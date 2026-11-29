import type { Route } from "@shared/schemas/route";
import { fill } from "../walks/format";
import { t } from "../../lib/i18n";
import { formatDistance, formatTrees } from "./format";

/*
 * What each route on the choice screen is called, and the line under its
 * name (wireframes 644:28141, 644:28453 and 644:28495).
 *
 * To a destination: המסלול הכי מוצל, המסלול הירוק, המסלול המהיר. On a free
 * walk there is no point in fastest, so: המסלול הכי מוצל, המסלול הירוק,
 * מסלול הגילוי. "המסלול הירוק" is the name the team cares most about.
 */

export type RouteName = "shadiest" | "green" | "fastest" | "discovery";

export type DescribedRoute = {
  route: Route;
  name: RouteName;
  detail: string;
  /** The shadiest route, where even it has little shade. */
  lowShade: boolean;
};

/** Below this share of shade, the shadiest route gets "מעט צל באזור". */
export const LOW_SHADE = 0.4;

const FREE_NAMES: RouteName[] = ["shadiest", "green", "discovery"];

export function describeRoutes(routes: Route[]): DescribedRoute[] {
  const free = routes.some((route) => route.kind === "loop");
  const fastest = routes.reduce<Route | undefined>(
    (best, route) =>
      !best || route.duration_s < best.duration_s ? route : best,
    undefined,
  );

  return routes.map((route, i) => {
    const name: RouteName = free
      ? (FREE_NAMES[i] ?? "discovery")
      : route.kind === "shadiest"
        ? "shadiest"
        : route.kind === "fastest"
          ? "fastest"
          : "green";
    const lowShade = i === 0 && route.shade < LOW_SHADE;
    const extra = fastest
      ? Math.round((route.duration_s - fastest.duration_s) / 60)
      : 0;
    return {
      route,
      name,
      lowShade,
      detail: detailFor(name, route, extra, free, lowShade),
    };
  });
}

function detailFor(
  name: RouteName,
  route: Route,
  extraMinutes: number,
  free: boolean,
  lowShade: boolean,
): string {
  const words = t.route.details;
  switch (name) {
    case "shadiest": {
      const most = lowShade ? words.mostShadeHere : words.mostShade;
      if (free)
        return fill(words.joined, {
          a: most,
          b: formatDistance(route.distance_m),
        });
      return extraMinutes > 0
        ? fill(words.joined, {
            a: most,
            b: fill(words.minutesMore, { count: extraMinutes }),
          })
        : most;
    }
    case "green":
      return !free && extraMinutes > 0
        ? fill(words.joined, {
            a: formatTrees(route.trees),
            b: fill(words.minutesPlus, { count: extraMinutes }),
          })
        : formatTrees(route.trees);
    case "fastest":
      return words.fastest;
    case "discovery":
      return fill(words.joined, {
        a: words.discovery,
        b: formatTrees(route.trees),
      });
  }
}
