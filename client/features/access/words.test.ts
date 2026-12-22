import { ACCESS_PHRASE_KEYS } from "@shared/schemas/access";
import type { Route } from "@shared/schemas/route";
import { describe, expect, it } from "vitest";
import { STRINGS } from "../../lib/i18n/strings";
import { measureLine } from "../routes/progress";
import {
  accessAhead,
  accessNoteLine,
  accessSummary,
  accessText,
  confirmLine,
  peopleLine,
} from "./words";

const route = (notes: Route["access_notes"]): Route => ({
  id: "d0",
  kind: "shadiest",
  geometry: {
    type: "LineString",
    // Three pieces of about 111 m, north along a street.
    coordinates: [
      [34.8, 32.06],
      [34.8, 32.061],
      [34.8, 32.062],
      [34.8, 32.063],
    ],
  },
  distance_m: 333,
  duration_s: 250,
  shade: 0.5,
  segment_shade: [0.5, 0.5, 0.5],
  trees: 3,
  ascent_m: 0,
  descent_m: 0,
  access_notes: notes,
});

const note = (
  phrase: string,
  segment: number,
  people = 1,
): NonNullable<Route["access_notes"]>[number] => ({
  tree_id: `t${segment}`,
  phrase,
  lat: 32.06 + segment * 0.001,
  lng: 34.8,
  people,
  confirmed: people >= 3,
  segment,
});

describe("accessText", () => {
  it("has every phrase in all three languages", () => {
    for (const lang of ["he", "ar", "en"] as const)
      for (const phrase of ACCESS_PHRASE_KEYS)
        expect(accessText(STRINGS[lang], phrase)).toBeTruthy();
    expect(accessText(STRINGS.en, "roots")).toBe("Roots lift the pavement");
    expect(accessText(STRINGS.en, "puddle")).toBeNull();
  });
});

describe("the tree's lines", () => {
  it("say how many said it, and whether routes use it", () => {
    const en = STRINGS.en;
    expect(peopleLine(en, 1, "en")).toBe("1 person said so");
    expect(peopleLine(en, 2, "en")).toBe("2 said so");
    expect(confirmLine(en, false, "en")).toBe(
      "Counts for route choice once 3 people say it",
    );
  });
});

describe("a step-free route's notes", () => {
  it("are summed up on its card, and each said with its count", () => {
    const en = STRINGS.en;
    const r = route([note("roots", 0, 3), note("lowBranches", 2)]);
    expect(accessSummary(en, r, "en")).toBe(
      "2 notes about the pavement on the way",
    );
    expect(accessNoteLine(en, r.access_notes![0], "en")).toBe(
      "Roots lift the pavement · 3 said so",
    );
    expect(accessNoteLine(en, r.access_notes![1], "en")).toBe(
      "Low branches · 1 said so · Not confirmed yet",
    );
    expect(accessSummary(en, route(undefined), "en")).toBeNull();
    expect(accessSummary(en, route([note("puddle", 1)]), "en")).toBeNull();
  });

  it("are said on the walk just before their stretch", () => {
    const r = route([note("narrowed", 2)]);
    const line = measureLine(r.geometry.coordinates);
    const start = line.along[2];
    expect(accessAhead(STRINGS.en, r, line, start - 200)).toBeNull();
    expect(accessAhead(STRINGS.en, r, line, start - 50)).toEqual({
      text: "Sidewalk narrowed",
      m: expect.closeTo(50, 0),
    });
    expect(accessAhead(STRINGS.en, r, line, start + 20)?.m).toBe(0);
    expect(accessAhead(STRINGS.en, r, line, line.total + 1)).toBeNull();
  });
});
