/*
 * Which street trees are rare (shared/rarity.ts), from the whole country's
 * trees at once: how common each species is in the country and in each
 * town, how big each tree is next to others of its species, and what the
 * surveys say of it. `npm run country:tree-tiles` puts the mark in the
 * tiles.
 *
 * Only surveyed trees have a species, and about four in five trees were
 * found from the air with none. Those are judged on their crown alone,
 * against the other trees seen from the air: a crown among the widest in
 * the country is a giant, whatever kind of tree it turns out to be.
 *
 * On the December 2026 CSV the rules mark about 1,700 of 540,000 surveyed
 * trees (815 heritage, 378 rare species, 65 rare in their town, 421
 * giants) and 2,400 of 2.4 million seen from the air: rare enough to be
 * worth a detour, common enough that a city has some. Heights and trunks
 * in some surveys (Jerusalem's) come in classes, so a giant has to be past
 * its species' cutoff, not on it: else the whole top class would be.
 */

import type { Rarity } from "../../shared/rarity.ts";

/** What the marks are worked out from. */
export type RarityTree = {
  speciesEn: string | null;
  speciesHe: string | null;
  heightM: number | null;
  canopyM2: number | null;
  source: "survey" | "canopy";
  details?: {
    city: string | null;
    trunkCm: number | null;
    heritage: boolean;
  };
};

export const RARITY_RULES = {
  /** A species with this many trees or fewer in the country is rare. */
  nationalMax: 15,
  /** Towns with fewer surveyed trees of known species are not judged. */
  cityMinTrees: 1000,
  /** A species with this many trees or fewer in a town is rare there... */
  cityMax: 2,
  /** ...when it has at least this many in the rest of the country. */
  cityElsewhereMin: 50,
  /** A species needs this many measured trees to find its giants. */
  sizeMinSamples: 50,
  /** A giant is in the top this-fraction of its species... */
  sizeQuantile: 0.995,
  /** ...and at least this many times the species' median. */
  sizeOverMedian: 1.75,
  /** Measurements past these are typing mistakes, not trees. */
  maxTrunkCm: 400,
  maxHeightM: 45,
  /** An aerial crown in the top this-fraction of them is a giant. */
  aerialQuantile: 0.999,
} as const;

type Rules = typeof RARITY_RULES;

/** The species a tree counts under, or null if it has none. */
function speciesKey(tree: RarityTree) {
  const name = tree.speciesEn ?? tree.speciesHe;
  return name ? name.trim().toLocaleLowerCase("en") : null;
}

/** The value at fraction `q` of the sorted list. */
function quantile(sorted: Float64Array | number[], q: number) {
  if (sorted.length === 0) return Infinity;
  const at = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
  return sorted[at];
}

/** Over this, a measurement stands out from its species. */
type Cutoff = { trunk: number; height: number };

function cutoffs(
  values: Map<string, { trunk: number[]; height: number[] }>,
  rules: Rules,
) {
  const result = new Map<string, Cutoff>();
  const cut = (list: number[]) => {
    if (list.length < rules.sizeMinSamples) return Infinity;
    list.sort((a, b) => a - b);
    return Math.max(
      quantile(list, rules.sizeQuantile),
      quantile(list, 0.5) * rules.sizeOverMedian,
    );
  };
  for (const [key, { trunk, height }] of values)
    result.set(key, { trunk: cut(trunk), height: cut(height) });
  return result;
}

/**
 * Each tree's mark, in the order given: null for the common ones. Two
 * passes over the trees: one to count and measure, one to mark.
 */
export function rarityMarks(
  trees: readonly RarityTree[],
  rules: Rules = RARITY_RULES,
): (Rarity | null)[] {
  const national = new Map<string, number>();
  const byCity = new Map<string, Map<string, number>>();
  const cityTotals = new Map<string, number>();
  const sizes = new Map<string, { trunk: number[]; height: number[] }>();
  const aerial: number[] = [];

  for (const tree of trees) {
    const key = speciesKey(tree);
    if (!key) {
      if (tree.source === "canopy" && tree.canopyM2 !== null)
        aerial.push(tree.canopyM2);
      continue;
    }
    national.set(key, (national.get(key) ?? 0) + 1);
    const city = tree.details?.city;
    if (city) {
      let counts = byCity.get(city);
      if (!counts) byCity.set(city, (counts = new Map()));
      counts.set(key, (counts.get(key) ?? 0) + 1);
      cityTotals.set(city, (cityTotals.get(city) ?? 0) + 1);
    }
    let size = sizes.get(key);
    if (!size) sizes.set(key, (size = { trunk: [], height: [] }));
    const trunk = tree.details?.trunkCm ?? null;
    if (trunk !== null && trunk <= rules.maxTrunkCm) size.trunk.push(trunk);
    if (tree.heightM !== null && tree.heightM <= rules.maxHeightM)
      size.height.push(tree.heightM);
  }

  const giants = cutoffs(sizes, rules);
  const aerialSorted = Float64Array.from(aerial).sort();
  const aerialCut = quantile(aerialSorted, rules.aerialQuantile);

  return trees.map((tree): Rarity | null => {
    if (tree.details?.heritage) return "heritage";
    const key = speciesKey(tree);
    if (!key) {
      return tree.source === "canopy" &&
        tree.canopyM2 !== null &&
        tree.canopyM2 >= aerialCut
        ? "giant"
        : null;
    }
    const inCountry = national.get(key) ?? 0;
    if (inCountry <= rules.nationalMax) return "species";
    const city = tree.details?.city;
    if (city && (cityTotals.get(city) ?? 0) >= rules.cityMinTrees) {
      const inCity = byCity.get(city)?.get(key) ?? 0;
      if (
        inCity <= rules.cityMax &&
        inCountry - inCity >= rules.cityElsewhereMin
      )
        return "city";
    }
    const cut = giants.get(key);
    const trunk = tree.details?.trunkCm ?? null;
    if (
      cut &&
      ((trunk !== null && trunk > cut.trunk && trunk <= rules.maxTrunkCm) ||
        (tree.heightM !== null &&
          tree.heightM > cut.height &&
          tree.heightM <= rules.maxHeightM))
    )
      return "giant";
    return null;
  });
}
