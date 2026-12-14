import type { CoverageResponse } from "@shared/schemas/coverage";
import type { RouteRequest } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { outsideText } from "./outside";

// Two square "cities": one around (0, 0), one around (10, 10).
const square = (lng: number, lat: number) => [
  [
    [lng - 1, lat - 1],
    [lng + 1, lat - 1],
    [lng + 1, lat + 1],
    [lng - 1, lat + 1],
    [lng - 1, lat - 1],
  ] as [number, number][],
];
const cities: CoverageResponse = {
  country: false,
  polygons: [square(0, 0), square(10, 10)],
  built: "2026-12-14",
};
const words = {
  outsideArea: "area",
  outsideCountry: "country",
  outside: {
    start: "start",
    destination: "destination",
    both: "both",
    apart: "apart",
  },
};
const inA = { lat: 0, lng: 0 };
const inB = { lat: 10, lng: 10 };
const away = { lat: 50, lng: 50 };
const to = (from: typeof inA, dest: typeof inA): RouteRequest => ({
  kind: "destination",
  from,
  to: dest,
});

describe("outsideText", () => {
  it("names the end of the walk that is outside the cities", () => {
    expect(outsideText(words, to(away, inA), cities)).toBe("start");
    expect(outsideText(words, to(inA, away), cities)).toBe("destination");
    expect(outsideText(words, to(away, away), cities)).toBe("both");
  });

  it("says when each end is in a different city", () => {
    expect(outsideText(words, to(inA, inB), cities)).toBe("apart");
  });

  it("blames the start of a free walk", () => {
    const free: RouteRequest = {
      kind: "free",
      from: away,
      target: { unit: "minutes", value: 30 },
    };
    expect(outsideText(words, free, cities)).toBe("start");
  });

  it("falls back to the general line, or the country's", () => {
    expect(outsideText(words, to(away, inA), undefined)).toBe("area");
    expect(outsideText(words, null, cities)).toBe("area");
    expect(
      outsideText(words, to(away, inA), { ...cities, country: true }),
    ).toBe("country");
  });

  it("names only the bundled cities while the country's routing is down", () => {
    expect(
      outsideText(
        words,
        to(away, inA),
        { ...cities, country: true },
        "outside_cities",
      ),
    ).toBe("area");
  });
});
