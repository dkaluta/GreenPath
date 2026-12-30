/* No browser code here: the phone app spaces its trees the same way. */

/**
 * One tree to verify in this many metres of route, as Ready for dev's
 * navigation spaces them (1058:685): every street tree would crowd it.
 */
export const TREE_SPACING_M = 50;

/**
 * The trees along the line, the first of each `spacing` metres, in order.
 * The ones `wanted` picks go first, and the rest around them.
 */
export function spacedAlong<T extends { snap: { along: number } }>(
  trees: T[],
  spacing = TREE_SPACING_M,
  wanted: (tree: T) => boolean = () => false,
): T[] {
  const byPlace = (a: T, b: T) => a.snap.along - b.snap.along;
  const sorted = [...trees].sort(byPlace);
  const kept: T[] = [];
  for (const tree of [
    ...sorted.filter(wanted),
    ...sorted.filter((tree) => !wanted(tree)),
  ]) {
    if (
      kept.every(
        (other) => Math.abs(tree.snap.along - other.snap.along) >= spacing,
      )
    )
      kept.push(tree);
  }
  return kept.sort(byPlace);
}
