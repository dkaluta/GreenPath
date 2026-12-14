/*
 * The trees' morph while routes load (the Figma's "tree morph" video):
 * the kinds of tree in its order, each held a moment, then melting into
 * the next. The frames are one picture, a grid that scripts/tree-morph.ts
 * draws: a row for each tree, its first cell the tree as drawn and the
 * rest the in-betweens on the way to the next row's tree.
 *
 * Shared by the web (TreeMorph.tsx) and the phone
 * (mobile/src/routes/TreeMorph.tsx).
 */

/** The video's order. */
export const MORPH_ORDER = [
  "other",
  "broad",
  "flowering",
  "palm",
  "columnar",
  "fruit",
  "pine",
  "eucalyptus",
  "weeping",
] as const;

/** In-between frames from one tree to the next. */
export const MORPH_IN_BETWEEN = 5;

/** A cell, in points: the tree stands `tree` tall in it, centred. */
export const MORPH_CELL = { width: 72, height: 84, tree: 72 } as const;

/** Each tree is held this long, then melts into the next in this long. */
export const MORPH_HOLD_MS = 400;
export const MORPH_FRAME_MS = 30;

/** One tree's turn: held, then each in-between. */
export const MORPH_STEP_MS = MORPH_HOLD_MS + MORPH_IN_BETWEEN * MORPH_FRAME_MS;

/** All the trees, round to the first again. */
export const MORPH_LOOP_MS = MORPH_ORDER.length * MORPH_STEP_MS;

/** Which cell shows `ms` into the loop: its row and column. */
export function morphCell(ms: number) {
  const at = ((ms % MORPH_LOOP_MS) + MORPH_LOOP_MS) % MORPH_LOOP_MS;
  const row = Math.floor(at / MORPH_STEP_MS);
  const into = at - row * MORPH_STEP_MS;
  const col =
    into < MORPH_HOLD_MS
      ? 0
      : 1 + Math.floor((into - MORPH_HOLD_MS) / MORPH_FRAME_MS);
  return { row, col: Math.min(col, MORPH_IN_BETWEEN) };
}
