import type { Rarity } from "@shared/rarity";
import type { Collection } from "@shared/schemas/verification";
import { KINDS, kindFor, type TreeKind } from "./kinds";

/** One tree the person checked: a tree in the garden, a row of the list. */
export type FoundTree = {
  key: string;
  /** The species' scientific name, as the API gives it. */
  species: string;
  kind: TreeKind;
  at: string;
  street: string | null;
  /** Why the tree was rare when it was found, if it was. */
  rarity: Rarity | null;
};

/** Every confirmation, newest first, with its species' kind. */
export function foundTrees(collection: Collection): FoundTree[] {
  return collection.species
    .flatMap((entry) =>
      entry.verifications.map((check, index) => ({
        key: `${entry.species}-${index}-${check.at}`,
        species: entry.species,
        kind: kindFor({ latin: entry.species }),
        at: check.at,
        street: check.street,
        // A server from before the marks sends none.
        rarity: check.rarity ?? null,
      })),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** How many trees of each kind; kinds with none are left out. */
export function countByKind(trees: FoundTree[]): Map<TreeKind, number> {
  const counts = new Map<TreeKind, number>();
  for (const tree of trees)
    counts.set(tree.kind, (counts.get(tree.kind) ?? 0) + 1);
  return counts;
}

/** The kinds not found yet, in the garden's order. */
export function kindsToFind(counts: Map<TreeKind, number>): TreeKind[] {
  return KINDS.filter((kind) => !counts.has(kind));
}

/** How wide each kind's drawing is for its height (client/features/collection/art/). */
const RATIO: Record<TreeKind, number> = {
  broad: 0.793,
  flowering: 0.741,
  columnar: 0.277,
  fruit: 0.636,
  pine: 0.567,
  palm: 0.647,
  eucalyptus: 0.396,
  weeping: 0.629,
  other: 0.546,
};

/** How wide a kind's drawing is at `height`. */
export function treeWidth(kind: TreeKind, height: number) {
  return height * RATIO[kind];
}
