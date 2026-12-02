/*
 * Packs encoded vector tiles into one PMTiles version 3 file, in memory.
 * The format's parts are in server/lib/tiles/pmtiles.ts.
 */

import { gzipSync } from "node:zlib";
import {
  Compression,
  encodeDirectory,
  encodeHeader,
  HEADER_BYTES,
  ROOT_BYTES,
  TileType,
  tileId,
  type Entry,
} from "../../server/lib/tiles/pmtiles.ts";

export type TileBytes = { z: number; x: number; y: number; bytes: Uint8Array };

export type PmtilesOptions = {
  /** Written as the file's metadata (TileJSON-like: vector_layers etc.). */
  metadata: Record<string, unknown>;
  bounds: [number, number, number, number];
  center: [number, number];
  centerZoom: number;
};

/** The root directory, and leaf directories when the root alone is too big. */
function directories(all: Entry[]): { root: Uint8Array; leaves: Uint8Array } {
  const whole = gzipSync(encodeDirectory(all));
  if (HEADER_BYTES + whole.byteLength <= ROOT_BYTES) {
    return { root: whole, leaves: new Uint8Array() };
  }
  for (let leafSize = 4096; ; leafSize *= 2) {
    const rootEntries: Entry[] = [];
    const leafBytes: Uint8Array[] = [];
    let leafOffset = 0;
    for (let i = 0; i < all.length; i += leafSize) {
      const leaf = gzipSync(encodeDirectory(all.slice(i, i + leafSize)));
      rootEntries.push({
        tileId: all[i].tileId,
        offset: leafOffset,
        length: leaf.byteLength,
        runLength: 0,
      });
      leafBytes.push(leaf);
      leafOffset += leaf.byteLength;
    }
    const root = gzipSync(encodeDirectory(rootEntries));
    if (HEADER_BYTES + root.byteLength <= ROOT_BYTES) {
      return { root, leaves: Buffer.concat(leafBytes) };
    }
  }
}

/**
 * The whole file. Tiles are gzipped, ordered on the Hilbert curve, and the
 * directories split into leaves if the root would not fit in 16 KiB.
 */
export function writePmtiles(
  tiles: readonly TileBytes[],
  options: PmtilesOptions,
): Uint8Array {
  const ordered = tiles
    .map((tile) => ({ ...tile, id: tileId(tile.z, tile.x, tile.y) }))
    .sort((a, b) => a.id - b.id);

  const data: Uint8Array[] = [];
  const entries: Entry[] = [];
  let offset = 0;
  for (const tile of ordered) {
    const bytes = gzipSync(tile.bytes, { level: 9 });
    data.push(bytes);
    entries.push({
      tileId: tile.id,
      offset,
      length: bytes.byteLength,
      runLength: 1,
    });
    offset += bytes.byteLength;
  }

  const { root, leaves } = directories(entries);
  const metadata = gzipSync(JSON.stringify(options.metadata));
  const rootOffset = HEADER_BYTES;
  const metadataOffset = rootOffset + root.byteLength;
  const leafOffset = metadataOffset + metadata.byteLength;
  const tileOffset = leafOffset + leaves.byteLength;
  const header = encodeHeader({
    rootDirectoryOffset: rootOffset,
    rootDirectoryLength: root.byteLength,
    metadataOffset,
    metadataLength: metadata.byteLength,
    leafDirectoryOffset: leafOffset,
    leafDirectoryLength: leaves.byteLength,
    tileDataOffset: tileOffset,
    tileDataLength: offset,
    addressedTiles: entries.length,
    tileEntries: entries.length,
    tileContents: entries.length,
    clustered: true,
    internalCompression: Compression.gzip,
    tileCompression: Compression.gzip,
    tileType: TileType.mvt,
    minZoom: ordered.reduce((min, tile) => Math.min(min, tile.z), 99),
    maxZoom: ordered.reduce((max, tile) => Math.max(max, tile.z), 0),
    bounds: options.bounds,
    centerZoom: options.centerZoom,
    center: options.center,
  });
  return new Uint8Array(
    Buffer.concat([header, root, metadata, leaves, ...data]),
  );
}
