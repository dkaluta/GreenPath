/*
 * The access byte of a graph edge (RawGraph.access in graph.ts): stairs and
 * benches, for gentle routes. No imports, so the graph builds
 * (scripts/pilot/access.ts) can run it straight from Node, as with
 * trees-format.ts.
 */

/** A bench this close to a street piece, in metres, is on the way. */
export const BENCH_REACH_M = 20;

/** The access byte of one edge (RawGraph.access). */
export function accessByte(stairs: boolean, benches: number) {
  return (
    (Math.min(127, Math.max(0, Math.round(benches))) << 1) | (stairs ? 1 : 0)
  );
}

/** Whether an access byte says stairs. */
export function isStairs(access: number) {
  return (access & 1) === 1;
}

/** The benches an access byte counts. */
export function benchesOf(access: number) {
  return access >> 1;
}
