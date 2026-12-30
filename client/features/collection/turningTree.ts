/*
 * A 3D tree turning on its trunk, as the designers' page moves it: a turn
 * every four seconds, bobbing a little and leaning towards the viewer. One
 * flat colour with a soil grain printed on it, no light or shadow, so which
 * triangle is in front does not matter and any canvas can draw it.
 *
 * The phone apps move it the same way in a view of their own: keep
 * mobile/modules/turning-tree (TurningTreeView.swift and .kt) in step.
 *
 * No browser code here, for the tests.
 */

/** A model from scripts/growing-tree.ts. */
export type TreeMesh = {
  /** x, y, z of each corner, in ten-thousandths of the square's side. */
  v: number[];
  /** Three corners for each triangle. */
  f: number[];
};

/** One full turn. It bobs twice in it, so it ends as it began. */
export const TURN_SECONDS = 4;
const UNIT = 1 / 10_000;
/** How far it bobs up and down, as a part of the square's side. */
const BOB = 0.0083;

/**
 * Where each corner is drawn at `seconds`, as x, y pairs across a square of
 * `side`, from its top left corner.
 */
export function cornersAt(
  mesh: TreeMesh,
  seconds: number,
  side: number,
  into: Float32Array<ArrayBuffer> = new Float32Array((mesh.v.length / 3) * 2),
): Float32Array<ArrayBuffer> {
  const turn = (2 * Math.PI * seconds) / TURN_SECONDS;
  const bob = BOB * Math.sin(2 * turn);
  const lean = ((12 + 3 * Math.sin(2 * turn + 1)) * Math.PI) / 180;
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const [cl, sl] = [Math.cos(lean), Math.sin(lean)];
  for (let i = 0, o = 0; i < mesh.v.length; i += 3, o += 2) {
    const x = mesh.v[i]! * UNIT;
    const y = mesh.v[i + 1]! * UNIT;
    const z = mesh.v[i + 2]! * UNIT;
    const depth = z * ct - x * st;
    into[o] = (0.5 + x * ct + z * st) * side;
    into[o + 1] = (0.5 - (y * cl - depth * sl) - bob) * side;
  }
  return into;
}

/**
 * The soil grain: `side` × `side` pixels of black and white, mostly clear,
 * the same every time. Coarse specks of two pixels, fine ones of one, and a
 * few dark crumbs.
 */
export function soilGrain(side: number) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const across = (side >> 1) + 1;
  const coarse = Float32Array.from(
    { length: across * across },
    () => random() * 2 - 1,
  );
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const crumb = random();
      const shade =
        coarse[(y >> 1) * across + (x >> 1)]! * 0.09 +
        (random() * 2 - 1) * 0.05 -
        (crumb > 0.985 ? 0.12 : 0) -
        (crumb < 0.012 ? 0.14 : 0);
      const at = (y * side + x) * 4;
      pixels.fill(shade < 0 ? 0 : 255, at, at + 3);
      pixels[at + 3] = Math.abs(shade) * 170;
    }
  return pixels;
}
