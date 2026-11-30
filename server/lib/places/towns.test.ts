import { describe, expect, it } from "vitest";
import { TownIndex } from "./towns";

const square = (x: number, y: number): [number, number][] => [
  [x, y],
  [x + 1, y],
  [x + 1, y + 1],
  [x, y + 1],
  [x, y],
];

const towns = new TownIndex({
  version: 1,
  built: "2026-11-30",
  towns: [
    {
      id: "osm-1",
      name: { he: "א", en: "A", ar: "أ" },
      polygon: [square(0, 0)],
    },
    {
      id: "osm-2",
      name: { he: "ב", en: "B", ar: "ب" },
      polygon: [square(1, 0)],
    },
  ],
});

describe("TownIndex", () => {
  it("names the town a point is in", () => {
    expect(towns.at({ lng: 0.5, lat: 0.5 })?.id).toBe("osm-1");
    expect(towns.at({ lng: 1.5, lat: 0.5 })).toEqual({
      id: "osm-2",
      name: { he: "ב", en: "B", ar: "ب" },
    });
    expect(towns.at({ lng: 5, lat: 5 })).toBeNull();
  });
});
