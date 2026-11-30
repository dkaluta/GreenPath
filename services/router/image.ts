/*
 * Gathers what the routing service's image needs into services/router/image/:
 *
 *     npm run router:image -- <cache>/build/<date>
 *
 * Builds the server first (npm run router:build), then copies the country's
 * graph.bin, manifest.json and places.json from the build folder. See the
 * Dockerfile for building and pushing the image.
 */

import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const from = process.argv[2];
if (!from)
  throw new Error("Give the build folder: npm run router:image -- <folder>");
const files = [
  "graph.bin",
  "manifest.json",
  "places.json",
  "towns.json",
  "trees.bin",
];
for (const file of files)
  if (!existsSync(join(from, file))) throw new Error(`No ${file} in ${from}`);

execSync("npm run router:build", { stdio: "inherit" });
const out = join(HERE, "image");
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
copyFileSync(join(HERE, "dist", "server.js"), join(out, "server.js"));
for (const file of files) copyFileSync(join(from, file), join(out, file));
console.log(`Ready in ${out}`);
