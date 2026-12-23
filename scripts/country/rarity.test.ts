import { describe, expect, it } from "vitest";
import { RARITY_RULES, rarityMarks, type RarityTree } from "./rarity.ts";

const rules = {
  ...RARITY_RULES,
  nationalMax: 2,
  cityMinTrees: 10,
  cityMax: 1,
  cityElsewhereMin: 5,
};

function tree(
  species: string | null,
  city: string | null,
  more: Partial<RarityTree> & {
    trunkCm?: number | null;
    heritage?: boolean;
  } = {},
): RarityTree {
  const { trunkCm = null, heritage = false, ...rest } = more;
  return {
    speciesEn: species,
    speciesHe: null,
    heightM: null,
    canopyM2: null,
    source: species ? "survey" : "canopy",
    details: { city, trunkCm, heritage },
    ...rest,
  };
}

/** `n` trees of a species in a town, trunks of 20 cm. */
const many = (species: string, city: string, n: number) =>
  Array.from({ length: n }, () => tree(species, city, { trunkCm: 20 }));

describe("rarityMarks", () => {
  it("marks heritage trees first, whatever else they are", () => {
    const trees = [
      ...many("Ficus", "A", 20),
      tree("Ficus", "A", { heritage: true }),
    ];
    expect(rarityMarks(trees, rules).at(-1)).toBe("heritage");
  });

  it("marks the rarest species in the country", () => {
    const trees = [
      ...many("Ficus", "A", 20),
      tree("Ceiba", "A"),
      tree("ceiba ", "B"),
    ];
    const marks = rarityMarks(trees, rules);
    expect(marks.slice(-2)).toEqual(["species", "species"]);
    expect(marks[0]).toBeNull();
  });

  it("marks a species rare in its town but common elsewhere", () => {
    const trees = [
      ...many("Ficus", "A", 20),
      ...many("Olea", "B", 10),
      tree("Olea", "A"),
    ];
    const marks = rarityMarks(trees, rules);
    expect(marks.at(-1)).toBe("city");
    // Plenty of olives in B: none of them is rare there.
    expect(marks.slice(20, 30).every((mark) => mark === null)).toBe(true);
  });

  it("does not judge towns with too few known trees", () => {
    const trees = [
      ...many("Olea", "B", 10),
      tree("Ficus", "small"),
      tree("Olea", "small"),
      ...many("Ficus", "C", 10),
    ];
    expect(rarityMarks(trees, rules)[11]).toBeNull();
  });

  it("marks no giants, however big", () => {
    const trees = [
      ...many("Ficus", "A", 30),
      tree("Ficus", "A", { trunkCm: 90 }),
      tree("Ficus", "A", { heightM: 30 }),
      ...Array.from({ length: 100 }, (_, i) =>
        tree(null, null, { canopyM2: i + 1 }),
      ),
    ];
    expect(rarityMarks(trees, rules).every((mark) => mark === null)).toBe(true);
  });

  it("leaves surveyed trees without a species alone", () => {
    const trees = [
      tree(null, "A", { source: "survey", canopyM2: 500 }),
      ...Array.from({ length: 20 }, () => tree(null, null, { canopyM2: 10 })),
    ];
    expect(rarityMarks(trees, rules)[0]).toBeNull();
  });
});
