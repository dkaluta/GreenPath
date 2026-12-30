import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { newTrees, routeWords } from "./words";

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

describe("a step-free route's line", () => {
  const gentle = (lang: "he" | "ar" | "en", over: Partial<Route>) =>
    routeWords(lang, STRINGS[lang]).formatGentle(loop(over));

  it("says there are no stairs, how many benches and how much is steep", () => {
    expect(gentle("he", { stairs_m: 0, benches: 3, steep_m: 0 })).toBe(
      "בלי מדרגות · 3 ספסלים בדרך · בלי קטעים תלולים",
    );
    expect(gentle("en", { stairs_m: 0, benches: 1, steep_m: 64 })).toBe(
      "No stairs · 1 bench on the way · 60 m steep",
    );
  });

  it("counts benches in Arabic without agreeing a plural", () => {
    expect(gentle("ar", { benches: 12 })).toBe("مقاعد على الطريق: 12");
  });

  it("says what is left when the graph knows only the slopes", () => {
    expect(gentle("en", { steep_m: 0 })).toBe("No steep stretches");
  });

  it("is nothing for a route that is not step-free", () => {
    expect(gentle("he", {})).toBeNull();
  });
});

describe("newTrees", () => {
  const count = (name: "discovery" | "shadiest" | "green" | "fastest") => ({
    of: (over: Partial<Route>) => newTrees({ name, route: loop(over) }),
  });

  it("goes by time: 4 in half an hour of discovery, 2 on the shaded and green", () => {
    const half = { duration_s: 1800, trees: 60 };
    expect(count("discovery").of(half)).toBe(4);
    expect(count("shadiest").of(half)).toBe(2);
    expect(count("green").of(half)).toBe(2);
    expect(count("discovery").of({ ...half, duration_s: 3600 })).toBe(8);
  });

  it("promises none on the shortest route", () => {
    expect(count("fastest").of({ trees: 60 })).toBe(0);
  });

  it("says one on a short walk, and never more than there are trees", () => {
    expect(count("green").of({ duration_s: 240 })).toBe(1);
    expect(count("discovery").of({ trees: 3 })).toBe(3);
    expect(count("discovery").of({ trees: 0 })).toBe(0);
  });
});
