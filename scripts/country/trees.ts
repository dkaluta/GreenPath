/*
 * Packs the whole country's street trees for the routing service.
 *
 *     npm run country:trees -- --trees <trees.csv>
 *
 * Reads the national יער עירוני דיגיטלי CSV (1.6 GB, ODbL; see
 * docs/06-shade-routing.markdown), keeps the trees inside the area the graph
 * covers (coverage.json, which `npm run country:build` writes) and up to
 * 150 m past it, keeps one row per tree id (the city survey's when a tree is
 * listed twice), and writes trees.bin next to the graph, in
 * <cache>/build/<date>/. The format is in server/lib/routing/packed-trees.ts.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  encodeTrees,
  type TreeRecord,
} from "../../server/lib/routing/trees-format.ts";
import { forEachTree } from "../pilot/shade.ts";
import { Coverage, type Polygon } from "./coverage.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = process.env.COUNTRY_CACHE ?? join(HERE, ".cache");
/** Trees are kept this far outside the area, as in the city build. */
const TREE_MARGIN_M = 150;

function flag(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const builds = join(CACHE, "build");
const latest = readdirSync(builds)
  .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
  .sort()
  .at(-1);
const out = flag("--out") ?? (latest ? join(builds, latest) : undefined);
if (!out || !existsSync(join(out, "coverage.json")))
  throw new Error("Run npm run country:build first (it writes coverage.json).");
const csv =
  flag("--trees") ??
  process.env.TREES_CSV ??
  [
    join(CACHE, "trees.csv"),
    join(HERE, "..", "pilot", ".cache", "trees.csv"),
  ].find(existsSync);
if (!csv) throw new Error("Pass --trees <trees.csv>.");

const { polygons, built } = JSON.parse(
  readFileSync(join(out, "coverage.json"), "utf8"),
) as { polygons: Polygon[]; built: string };
const area = new Coverage(polygons, TREE_MARGIN_M);

const byId = new Map<string, TreeRecord>();
let read = 0;
await forEachTree(csv, (tree) => {
  read++;
  if (!area.near(tree.lng, tree.lat)) return;
  const existing = byId.get(tree.id);
  if (!existing || (existing.source === "canopy" && tree.source === "survey"))
    byId.set(tree.id, tree);
});
const bytes = encodeTrees([...byId.values()], built);
await writeFile(join(out, "trees.bin"), bytes);
console.log(
  `${read} rows read, ${byId.size} trees kept, ${Math.round(bytes.byteLength / 1e6)} MB written to ${join(out, "trees.bin")}`,
);
