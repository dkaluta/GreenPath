import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { routeLines } from "./lines";
import { compareWithReference, splitRoutes } from "./reference";
import { routeWords } from "./words";

const route = (over: Partial<Route>): Route => ({
  id: "d0",
  kind: "shadiest",
  geometry: {
    type: "LineString",
    coordinates: [
      [34.81, 32.07],
      [34.811, 32.071],
    ],
  },
  distance_m: 1200,
  duration_s: 1080,
  shade: 0.78,
  segment_shade: [0.78],
  trees: 40,
  ascent_m: 0,
  descent_m: 0,
  ...over,
});

const SHADIEST = route({ id: "d0", kind: "shadiest" });
const GREEN = route({
  id: "d1",
  kind: "balanced",
  shade: 0.55,
  duration_s: 1200,
});
// Four minutes faster than the shadiest, with 40 points less shade.
const FASTEST = route({
  id: "d2",
  kind: "fastest",
  shade: 0.38,
  duration_s: 840,
});

describe("splitRoutes", () => {
  it("keeps the short route out of the choices, for comparison", () => {
    const { choices, reference } = splitRoutes([SHADIEST, GREEN, FASTEST]);
    expect(choices).toEqual([SHADIEST, GREEN]);
    expect(reference).toBe(FASTEST);
  });

  it("has nothing to compare with on a free walk", () => {
    const loops = [route({ kind: "loop" }), route({ id: "d1", kind: "loop" })];
    expect(splitRoutes(loops)).toEqual({ choices: loops, reference: null });
  });

  it("keeps the short route as a choice when it is the only route", () => {
    expect(splitRoutes([FASTEST])).toEqual({
      choices: [FASTEST],
      reference: null,
    });
  });
});

describe("routeLines with the short route", () => {
  it("draws it thin and grey under the others, with an id no tap chooses", () => {
    const lines = routeLines([SHADIEST, GREEN], SHADIEST, FASTEST);
    expect(lines.map((l) => [l.id, l.kind])).toEqual([
      ["reference:d2", "reference"],
      ["d1:0", "option"],
      ["d0:0", "chosen"],
    ]);
    const tapped = [SHADIEST, GREEN].find((r) =>
      lines[0].id.startsWith(`${r.id}:`),
    );
    expect(tapped).toBeUndefined();
  });
});

describe("formatComparison", () => {
  const say = (lang: "he" | "ar" | "en", chosen: Route, reference: Route) =>
    routeWords(lang, STRINGS[lang]).formatComparison(chosen, reference);

  it("says what the short route saves and costs, in each language", () => {
    expect(say("en", SHADIEST, FASTEST)).toBe(
      "The shortest route, for comparison: 4 min faster, 40% less shade",
    );
    expect(say("he", SHADIEST, FASTEST)).toBe(
      "המסלול הקצר לשם השוואה: 4 דק׳ מהר יותר, 40% פחות צל",
    );
    expect(say("ar", SHADIEST, FASTEST)).toContain("للمقارنة");
  });

  it("compares with the route chosen, not always the shadiest", () => {
    expect(say("en", GREEN, FASTEST)).toBe(
      "The shortest route, for comparison: 6 min faster, 17% less shade",
    );
  });

  it("says when the short route saves no time or has as much shade", () => {
    const close = route({ id: "d2", kind: "fastest", duration_s: 1060 });
    expect(say("en", SHADIEST, close)).toBe(
      "The shortest route, for comparison: about the same time, about the same shade",
    );
  });

  it("says when the short route is shadier than the one chosen", () => {
    const shady = route({
      id: "d2",
      kind: "fastest",
      shade: 0.9,
      duration_s: 900,
    });
    expect(say("en", GREEN, shady)).toContain("35% more shade");
    expect(compareWithReference(GREEN, shady).lessShade).toBeLessThan(0);
  });
});
