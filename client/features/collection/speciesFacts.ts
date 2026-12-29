/*
 * What the tree page shows about the common street trees beyond words: the
 * months each blooms in Israel, the shade it gives and where it comes from.
 * Only what a source says; what none did, or where they disagree, is null
 * or empty and the page leaves it out. A person who knows trees should
 * check it: docs/14-tree-facts.markdown has the source of every value.
 *
 * No browser code here.
 */

/** How dense the crown is, so how much sun comes through it. */
export type ShadeType = "dense" | "medium" | "dappled" | "little";

/** Where a species grows wild, as the map on its page shows it. */
export type OriginRegion =
  | "caucasus"
  | "tropicalAsia"
  | "southAsia"
  | "mediterranean"
  | "easternMediterranean"
  | "arabia"
  | "southAmerica"
  | "easternAustralia";

export type SpeciesFacts = {
  /** 1 to 12; empty when the blossom is not known or not to be seen. */
  bloom: number[];
  shade: ShadeType | null;
  origin: OriginRegion;
};

const FACTS: Record<string, SpeciesFacts> = {
  "Prunus dulcis": { bloom: [1, 2, 3], shade: "dappled", origin: "caucasus" },
  "Ficus microcarpa": { bloom: [], shade: "dense", origin: "tropicalAsia" },
  "Olea europaea": { bloom: [4, 5], shade: null, origin: "mediterranean" },
  "Ceratonia siliqua": {
    bloom: [8, 9, 10, 11],
    shade: "medium",
    origin: "mediterranean",
  },
  "Phoenix dactylifera": { bloom: [4, 5], shade: "little", origin: "arabia" },
  "Platanus orientalis": {
    bloom: [4, 5],
    shade: "medium",
    origin: "easternMediterranean",
  },
  "Jacaranda mimosifolia": {
    bloom: [5, 6],
    shade: "dappled",
    origin: "southAmerica",
  },
  "Tipuana tipu": { bloom: [5, 6], shade: "dappled", origin: "southAmerica" },
  "Melia azedarach": { bloom: [4, 5], shade: "dappled", origin: "southAsia" },
  "Brachychiton populneus": {
    bloom: [],
    shade: "medium",
    origin: "easternAustralia",
  },
};

/** Other names the data uses for the same species. */
const SAME: Record<string, string> = {
  "Ficus nitida": "Ficus microcarpa",
  "Prunus amygdalus": "Prunus dulcis",
  "Amygdalus communis": "Prunus dulcis",
  "Brachychiton populneum": "Brachychiton populneus",
};

/**
 * The name the guide has a species under. The tree data writes
 * "Jacaranda Mimosifolia"; only the genus has a capital.
 */
export function guideName(scientific: string) {
  const lower = scientific.trim().toLowerCase();
  const name = lower.charAt(0).toUpperCase() + lower.slice(1);
  return SAME[name] ?? name;
}

/**
 * A species' facts, for that species only: a plum blooms when it blooms,
 * not when its cousin the almond does.
 */
export function speciesFacts(scientific: string): SpeciesFacts | null {
  return FACTS[guideName(scientific)] ?? null;
}
