/*
 * The phone's drawings: PNGs at 3× of the Figma's own vectors
 * (mobile/assets/art/src/, from the "Ready for dev" page 1051:1414), into
 * mobile/assets/art/, and the list of them (mobile/src/art/images.ts).
 *
 * Every picture is one colour on transparency, drawn black: the app tints
 * it (React Native's `tintColor`), so the same file serves light and dark.
 * - tree-<kind>: the kind's tree drawing, filled (the garden, its tabs and
 *   rows, the verified-photo animation).
 * - tree-<kind>-dashed: the same tree as a dashed outline, a tree still to
 *   find in the garden. One outline around the whole tree: where its
 *   pieces overlap, the lines inside are left out, as in the Figma.
 * - camera-guide: the dashed tree laid over a photo just taken.
 * - splash-crown and splash-crown-dashed: the logo's crown, which flies into
 *   its outline on the launch screen.
 * - profile-rock: "me" (Figma 1058:955), the light rock
 *   under the rank's tree, in the progress ring that opens the menu.
 * - turn-<way>: navigation's arrows (Figma "חיצים", 2048:4271); the same
 *   files as the web's (client/pages/navigate/assets/).
 * - rank-<key>: the five stages of growth (Figma 1289:442), the rank's tree
 *   in "me"; the same files as the web's (client/features/collection/art/).
 *
 * Run again after changing a source drawing:
 *
 *     node scripts/app-art.ts
 */

import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = require("sharp") as (
  input: Buffer,
  options?: object,
) => {
  resize(options: object): {
    png(): { toFile(path: string): Promise<unknown> };
  };
};

const SCALE = 3;
const root = fileURLToPath(new URL("..", import.meta.url));
const src = `${root}mobile/assets/art/src/`;
const out = `${root}mobile/assets/art/`;

/** Height on screen in points, the largest each picture is drawn at. */
const HEIGHT: Record<string, number> = {
  tree: 220,
  "camera-guide": 489,
  "splash-crown": 89,
  profile: 56,
  rank: 56,
  turn: 41,
};

/** The viewBox's height, to size the dashes in the drawing's own units. */
function viewBoxHeight(svg: string) {
  const box = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1]?.trim().split(/\s+/);
  return box ? Number(box[3]) : 100;
}

/** Fills become black; colour comes from the app's tint. */
function filled(svg: string) {
  return svg.replace(/fill="#[0-9a-fA-F]{3,8}"/g, 'fill="#000"');
}

/**
 * Every filled path becomes a dashed outline, in proportion to the height
 * it is drawn at: by default a 1.5 pt line in 4.5 pt dashes at `points` tall.
 */
function dashed(
  svg: string,
  points: number,
  [line, dash, gap] = [1.5, 4.5, 3],
) {
  const unit = viewBoxHeight(svg) / points;
  return svg.replace(
    /fill="#[0-9a-fA-F]{3,8}"/g,
    `fill="none" stroke="#000" stroke-width="${line! * unit}" stroke-dasharray="${dash! * unit} ${gap! * unit}" stroke-linejoin="round"`,
  );
}

/** The garden's trees still to find (Figma 1841:3185). */
const TREE_DASH = [2, 6, 6];

/**
 * One outline for a drawing of several overlapping pieces: each piece's
 * line shows only where it is not inside another piece.
 */
function outlined(svg: string) {
  const paths = svg.match(/<path\b[^>]*\/>/g) ?? [];
  if (paths.length < 2) return svg;
  const [x, y, width, height] = /viewBox="([\d.\s-]+)"/
    .exec(svg)![1]!
    .trim()
    .split(/\s+/);
  const box = `x="${x}" y="${y}" width="${width}" height="${height}"`;
  const shapes = paths.map((path) => /\bd="([^"]+)"/.exec(path)![1]!);
  const masks = shapes.map((_, index) => {
    const others = shapes
      .filter((_, other) => other !== index)
      .map((d) => `<path fill="#000" d="${d}"/>`);
    return `<mask id="m${index}" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff"/>${others.join("")}</mask>`;
  });
  let index = 0;
  return svg
    .replace(/<path\b(?=[^>]*\/>)/g, () => `<path mask="url(#m${index++})"`)
    .replace(/<svg[^>]*>/, (tag) => `${tag}<defs>${masks.join("")}</defs>`);
}

// Clear the old PNGs, keep the sources.
for (const file of readdirSync(out, { withFileTypes: true }))
  if (file.isFile() && file.name.endsWith(".png")) rmSync(out + file.name);
mkdirSync(out, { recursive: true });

const names: string[] = [];
async function write(name: string, svg: string, points: number) {
  // A margin, so a line on the edge is not cut.
  const height = Math.round(points * SCALE);
  await sharp(Buffer.from(svg), {
    density: 72 * SCALE * (points / viewBoxHeight(svg)) * 1.0,
  })
    .resize({
      height,
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toFile(`${out}${name}@${SCALE}x.png`);
  names.push(name);
}

for (const file of readdirSync(src).sort()) {
  if (!file.endsWith(".svg")) continue;
  const name = file.slice(0, -4);
  const svg = readFileSync(src + file, "utf8");
  const points = HEIGHT[name] ?? HEIGHT[name.split("-")[0]!] ?? 100;
  if (name === "camera-guide") {
    // Already a dashed line in the Figma.
    await write(name, svg.replace(/stroke="[^"]+"/g, 'stroke="#000"'), points);
    continue;
  }
  await write(name, filled(svg), points);
  // "Me", the ranks and the arrows are never drawn as outlines.
  if (!/^(profile|rank|turn)-/.test(name))
    await write(
      `${name}-dashed`,
      name.startsWith("tree-")
        ? outlined(dashed(svg, points, TREE_DASH))
        : dashed(svg, points),
      points,
    );
}

/*
 * The launch screen's crown (app.json, expo-splash-screen), in colour: the
 * system draws it before the app runs, so it cannot be tinted: the map's
 * brown on the Figma's yellow.
 */
const crown = readFileSync(`${src}splash-crown.svg`, "utf8");
for (const [name, colour] of [["splash-light", "#584537"]] as const) {
  // Twice the size it shows (imageWidth 120 in app.json), at 3×.
  await sharp(
    Buffer.from(
      dashed(crown, 89).replace(/stroke="#000"/g, `stroke="${colour}"`),
    ),
    { density: 72 * SCALE * 2 },
  )
    .resize({
      width: 120 * SCALE,
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toFile(`${root}mobile/assets/${name}.png`);
}

writeFileSync(
  `${root}mobile/src/art/images.ts`,
  [
    "// Made by scripts/app-art.ts: run `node scripts/app-art.ts`, don't edit.",
    "// Metro bundles pictures only through require().",
    "/* eslint-disable @typescript-eslint/no-require-imports */",
    'import type { ImageRequireSource } from "react-native";',
    "",
    "/** One-colour drawings, to tint. */",
    "export const ART = {",
    ...names.map(
      (n) =>
        `  "${n}": require("../../assets/art/${n}.png") as ImageRequireSource,`,
    ),
    "} as const;",
    "",
    "export type ArtName = keyof typeof ART;",
    "",
  ].join("\n"),
);
console.log(`${names.length} pictures`);
