/*
 * How the map moves by itself: slowly off, slowly to rest. MapLibre jumps
 * instead for people who ask for reduced motion.
 */

/** Starts and ends gently (a cubic ease in and out), `t` from 0 to 1. */
export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
}

/** To a whole route, perhaps from far away. */
export const ROUTE_GLIDE = { duration: 1100, easing: easeInOut };

/** To a tree or park already on the screen. */
export const PLACE_GLIDE = { duration: 700, easing: easeInOut };
