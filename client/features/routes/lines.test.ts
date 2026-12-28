import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import {
  exposedLines,
  longestSunny,
  routeLines,
  sunnyStretches,
  walkLines,
} from "./lines";
import { measureLine, snapToLine } from "./progress";
import { routeWords } from "./words";

const LAT = 32.07;
const LNG = 34.81;
const M_LAT = 1 / 111_195;

/** A straight route north in 10 m pieces, shaded as `shade` says. */
function northRoute(shade: number[], id = "r"): Route {
  const coordinates = Array.from(
    { length: shade.length + 1 },
    (_, i) => [LNG, LAT + i * 10 * M_LAT] as [number, number],
  );
  const share = shade.reduce((a, b) => a + b, 0) / shade.length;
  return {
    id,
    kind: "shadiest",
    geometry: { type: "LineString", coordinates },
    distance_m: shade.length * 10,
    duration_s: shade.length * 8,
    shade: share,
    segment_shade: shade,
    trees: 0,
    ascent_m: 0,
    descent_m: 0,
  };
}

const run = (n: number, value: number) => Array<number>(n).fill(value);

// 78% shade, as the reviewers' example: 390 m shaded, then 110 m in the
// sun in one go.
const MOSTLY_SHADED = northRoute([...run(39, 0.9), ...run(11, 0.1)]);

describe("sunnyStretches", () => {
  it("finds one long sunny stretch on a route that is mostly shaded", () => {
    expect(MOSTLY_SHADED.shade).toBeGreaterThan(0.7);
    const stretches = sunnyStretches(MOSTLY_SHADED);
    expect(stretches).toHaveLength(1);
    expect(stretches[0].length_m).toBeCloseTo(110, 0);
    // From the end of the last shaded piece to the end of the route.
    expect(stretches[0].coordinates).toHaveLength(12);
    expect(stretches[0].coordinates[0]).toEqual(
      MOSTLY_SHADED.geometry.coordinates[39],
    );
    expect(stretches[0].coordinates.at(-1)).toEqual(
      MOSTLY_SHADED.geometry.coordinates.at(-1),
    );
  });

  it("keeps the stretches apart, in order along the route", () => {
    const route = northRoute([
      ...run(3, 0),
      ...run(5, 1),
      ...run(4, 0.2),
      ...run(2, 1),
    ]);
    const lengths = sunnyStretches(route).map((s) => Math.round(s.length_m));
    expect(lengths).toEqual([30, 40]);
  });

  it("leaves out stretches shorter than 20 m, such as a road crossing", () => {
    const route = northRoute([...run(10, 1), 0, ...run(10, 1)]);
    expect(sunnyStretches(route)).toEqual([]);
    expect(longestSunny(route)).toBe(0);
  });

  it("counts a piece just under half shaded as sunny, half as shaded", () => {
    expect(sunnyStretches(northRoute(run(5, 0.49)))).toHaveLength(1);
    expect(sunnyStretches(northRoute(run(5, 0.5)))).toHaveLength(0);
  });

  it("gives the longest stretch", () => {
    const route = northRoute([
      ...run(3, 0),
      ...run(2, 1),
      ...run(8, 0),
      ...run(2, 1),
    ]);
    expect(longestSunny(route)).toBeCloseTo(80, 0);
  });
});

describe("routeLines", () => {
  it("draws the chosen route's sunny stretches over its yellow", () => {
    const other = northRoute(run(10, 0), "o");
    const lines = routeLines([MOSTLY_SHADED, other], MOSTLY_SHADED);
    expect(lines.map((l) => [l.id, l.kind])).toEqual([
      ["o:0", "option"],
      ["r:0", "chosen"],
      ["r:1", "chosen-sun"],
    ]);
  });

  it("dashes the other routes only where they leave the chosen one", () => {
    const sunny = northRoute(run(10, 0), "o");
    const alone = routeLines([sunny], undefined);
    expect(alone.map((l) => l.kind)).toEqual(["option", "option-sun"]);
    const covered = {
      ...sunny,
      id: "c",
    };
    const lines = routeLines([covered, sunny], covered);
    expect(lines.filter((l) => l.kind === "option-sun")).toEqual([]);
  });

  it("ids every line apart, so a tap finds its route", () => {
    const route = northRoute([...run(3, 0), ...run(2, 1), ...run(3, 0)]);
    const ids = routeLines([route], route).map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith("r:"))).toBe(true);
  });
});

describe("walkLines", () => {
  it("marks the whole route's sunny stretches before the first fix", () => {
    const line = measureLine(MOSTLY_SHADED.geometry.coordinates);
    const kinds = walkLines(MOSTLY_SHADED, line, null).map((l) => l.kind);
    expect(kinds).toEqual(["route", "exposed"]);
  });

  it("marks only what is still ahead once the sun is behind", () => {
    const line = measureLine(MOSTLY_SHADED.geometry.coordinates);
    const end = MOSTLY_SHADED.geometry.coordinates.at(-1)!;
    const snap = snapToLine(line, end, line.total - 5);
    const kinds = walkLines(MOSTLY_SHADED, line, snap).map((l) => l.kind);
    expect(kinds).toEqual(["walked", "route"]);
  });

  it("marks the sunny stretch ahead from the walker's place", () => {
    const line = measureLine(MOSTLY_SHADED.geometry.coordinates);
    const middle = MOSTLY_SHADED.geometry.coordinates[20];
    const snap = snapToLine(line, middle, 190);
    const lines = walkLines(MOSTLY_SHADED, line, snap);
    expect(lines.map((l) => l.kind)).toEqual(["walked", "route", "exposed"]);
    expect(exposedLines(MOSTLY_SHADED)[0].coordinates).toEqual(
      lines[2].coordinates,
    );
  });
});

describe("formatSunny", () => {
  it("says how long the longest sunny stretch is, in each language", () => {
    const say = (lang: "he" | "ar" | "en") =>
      routeWords(lang, STRINGS[lang]).formatSunny(MOSTLY_SHADED);
    expect(say("en")).toBe("Longest stretch in the sun: 110 m");
    expect(say("he")).toContain("הקטע הארוך ביותר בשמש");
    expect(say("ar")).toContain("أطول مقطع في الشمس");
  });

  it("says so when there is no long stretch in the sun", () => {
    const shaded = northRoute(run(10, 1));
    expect(routeWords("en", STRINGS.en).formatSunny(shaded)).toBe(
      "No long stretches in the sun",
    );
  });
});
