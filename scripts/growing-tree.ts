/*
 * The level-up screen's pictures for the phone (mobile/src/check/), which
 * has nothing to draw a path with: from the outlines the web draws itself
 * (client/features/collection/growth/, Figma 1762:30416 to 1762:30531,
 * "עץ תלת ממד"), into mobile/assets/growth/:
 *
 * - tree-<1 to 5>.gif: the stage's tree turning on its trunk, 80 frames of
 *   50 ms. A GIF has no half-transparent pixels, so it is drawn in its two
 *   colours, the brown on the disc's yellow (paneColors), and shown inside
 *   the disc.
 * - tree-<1 to 5>-still.png: its first frame, for Reduce Motion.
 * - arc-<1 to 5>.png: the ring's filled part, a fifth for each stage, from
 *   the top clockwise. Black on transparency, tinted by the app.
 *
 *     node scripts/growing-tree.ts
 */

import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

type Sharp = {
  gif(options: object): Sharp;
  png(options?: object): Sharp;
  toFile(path: string): Promise<{ size: number }>;
};
const require = createRequire(import.meta.url);
const sharp = require("sharp") as (
  input: Buffer | Buffer[],
  options?: object,
) => Sharp;

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}mobile/assets/growth/`;
/** mobile/src/theme/colors.ts: paneColors.brown on paneColors.disc. */
const TREE = "#584533";
const DISC = "#f2f59a";
/** Pixels a side: 207 points at 3×. */
const SIDE = 621;
const FRAME_MS = 50;

mkdirSync(out, { recursive: true });
for (let level = 1; level <= 5; level++) {
  const frames = JSON.parse(
    readFileSync(
      `${root}client/features/collection/growth/stage-${level}.json`,
      "utf8",
    ),
  ) as string[];
  const pictures = frames.map((d) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 621 621"><rect width="621" height="621" fill="${DISC}"/><path d="${d}" fill="${TREE}" fill-rule="evenodd"/></svg>`,
    ),
  );
  const { size } = await sharp(pictures, { join: { animated: true } })
    // The two colours and the steps between them, for smooth edges.
    .gif({ colours: 16, dither: 0, delay: FRAME_MS, loop: 0, effort: 10 })
    .toFile(`${out}tree-${level}.gif`);
  await sharp(pictures[0]!)
    .png({ palette: true })
    .toFile(`${out}tree-${level}-still.png`);

  // As the web's ring: 230 across, a radius of 108.5 and a line of 11.5.
  const around = 2 * Math.PI * 108.5;
  await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="690" height="690" viewBox="0 0 230 230"><circle cx="115" cy="115" r="108.5" fill="none" stroke="#000" stroke-width="11.5" stroke-dasharray="${around}" stroke-dashoffset="${around * (1 - level / 5)}" transform="rotate(-90 115 115)"/></svg>`,
    ),
  )
    .png()
    .toFile(`${out}arc-${level}.png`);
  console.log(`stage ${level}: ${Math.round(size / 1024)} KB`);
}
