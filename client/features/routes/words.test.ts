import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { routeWords } from "./words";

const loop = (over: Partial<Route>): Route => ({
  id: "w",
  kind: "loop",
  geometry: { type: "LineString", coordinates: [] },
  distance_m: 2400,
  duration_s: 1800,
  shade: 0.7,
  segment_shade: [],
  trees: 40,
  ascent_m: 0,
  descent_m: 0,
  ...over,
});

const discoveryLine = (lang: "he" | "ar" | "en", over: Partial<Route>) => {
  const { describeRoutes } = routeWords(lang, STRINGS[lang]);
  const described = describeRoutes([loop({}), loop({}), loop(over)]);
  expect(described[2].name).toBe("discovery");
  return described[2].detail;
};

describe("the discovery route's line", () => {
  it("counts the trees to check, as in the wireframe", () => {
    expect(
      discoveryLine("he", { treesToVerify: 5, treesForChallenge: 2 }),
    ).toBe("עובר ליד 5 עצים לאימות · נחשב לאתגר");
    expect(
      discoveryLine("en", { treesToVerify: 5, treesForChallenge: 1 }),
    ).toBe("Passes 5 trees to check · Counts for the challenge");
  });

  it("leaves out the challenge when none of the trees count for it", () => {
    expect(
      discoveryLine("he", { treesToVerify: 5, treesForChallenge: 0 }),
    ).toBe("עובר ליד 5 עצים לאימות");
    expect(discoveryLine("ar", { treesToVerify: 1 })).toBe(
      "يمر بجانب شجرة واحدة للتحقق",
    );
    expect(discoveryLine("he", { treesToVerify: 1 })).toBe(
      "עובר ליד עץ אחד לאימות",
    );
  });

  it("falls back to the old line when no tree waits or it is not known", () => {
    expect(discoveryLine("he", {})).toBe("סיבוב בכיוון אחר · עצים בדרך: 40");
    expect(discoveryLine("he", { treesToVerify: 0 })).toBe(
      "סיבוב בכיוון אחר · עצים בדרך: 40",
    );
  });
});

describe("formatShade", () => {
  it("names the hour whose building shadows are in the share", () => {
    const he = routeWords("he", STRINGS.he);
    expect(he.formatShade(0.78)).toBe("78% צל");
    expect(he.formatShade(0.78, 16)).toBe("78% צל ב־16:00");
    expect(he.formatShade(0.78, null)).toBe("78% צל");
    expect(routeWords("en", STRINGS.en).formatShade(0.5, 8)).toBe(
      "50% shade at 08:00",
    );
    expect(routeWords("ar", STRINGS.ar).formatShade(0.5, 8)).toMatch(
      /ظل عند الساعة/,
    );
  });
});
