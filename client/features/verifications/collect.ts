/*
 * The end of the scan (Figma "סורקים את העץ", 1841:4714), on the web and
 * the phone: the drawings stop on the tree that was found, it stands a
 * moment, then shrinks into the person's avatar.
 */

/** How long the tree that was found stands before it goes, in ms. */
export const STAND_MS = 900;
/** How long it takes to shrink into the avatar. */
export const COLLECT_MS = 600;
/** From the tree being found until the comparison opens. */
export const FOUND_MS = STAND_MS + COLLECT_MS + 250;
/** The same with no avatar to go to, or under reduced motion. */
export const FOUND_STILL_MS = 700;

type Box = { x: number; y: number; width: number; height: number };

/** The move that puts the middle of `from` on `to`'s, at its height. */
export function moveInto(from: Box, to: Box) {
  return {
    x: to.x + to.width / 2 - (from.x + from.width / 2),
    y: to.y + to.height / 2 - (from.y + from.height / 2),
    scale: to.height / from.height,
  };
}
