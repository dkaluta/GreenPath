import type { Route, WalkUnit } from "@shared/schemas/route";
import type { Lang } from "../../lib/i18n/languages";
import type { Strings } from "../../lib/i18n/strings";
import type { Step } from "./directions";
import { walkMoment, type MomentInput } from "./moments";

/*
 * Numbers and names on the route screens, for any language. No browser
 * code, so the phone app (mobile/) uses it too; the web binds it to the
 * page's language in ./format.ts and ./names.ts.
 *
 * Numbers always go through Intl in the language, never built by hand. See
 * "Three languages" in docs/00-product.markdown.
 *
 * What each route is called (wireframes 644:28141, 644:28453, 644:28495):
 * to a destination, המסלול הכי מוצל, המסלול הירוק, המסלול המהיר; on a free
 * walk there is no point in fastest, so המסלול הכי מוצל, המסלול הירוק,
 * מסלול הגילוי. "המסלול הירוק" is the name the team cares most about.
 * מסלול הגילוי is the last loop: the server puts the one that passes the
 * most unchecked trees there (pickDiscovery in server/lib/routing/router.ts).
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

/** Climbs under this many metres are not worth a number. */
const FLAT_M = 3;

const FREE_NAMES: RouteName[] = ["shadiest", "green", "discovery"];

/** Fills "{name}" placeholders: fill("{count} trees", { count: 3 }). */
function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/**
 * New trees a person checks in half an hour of walking, by the route's name.
 * A route passes far more unchecked trees than anyone stops at, so the card
 * promises what the time allows, not all of them.
 */
const NEW_TREES_PER_HALF_HOUR: Partial<Record<RouteName, number>> = {
  discovery: 4,
  shadiest: 2,
  green: 2,
};
const HALF_HOUR_S = 30 * 60;

/**
 * How many new trees a route is likely to add to the garden: by its time,
 * at least one, and never more than there are trees on the way. Every tree
 * on a walk can be checked, whether or not the data names its species, so
 * treesToVerify (the named ones) is not the limit.
 */
export function newTrees({
  name,
  route,
}: Pick<DescribedRoute, "name" | "route">): number {
  const rate = NEW_TREES_PER_HALF_HOUR[name];
  if (!rate) return 0;
  const byTime = Math.round((route.duration_s / HALF_HOUR_S) * rate);
  return Math.min(Math.max(1, byTime), route.trees);
}

