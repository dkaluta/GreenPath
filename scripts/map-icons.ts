/*
 * The phone map's marker pictures: PNGs at 3× of the very SVGs the web
 * draws at run time (client/features/map/markerIcons.ts), in the map's
 * colours, into mobile/assets/map/, and the list of them the phone hands
 * to MapLibre (mobile/src/map/markerImages.ts).
 *
 * Run again after changing markerIcons.ts or a marker colour:
 *
 *     node scripts/map-icons.ts
 *
 * Uses sharp, which the Cloudflare tooling already installs.
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  FALLBACK_MAP_COLORS,
  markerColors,
} from "../client/features/map/colors.ts";
import { allIcons } from "../client/features/map/markerIcons.ts";

const require = createRequire(import.meta.url);
const sharp = require("sharp") as (
  input: Buffer,
  options?: object,
) => {
  png(): { toFile(path: string): Promise<unknown> };
};

const SCALE = 3;
const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}mobile/assets/map/`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// The phone's map colours (mobile/src/map/style.ts, MAP_COLORS); a test
// there checks the phone has a picture for every name its style asks for.
const icons = new Map(
  allIcons(markerColors(FALLBACK_MAP_COLORS)).map((icon) => [icon.name, icon]),
);
for (const icon of icons.values()) {
  await sharp(Buffer.from(icon.svg), { density: 72 * SCALE })
    .png()
    .toFile(`${out}${icon.name}@${SCALE}x.png`);
}

const names = [...icons.keys()].sort();
writeFileSync(
  `${root}mobile/src/map/markerImages.ts`,
  `// Made by scripts/map-icons.ts: run \`node scripts/map-icons.ts\`, don't edit.
// Metro bundles pictures only through require().
/* eslint-disable @typescript-eslint/no-require-imports */
import type { ImageRequireSource } from "react-native";

/** The marker pictures by the names the map style uses (markerIcons.ts). */
export const MARKER_IMAGES: Record<string, ImageRequireSource> = {
${names.map((name) => `  "${name}": require("../../assets/map/${name}.png"),`).join("\n")}
};
`,
);
console.log(`${names.length} pictures in mobile/assets/map/`);
