import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import {
  Compression,
  decodeDirectory,
  decodeHeader,
  findEntry,
  ROOT_BYTES,
  tileId,
  type Entry,
  type Header,
} from "../lib/tiles/pmtiles";

/*
 * GET /api/tiles/trees/:z/:x/:y
 *
 * The map's street trees as vector tiles, read out of one PMTiles file in
 * R2 (TREE_TILES, key trees.pmtiles; built by `npm run country:tree-tiles`,
 * see docs/09-tree-tiles.markdown). The header and directory stay in the
 * Worker's memory, so a tile is one range read; maps keep tiles for a day.
 *
 * Answers 204 where there are no trees, which maps treat as an empty tile,
 * and also when the bucket is not set up yet, so the map simply has no
 * trees rather than errors.
 */

export const TREE_TILES_KEY = "trees.pmtiles";
const DAY = 24 * 60 * 60;
type Bucket = Pick<R2Bucket, "get">;

/** Thrown when the file was replaced since its directory was read. */
class Changed extends Error {}

/**
 * Bytes of the file. With `etag`, only from that version of it: a new upload
 * has its tiles elsewhere, so the directory must be read again.
 */
async function readRange(
  bucket: Bucket,
  offset: number,
  length: number,
  etag?: string,
) {
  const object = await bucket.get(TREE_TILES_KEY, {
    range: { offset, length },
    ...(etag ? { onlyIf: { etagMatches: etag } } : {}),
  });
  if (!object) return null;
  // A failed condition returns the object's details without its body.
  if (!("arrayBuffer" in object)) throw new Changed();
  return {
    bytes: new Uint8Array(await object.arrayBuffer()),
    etag: object.etag,
  };
}

export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

type Archive = {
  etag: string;
  header: Header;
  root: Entry[];
  leaves: Map<number, Entry[]>;
};
/** Per bucket, since tests hand in their own. */
const archives = new WeakMap<Bucket, Archive>();

async function openArchive(bucket: Bucket): Promise<Archive | null> {
  const cached = archives.get(bucket);
  if (cached) return cached;
  const start = await readRange(bucket, 0, ROOT_BYTES);
  if (!start) return null;
  const header = decodeHeader(start.bytes);
  if (header.internalCompression !== Compression.gzip) {
    throw new Error("The tree tiles' directories must be gzipped.");
  }
  const root = decodeDirectory(
    await gunzip(
      start.bytes.subarray(
        header.rootDirectoryOffset,
        header.rootDirectoryOffset + header.rootDirectoryLength,
      ),
    ),
  );
  const archive = { etag: start.etag, header, root, leaves: new Map() };
  archives.set(bucket, archive);
  return archive;
}

async function findTile(bucket: Bucket, z: number, x: number, y: number) {
  const archive = await openArchive(bucket);
  if (!archive) return null;
  const { header, etag } = archive;
  if (z < header.minZoom || z > header.maxZoom) return null;
  const id = tileId(z, x, y);
  let entries = archive.root;
  // PMTiles allows a few levels of leaves; ours has one at most.
  for (let depth = 0; depth < 4; depth++) {
    const entry = findEntry(entries, id);
    if (!entry) return null;
    if (entry.runLength > 0) {
      const read = await readRange(
        bucket,
        header.tileDataOffset + entry.offset,
        entry.length,
        etag,
      );
      return read
        ? { bytes: read.bytes, compression: header.tileCompression }
        : null;
    }
    const at = header.leafDirectoryOffset + entry.offset;
    let leaf = archive.leaves.get(at);
    if (!leaf) {
      const read = await readRange(bucket, at, entry.length, etag);
      if (!read) return null;
      leaf = decodeDirectory(await gunzip(read.bytes));
      // A country's worth of leaves is a few dozen; keep them all.
      archive.leaves.set(at, leaf);
    }
    entries = leaf;
  }
  return null;
}

/** The tile's bytes as stored, or null if there is no such tile. */
export async function readTile(
  bucket: Bucket,
  z: number,
  x: number,
  y: number,
): Promise<{ bytes: Uint8Array; compression: number } | null> {
  try {
    return await findTile(bucket, z, x, y);
  } catch (error) {
    if (!(error instanceof Changed)) throw error;
    // A new file was uploaded: read its directory, then try once more.
    archives.delete(bucket);
    return findTile(bucket, z, x, y);
  }
}

const empty = () =>
  new Response(null, {
    status: 204,
    headers: { "Cache-Control": `public, max-age=${DAY}` },
  });

export const tiles = new Hono<AppEnv>().get("/trees/:z/:x/:y", async (c) => {
  const [z, x, y] = ["z", "x", "y"].map((key) =>
    Number((c.req.param(key) ?? "").replace(/\.(mvt|pbf)$/, "")),
  );
  if (
    ![z, x, y].every(Number.isInteger) ||
    x < 0 ||
    y < 0 ||
    x >= 2 ** z ||
    y >= 2 ** z
  ) {
    return fail(c, 400, "bad_tile", "There is no such tile.");
  }
  const bucket = c.env.TREE_TILES;
  if (!bucket) return empty();

  const tile = await readTile(bucket, z, x, y);
  if (!tile) return empty();
  // Stored gzipped; unzipped here and gzipped again by the runtime on the
  // way out (Content-Encoding), which works the same in local development.
  // Passing the stored bytes through as they are does not: Miniflare then
  // cuts the unzipped tile at the zipped length.
  const body =
    tile.compression === Compression.gzip
      ? await gunzip(tile.bytes)
      : tile.bytes;
  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.mapbox-vector-tile",
      "Content-Encoding": "gzip",
      "Cache-Control": `public, max-age=${DAY}`,
    },
  });
});
