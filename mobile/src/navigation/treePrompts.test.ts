import { describe, expect, it } from "vitest";
import type { Tree } from "@shared/schemas/tree";
import { measureLine } from "@client/features/routes/progress";
import {
  cornersAlong,
  DISCOVERY_RULES,
  nextPrompt,
  ORDINARY_RULES,
  promptStands,
  tilesAlong,
  treesAlong,
} from "./treePrompts";

// North along a street for about 222 m, then east for about 190 m.
const LAT0 = 32.07;
const LNG0 = 34.8;
const M_LAT = 1 / 111_320;
const M_LNG = 1 / (111_320 * Math.cos((LAT0 * Math.PI) / 180));
const at = (north: number, east: number): [number, number] => [
  LNG0 + east * M_LNG,
  LAT0 + north * M_LAT,
];
const line = measureLine([at(0, 0), at(100, 0), at(222, 0), at(222, 190)]);

function tree(id: string, north: number, east: number, species = "Ficus") {
  const [lng, lat] = at(north, east);
  return {
    id,
    lat,
    lng,
    species_he: null,
    species_en: species || null,
    genus: null,
    height_m: null,
    canopy_m2: null,
    source: "survey",
  } satisfies Tree;
}

const TREES = [
  tree("right", 50, 6),
  tree("left", 100, -6),
  tree("far", 150, 40),
  tree("unnamed", 160, 3, ""),
  tree("corner", 218, 5),
];

describe("treesAlong", () => {
  it("keeps named trees near the line, in walking order, with their side", () => {
    const found = treesAlong(line, TREES);
    expect(found.map((t) => [t.tree.id, t.side])).toEqual([
      ["right", "right"],
      ["left", "left"],
      ["corner", "right"],
    ]);
    expect(found[0].along).toBeCloseTo(50, 0);
    expect(found[0].offset).toBeCloseTo(6, 0);
  });

  it("has the ones without a species too, for the map", () => {
    const all = treesAlong(line, TREES, { anySpecies: true });
    expect(all.length).toBeGreaterThan(treesAlong(line, TREES).length);
  });
});

describe("cornersAlong", () => {
  it("finds the turn and not the straight point in between", () => {
    const corners = cornersAlong(line);
    expect(corners).toHaveLength(1);
    expect(corners[0]).toBeCloseTo(222, 0);
  });
});

describe("nextPrompt", () => {
  const trees = treesAlong(line, TREES);
  const corners = cornersAlong(line);
  const base = {
    trees,
    corners,
    now: 1_000_000,
    lastPromptAt: null,
    skip: new Set<string>(),
  };

  it("prompts for the next tree within the lead", () => {
    const prompt = nextPrompt({ ...base, along: 20, rules: DISCOVERY_RULES });
    expect(prompt?.tree.tree.id).toBe("right");
    expect(prompt?.distance).toBeCloseTo(30, 0);
  });

  it("waits until a tree is near enough", () => {
    expect(nextPrompt({ ...base, along: 0, rules: DISCOVERY_RULES })).toBe(
      null,
    );
  });

  it("skips trees already prompted for or reported", () => {
    const prompt = nextPrompt({
      ...base,
      along: 70,
      skip: new Set(["right"]),
      rules: DISCOVERY_RULES,
    });
    expect(prompt?.tree.tree.id).toBe("left");
  });

  it("never prompts at a corner, or for a tree at one", () => {
    expect(nextPrompt({ ...base, along: 210, rules: DISCOVERY_RULES })).toBe(
      null,
    );
    expect(
      nextPrompt({
        ...base,
        along: 185,
        skip: new Set(["right", "left"]),
        rules: DISCOVERY_RULES,
      }),
    ).toBe(null);
  });

  it("prompts often on the discovery route and rarely on others", () => {
    const after30s = { ...base, along: 70, lastPromptAt: base.now - 30_000 };
    expect(nextPrompt({ ...after30s, rules: DISCOVERY_RULES })).not.toBe(null);
    expect(nextPrompt({ ...after30s, rules: ORDINARY_RULES })).toBe(null);
    expect(
      nextPrompt({
        ...base,
        along: 70,
        lastPromptAt: base.now - 6 * 60_000,
        rules: ORDINARY_RULES,
      }),
    ).not.toBe(null);
  });
});

describe("promptStands", () => {
  const trees = treesAlong(line, TREES);
  const corners = cornersAlong(line);
  const prompt = { tree: trees[0], distance: 30 };

  it("goes once the tree is behind", () => {
    expect(promptStands(prompt, 45, corners, DISCOVERY_RULES)).toBe(true);
    expect(promptStands(prompt, 65, corners, DISCOVERY_RULES)).toBe(false);
  });
});

describe("tilesAlong", () => {
  it("covers the line with boxes the trees API accepts", () => {
    const tiles = tilesAlong(line.coords);
    expect(tiles.length).toBeGreaterThan(0);
    for (const [w, s, e, n] of tiles) {
      expect(e - w).toBeLessThanOrEqual(0.02);
      expect(n - s).toBeLessThanOrEqual(0.02);
    }
    for (const [lng, lat] of line.coords)
      expect(
        tiles.some(
          ([w, s, e, n]) => lng >= w && lng <= e && lat >= s && lat <= n,
        ),
      ).toBe(true);
  });
});
