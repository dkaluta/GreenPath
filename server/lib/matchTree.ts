import { metresBetween } from "@shared/schemas/contribution";
import type { Point } from "@shared/schemas/report";

/*
 * Which tree a photo is of, from its geotag. The tree the app asked about,
 * unless the phone was clearly by another one: people photograph the tree
 * in front of them, and that is not always the one the app meant.
 */

export type Candidate = Point & { id: string; species: string | null };
export type Geotag = Point & { accuracy_m: number };

/** A fix vaguer than this cannot tell one street tree from the next. */
export const MAX_MATCH_ACCURACY_M = 20;
/** How far back from a tree people stand to fit it in the picture. */
export const STANDING_BACK_M = 12;

const genus = (name: string | null) =>
  name?.trim().split(/\s+/)[0]?.toLowerCase() || null;

export function matchTree(
  asked: Candidate,
  nearby: Candidate[],
  geotag: Geotag | null,
  /** What recognition says it is, once it has. */
  species: string | null = null,
): Candidate {
  if (!geotag || geotag.accuracy_m > MAX_MATCH_ACCURACY_M) return asked;
  const reach = geotag.accuracy_m + STANDING_BACK_M;
  const inReach = [asked, ...nearby.filter((tree) => tree.id !== asked.id)]
    .map((tree) => ({ tree, metres: metresBetween(geotag, tree) }))
    .filter(({ metres }) => metres <= reach)
    .sort((a, b) => a.metres - b.metres);

  const looks = genus(species);
  const alike = inReach.filter(
    ({ tree }) => looks !== null && genus(tree.species) === looks,
  );
  const askedIsNear = inReach.some(({ tree }) => tree === asked);
  if (askedIsNear) {
    // Another tree only when the data says the asked one is something else
    // and that a tree beside it is what the photo shows.
    const other =
      looks && asked.species && genus(asked.species) !== looks
        ? alike[0]?.tree
        : undefined;
    return other ?? asked;
  }
  return (alike[0] ?? inReach[0])?.tree ?? asked;
}
