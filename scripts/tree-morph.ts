/*
 * The trees' morph while routes load (the Figma's "tree morph" video): each
 * kind of tree in turn, melting into the next. The in-between frames are a
 * "gooey" blend of the two drawings: crossfaded, blurred, and cut back to a
 * sharp edge, so the shapes flow into each other instead of fading.
 *
 * One picture, a grid: a row for each step, from a tree (its first cell)
 * through the in-betweens to the next tree's row. Black on transparency,
 * tinted by the app, at 3× for the phone and the web alike:
 *
 *     mobile/assets/morph/tree-morph@3x.png
 *     client/public/art/tree-morph.png
 *
 * Its layout is client/features/routes/morphFrames.ts's: change both.
 *
 *     node scripts/tree-morph.ts
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  MORPH_CELL,
  MORPH_IN_BETWEEN,
  MORPH_ORDER,
} from "../client/features/routes/morphFrames.ts";

type Sharp = {
  resize(options: object): Sharp;
  extend(options: object): Sharp;
  blur(sigma: number): Sharp;
  ensureAlpha(): Sharp;
  extractChannel(channel: number | string): Sharp;
  raw(): Sharp;
  png(): Sharp;
  toBuffer(options?: {
    resolveWithObject: true;
  }): Promise<{ data: Buffer; info: { width: number; height: number } }>;
  toFile(path: string): Promise<unknown>;
};
const require = createRequire(import.meta.url);
const sharp = require("sharp") as (
  input: Buffer | string,
  options?: object,
) => Sharp;

const SCALE = 3;
const root = fileURLToPath(new URL("..", import.meta.url));
const W = MORPH_CELL.width * SCALE;
const H = MORPH_CELL.height * SCALE;
/** The tree's height in its cell; room around it for the blur. */
const TREE = MORPH_CELL.tree * SCALE;
const PAD_BOTTOM = Math.round((H - TREE) / 2);

/** A tree's coverage, 0 to 1, in a cell: centred, standing on the line. */
async function coverage(kind: string): Promise<Float32Array> {
  const svg = readFileSync(
    `${root}mobile/assets/art/src/tree-${kind}.svg`,
    "utf8",
  ).replace(/fill="#[0-9a-fA-F]{3,8}"/g, 'fill="#000"');
  const { data, info } = await sharp(Buffer.from(svg), { density: 72 * 12 })
    .resize({ height: TREE })
    .ensureAlpha()
    .extractChannel("alpha")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = new Float32Array(W * H);
  const left = Math.round((W - info.width) / 2);
  const top = H - PAD_BOTTOM - info.height;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      out[(top + y) * W + left + x] = data[y * info.width + x]! / 255;
  return out;
}

async function blur(values: Float32Array, sigma: number) {
  const bytes = Buffer.from(values.map((v) => Math.round(v * 255)));
  const { data } = await sharp(bytes, {
    raw: { width: W, height: H, channels: 1 },
  })
    .blur(sigma)
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return Float32Array.from(data, (v) => v / 255);
}

/** A blend `f` of the way from a to b, gooey. */
async function blend(a: Float32Array, b: Float32Array, f: number) {
  const mixed = a.map((v, i) => v * (1 - f) + b[i]! * f);
  // Softest halfway, so the drawings at either end stay as drawn.
  const soft = await blur(mixed, 1 + 2.5 * SCALE * Math.sin(Math.PI * f));
  // Cut back to an edge a little below half: halfway, both shapes show.
  const edge = 0.45;
  const aa = 0.06;
  return soft.map((v) => Math.min(1, Math.max(0, (v - edge + aa) / (2 * aa))));
}

const cells: Float32Array[][] = [];
const trees = await Promise.all(MORPH_ORDER.map(coverage));
for (let row = 0; row < trees.length; row++) {
  const from = trees[row]!;
  const to = trees[(row + 1) % trees.length]!;
  const cols = [from];
  for (let k = 1; k <= MORPH_IN_BETWEEN; k++)
    cols.push(await blend(from, to, k / (MORPH_IN_BETWEEN + 1)));
  cells.push(cols);
}

const cols = MORPH_IN_BETWEEN + 1;
const rows = cells.length;
const sheet = Buffer.alloc(W * cols * H * rows * 4);
cells.forEach((row, r) =>
  row.forEach((cell, c) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = ((r * H + y) * W * cols + c * W + x) * 4;
        sheet[i + 3] = Math.round(cell[y * W + x]! * 255);
      }
  }),
);

const png = await sharp(sheet, {
  raw: { width: W * cols, height: H * rows, channels: 4 },
})
  .png()
  .toBuffer({ resolveWithObject: true });
// Not in mobile/assets/art/, which scripts/app-art.ts clears.
mkdirSync(`${root}mobile/assets/morph`, { recursive: true });
writeFileSync(`${root}mobile/assets/morph/tree-morph@3x.png`, png.data);
mkdirSync(`${root}client/public/art`, { recursive: true });
writeFileSync(`${root}client/public/art/tree-morph.png`, png.data);
console.log(`${cols} × ${rows} cells of ${W} × ${H}`);