export function routeWords(lang: Lang, t: Strings) {
  const minutes = new Intl.NumberFormat(lang, {
    style: "unit",
    unit: "minute",
    unitDisplay: "short",
    maximumFractionDigits: 0,
  });
  const kilometres = new Intl.NumberFormat(lang, {
    style: "unit",
    unit: "kilometer",
    unitDisplay: "short",
    maximumFractionDigits: 1,
  });
  const metres = new Intl.NumberFormat(lang, {
    style: "unit",
    unit: "meter",
    unitDisplay: "short",
    maximumFractionDigits: 0,
  });
  const percent = new Intl.NumberFormat(lang, {
    style: "percent",
    maximumFractionDigits: 0,
  });
  const plain = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });

  /** "14 min", "14 דק׳", "١٤ د" */
  function formatDuration(seconds: number) {
    return minutes.format(Math.max(1, Math.round(seconds / 60)));
  }

  /** "850 m" under a kilometre, "2.4 km" above. */
  function formatDistance(m: number) {
    return m < 1000
      ? metres.format(Math.round(m / 10) * 10)
      : kilometres.format(m / 1000);
  }

  const clock = new Intl.DateTimeFormat(lang, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });

  /** A clock hour, "16:00", in the language's digits. */
  function formatHour(hour: number) {
    return clock.format(Date.UTC(2000, 0, 1, hour));
  }

  /**
   * "78% צל", or "78% צל ב־16:00" when `hour` says which hour's building
   * shadows the share includes (RoutesResponse.shade_hour).
   */
  function formatShade(share: number, hour?: number | null) {
    if (hour === undefined || hour === null)
      return fill(t.route.shadeShare, { percent: percent.format(share) });
    return fill(t.route.shadeShareAt, {
      percent: percent.format(share),
      time: formatHour(hour),
    });
  }

  /** "14 דק׳ בצל": the route's time spent in the shade, on its card. */
  function formatTimeInShade(route: Route) {
    return fill(t.route.timeInShade, {
      time: minutes.format(Math.round((route.duration_s * route.shade) / 60)),
    });
  }

  /**
   * "+ 2 עצים חדשים לגינה שלך!": the trees a walk is likely to add to the
   * garden (newTrees). Null without any.
   */
  function formatNewTrees(option: DescribedRoute) {
    const count = newTrees(option);
    if (count === 0) return null;
    return fill(count === 1 ? t.route.newTrees.one : t.route.newTrees.other, {
      count: plain.format(count),
    });
  }

  /** "עלייה 24 מ׳ · ירידה 10 מ׳", or "כמעט בלי עליות". */
  function formatClimb(ascentM: number, descentM: number) {
    if (ascentM < FLAT_M && descentM < FLAT_M) return t.hills.flat;
    const height = (m: number) => metres.format(Math.round(m));
    const parts = [t.hills.climb.replace("{height}", height(ascentM))];
    if (descentM >= FLAT_M)
      parts.push(t.hills.descent.replace("{height}", height(descentM)));
    return parts.join(" · ");
  }

  /**
   * What a gentle route (hills "gentle") is like for a stroller or a
   * walker: "בלי מדרגות · 3 ספסלים · 40 מ׳ תלולים". Only what the server
   * knew (Route.stairs_m and the rest); null when it said nothing.
   */
  function formatGentle(route: Route) {
    const parts: string[] = [];
    if (route.stairs_m !== undefined)
      parts.push(
        route.stairs_m > 0
          ? fill(t.hills.gentleWords.stairs, {
              length: metres.format(route.stairs_m),
            })
          : t.hills.gentleWords.stepFree,
      );
    if (route.benches !== undefined)
      parts.push(
        route.benches === 0
          ? t.hills.gentleWords.noBenches
          : route.benches === 1
            ? t.hills.gentleWords.oneBench
            : fill(t.hills.gentleWords.benches, {
                count: plain.format(route.benches),
              }),
      );
    if (route.steep_m !== undefined)
      parts.push(
        route.steep_m >= FLAT_M * 10
          ? fill(t.hills.gentleWords.steep, {
              length: metres.format(Math.round(route.steep_m / 10) * 10),
            })
          : t.hills.gentleWords.noSteep,
      );
    return parts.length > 0 ? parts.join(" · ") : null;
  }

  function formatTrees(count: number) {
    return t.route.trees.replace("{count}", plain.format(count));
  }

  /**
   * The walk-setup counter, split so the number can be big and the unit
   * small: { number: "30", unit: "דק׳" }. Steps have no Intl unit, so their
   * word comes from strings.ts.
   */
  function formatWalkValue(unit: WalkUnit, value: number) {
    if (unit === "steps")
      return { number: plain.format(value), unit: t.walk.stepsUnit };
    const format =
      unit === "minutes" ? minutes : value >= 1000 ? kilometres : metres;
    const parts = format.formatToParts(
      unit === "meters" && value >= 1000 ? value / 1000 : value,
    );
    return {
      number: parts
        .filter((p) => p.type !== "unit" && p.type !== "literal")
        .map((p) => p.value)
        .join(""),
      unit: parts.find((p) => p.type === "unit")?.value ?? "",
    };
  }

  /** "פנו ימינה", "צאו צפונה", "הגעתם": what a step of directions() says. */
  function formatStep(step: Step) {
    const words = t.directions;
    if (step.kind === "depart")
      return words.depart.replace("{heading}", words.headings[step.heading]);
    if (step.kind === "turn") return words.turns[step.turn];
    return step.loop ? words.arriveLoop : words.arrive;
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
      case "discovery": {
        // The wireframe's line: the trees waiting to be checked, and
        // whether checking them counts for this month's challenge.
        const toVerify = route.treesToVerify ?? 0;
        if (toVerify === 0)
          return fill(words.joined, {
            a: words.discovery,
            b: formatTrees(route.trees),
          });
        const passes = fill(
          toVerify === 1 ? words.toVerify.one : words.toVerify.other,
          { count: plain.format(toVerify) },
        );
        return (route.treesForChallenge ?? 0) > 0
          ? fill(words.joined, { a: passes, b: words.forChallenge })
          : passes;
      }
    }
  }

  /** Each route's name and the line under it, in the order given. */
  function describeRoutes(routes: Route[]): DescribedRoute[] {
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

  /** The small line under the time left while walking (./moments.ts). */
  function formatMoment(input: MomentInput) {
    return walkMoment(input, t, {
      formatDistance,
      formatCount: (n) => plain.format(n),
    });
  }

  return {
    formatDuration,
    formatDistance,
    formatMoment,
    formatShade,
    formatClimb,
    formatTimeInShade,
    formatNewTrees,
    formatGentle,
    formatTrees,
    formatWalkValue,
    formatStep,
    describeRoutes,
  };
}
