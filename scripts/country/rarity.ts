/*
 * Which street trees are rare (shared/rarity.ts), from the whole country's
 * trees at once: how common each species is in the country and in each
 * town, and what the surveys say of it. `npm run country:tree-tiles` puts
 * the mark in the tiles.
 *
 * Only surveyed trees have a species, so only they can be rare; the four in
 * five found from the air have none. Giants (far bigger than their species,
 * or the widest crowns seen from the air) were marked too until December
 * 2026, and are no longer: size alone was not worth the detour.
 *
 * On the December 2026 CSV the rules mark about 1,250 of 540,000 surveyed
 * trees (815 heritage, 378 rare species, 65 rare in their town): rare
 * enough to be worth a detour, common enough that a city has some.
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
} as const;

type Rules = typeof RARITY_RULES;

/** The species a tree counts under, or null if it has none. */
function speciesKey(tree: RarityTree) {
  const name = tree.speciesEn ?? tree.speciesHe;
  return name ? name.trim().toLocaleLowerCase("en") : null;
}

/**
 * Each tree's mark, in the order given: null for the common ones. Two
 * passes over the trees: one to count, one to mark.
 */
export function rarityMarks(
  trees: readonly RarityTree[],
  rules: Rules = RARITY_RULES,
): (Rarity | null)[] {
  const national = new Map<string, number>();
  const byCity = new Map<string, Map<string, number>>();
  const cityTotals = new Map<string, number>();

  for (const tree of trees) {
    const key = speciesKey(tree);
    if (!key) continue;
    national.set(key, (national.get(key) ?? 0) + 1);
    const city = tree.details?.city;
    if (city) {
      let counts = byCity.get(city);
      if (!counts) byCity.set(city, (counts = new Map()));
      counts.set(key, (counts.get(key) ?? 0) + 1);
      cityTotals.set(city, (cityTotals.get(city) ?? 0) + 1);
    }
  }

  return trees.map((tree): Rarity | null => {
    if (tree.details?.heritage) return "heritage";
    const key = speciesKey(tree);
    if (!key) return null;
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
    return null;
  });
}
