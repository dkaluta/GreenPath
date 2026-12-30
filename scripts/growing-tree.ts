/*
 * The level-up screen's trees and ring.
 *
 * From the designers' 3D models, one OBJ for each stage of growth ("שלב 1
 * נבט.obj" to "שלב 5 עץ בוגר.obj"), into client/features/collection/growth/:
 *
 * - stage-<1 to 5>.json: the model as `v`, its corners (x, y, z, x, y, z…),
 *   and `f`, three corners for each triangle. Units of a ten-thousandth of
 *   the side of the square it is drawn in (turningTree.ts), from the middle
 *   of the tree. The stages keep their sizes next to each other: a sprout
 *   stays small. The web draws them on a canvas and the phone apps in a view
 *   of their own (mobile/modules/turning-tree).
 *
 * And into mobile/assets/growth/, as the phone has nothing to draw an arc
 * with:
 *
 * - arc-<1 to 5>.png: the ring's filled part, a fifth for each stage, from
 *   the top clockwise. Black on transparency, tinted by the app.
 *
 *     node scripts/growing-tree.ts <folder of the OBJ files>
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

type Sharp = {
  png(options?: object): Sharp;
  toFile(path: string): Promise<{ size: number }>;
};
const require = createRequire(import.meta.url);
const sharp = require("sharp") as (input: Buffer) => Sharp;

const root = fileURLToPath(new URL("..", import.meta.url));
const meshes = `${root}client/features/collection/growth/`;
const pictures = `${root}mobile/assets/growth/`;

/** The grown tree, 1.392 high in its file, takes 72% of the square. */
const SCALE = (0.72 / 1.392) * 10_000;

const folder = process.argv[2];
if (!folder) {
  console.error("Usage: node scripts/growing-tree.ts <folder of OBJ files>");
  process.exit(1);
}
const files = readdirSync(folder).filter((name) => name.endsWith(".obj"));

mkdirSync(meshes, { recursive: true });
mkdirSync(pictures, { recursive: true });
for (let level = 1; level <= 5; level++) {
  const name = files.find((file) => file.includes(String(level)));
  if (!name) throw new Error(`No OBJ file for stage ${level} in ${folder}`);
  const lines = readFileSync(join(folder, name), "utf8").split(/\r?\n/);
  const corners = lines
    .filter((line) => line.startsWith("v "))
    .map((line) => line.split(/\s+/).slice(1, 4).map(Number));
  const middle = Math.max(...corners.map((corner) => corner[1]!)) / 2;
  const v = corners.flatMap(([x, y, z]) =>
    [x!, y! - middle, z!].map((n) => Math.round(n * SCALE)),
  );
  const f = lines
    .filter((line) => line.startsWith("f "))
    .flatMap((line) => {
      // "12/3/4" is corner 12, counted from 1; the rest is for its texture.
      const [first, ...rest] = line
        .trim()
        .split(/\s+/)
        .slice(1)
        .map((corner) => parseInt(corner, 10) - 1);
      // A face of more corners is a fan of triangles.
      return rest.slice(1).flatMap((to, i) => [first!, rest[i]!, to]);
    });
  writeFileSync(`${meshes}stage-${level}.json`, JSON.stringify({ v, f }));

  // As the web's ring: 230 across, a radius of 108.5 and a line of 11.5.
  const around = 2 * Math.PI * 108.5;
  await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="690" height="690" viewBox="0 0 230 230"><circle cx="115" cy="115" r="108.5" fill="none" stroke="#000" stroke-width="11.5" stroke-dasharray="${around}" stroke-dashoffset="${around * (1 - level / 5)}" transform="rotate(-90 115 115)"/></svg>`,
    ),
  )
    .png()
    .toFile(`${pictures}arc-${level}.png`);
  console.log(
    `stage ${level}: ${v.length / 3} corners, ${f.length / 3} triangles`,
  );
}
