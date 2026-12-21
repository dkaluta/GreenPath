import { VectorTile } from "@mapbox/vector-tile";
import { rarityFrom, type Rarity } from "@shared/rarity";
import { PbfReader } from "pbf";
import { gunzip, readTile } from "../../routes/tiles";
import { Compression } from "./pmtiles";

/*
 * A tree's rarity mark (shared/rarity.ts), read from the tree tiles in R2:
 * the tiles are where the mark is worked out, so the server takes it from
 * there rather than from the request. One range read of one tile, or a few
 * when the tree stands near a tile's edge.
 */

/** The zoom the tiles hold each tree at (scripts/country/tree-tiles.ts). */
const TREE_ZOOM = 15;

/** How far from the given point the tree may stand, in degrees (~30 m). */
const SLACK_DEG = 0.0003;

/** The zoom-15 tile a point is in. */
export function tileAt(lng: number, lat: number): [number, number] {
  const n = 2 ** TREE_ZOOM;
  const x = Math.floor(((lng + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  );
  return [x, y];
}

type Bucket = Parameters<typeof readTile>[0];

/**
 * The mark of tree `id` standing near `at`, or null if it has none, is not
 * in the tiles, or the tiles cannot be read: a missing mark never stops a
 * check from being saved.
 */
export async function rarityOf(
  bucket: Bucket | undefined,
  id: string,
  at: { lat: number; lng: number },
): Promise<Rarity | null> {
  if (!bucket) return null;
  const tiles = new Map<string, [number, number]>();
  for (const dx of [-SLACK_DEG, SLACK_DEG])
    for (const dy of [-SLACK_DEG, SLACK_DEG]) {
      const tile = tileAt(at.lng + dx, at.lat + dy);
      tiles.set(tile.join("/"), tile);
    }
  try {
    for (const [x, y] of tiles.values()) {
      const tile = await readTile(bucket, TREE_ZOOM, x, y);
      if (!tile) continue;
      const bytes =
        tile.compression === Compression.gzip
          ? await gunzip(tile.bytes)
          : tile.bytes;
      const layer = new VectorTile(new PbfReader(bytes)).layers.trees;
      if (!layer) continue;
      for (let i = 0; i < layer.length; i++) {
        const { properties } = layer.feature(i);
        if (properties.id === id) return rarityFrom(properties.rare);
      }
    }
  } catch (error) {
    console.error("reading a tree's rarity failed:", error);
  }
  return null;
}
