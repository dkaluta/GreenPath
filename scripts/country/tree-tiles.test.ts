import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { encodeTile } from "./mvt.ts";
import { writePmtiles, type TileBytes } from "./pmtiles-write.ts";
import {
  decodeDirectory,
  encodeDirectory,
  findEntry,
  tileId,
} from "../../server/lib/tiles/pmtiles.ts";
import { rarityOf, tileAt } from "../../server/lib/tiles/rarity.ts";
import {
  readTile,
  tiles as tilesRoute,
  TREE_TILES_KEY,
} from "../../server/routes/tiles.ts";

/** An R2 bucket holding one file, answering range reads as R2 does. */
function bucketOf(initial: Uint8Array) {
  let file = initial;
  let etag = "v1";
  const bucket = {
    get: async (
      key: string,
      options?: {
        range?: { offset: number; length: number };
        onlyIf?: { etagMatches?: string };
      },
    ) => {
      if (key !== TREE_TILES_KEY) return null;
      const wanted = options?.onlyIf?.etagMatches;
      if (wanted && wanted !== etag) return { etag };
      const { offset = 0, length = file.byteLength } = options?.range ?? {};
      const bytes = new Uint8Array(file.subarray(offset, offset + length));
      return { etag, arrayBuffer: async () => bytes.buffer };
    },
  };
  return Object.assign(bucket as unknown as R2Bucket, {
    replace(next: Uint8Array) {
      file = next;
      etag = `${etag}+`;
    },
  });
}

const tile = (z: number, x: number, y: number): TileBytes => ({
  z,
  x,
  y,
  bytes: encodeTile([
    {
      name: "trees",
      features: [
        { x: 10, y: 20, properties: { id: `${z}/${x}/${y}`, canopy: 12 } },
      ],
    },
  ]),
});

const options = {
  metadata: {},
  bounds: [34, 29, 36, 33] as [number, number, number, number],
  center: [34.8, 32.1] as [number, number],
  centerZoom: 15,
};

describe("PMTiles", () => {
  it("numbers tiles along the Hilbert curve, as the spec's examples", () => {
    expect(tileId(0, 0, 0)).toBe(0);
    expect(tileId(1, 0, 0)).toBe(1);
    expect(tileId(1, 0, 1)).toBe(2);
    expect(tileId(1, 1, 1)).toBe(3);
    expect(tileId(1, 1, 0)).toBe(4);
    expect(tileId(2, 0, 0)).toBe(5);
    expect(tileId(12, 3423, 1763)).toBe(19078479);
  });

  it("round-trips a directory and finds runs and leaves", () => {
    const entries = [
      { tileId: 5, offset: 0, length: 10, runLength: 1 },
      { tileId: 6, offset: 10, length: 4, runLength: 3 },
      { tileId: 20, offset: 100, length: 7, runLength: 0 },
    ];
    const back = decodeDirectory(encodeDirectory(entries));
    expect(back).toEqual(entries);
    expect(findEntry(back, 7)?.tileId).toBe(6);
    expect(findEntry(back, 9)).toBeNull();
    expect(findEntry(back, 4)).toBeNull();
    expect(findEntry(back, 500)?.runLength).toBe(0);
  });

  it("reads back the tiles it wrote, through leaf directories", async () => {
    // Enough tiles that the root directory has to split into leaves.
    const all: TileBytes[] = [];
    for (let x = 0; x < 160; x++) {
      for (let y = 0; y < 160; y++) all.push(tile(15, 19400 + x, 13200 + y));
    }
    const file = writePmtiles(all, options);
    const bucket = bucketOf(file);
    for (const [x, y] of [
      [19400, 13200],
      [19480, 13333],
      [19559, 13359],
    ]) {
      const found = await readTile(bucket, 15, x, y);
      expect(found).not.toBeNull();
      expect(gunzipSync(found!.bytes)).toEqual(
        Buffer.from(tile(15, x, y).bytes),
      );
    }
    expect(await readTile(bucket, 15, 0, 0)).toBeNull();
  });

  it("reads the new directory when the file is uploaded again", async () => {
    const bucket = bucketOf(writePmtiles([tile(15, 10, 10)], options));
    expect(await readTile(bucket, 15, 10, 10)).not.toBeNull();
    // The new file has another tile first, so the old offsets are wrong.
    bucket.replace(writePmtiles([tile(15, 10, 10), tile(15, 3, 3)], options));
    const found = await readTile(bucket, 15, 10, 10);
    expect(gunzipSync(found!.bytes)).toEqual(
      Buffer.from(tile(15, 10, 10).bytes),
    );
    expect(await readTile(bucket, 9, 300, 200)).toBeNull();
  });
});

describe("GET /api/tiles/trees/:z/:x/:y", () => {
  const file = writePmtiles([tile(15, 19570, 13289)], options);
  const env = { TREE_TILES: bucketOf(file) };

  it("serves a tile, unzipped for the runtime to gzip on the way out", async () => {
    const res = await tilesRoute.request("/trees/15/19570/13289", {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Encoding")).toBe("gzip");
    expect(res.headers.get("Content-Type")).toBe(
      "application/vnd.mapbox-vector-tile",
    );
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(
      tile(15, 19570, 13289).bytes,
    );
  });

  it("answers 204 where there are no trees, or no bucket", async () => {
    expect(
      (await tilesRoute.request("/trees/15/19571/13289", {}, env)).status,
    ).toBe(204);
    expect((await tilesRoute.request("/trees/15/1/1", {}, {})).status).toBe(
      204,
    );
  });

  it("refuses tiles that cannot exist", async () => {
    expect((await tilesRoute.request("/trees/2/9/0", {}, env)).status).toBe(
      400,
    );
    expect((await tilesRoute.request("/trees/a/b/c", {}, env)).status).toBe(
      400,
    );
  });
});

describe("a tree's rarity, read from the tiles", () => {
  // Rothschild Boulevard, and the zoom-15 tile it is in.
  const at = { lng: 34.7745, lat: 32.0637 };
  const [x, y] = tileAt(at.lng, at.lat);
  const file = writePmtiles(
    [
      {
        z: 15,
        x,
        y,
        bytes: encodeTile([
          {
            name: "trees",
            features: [
              { x: 1, y: 1, properties: { id: "COMMON", rare: null } },
              { x: 2, y: 2, properties: { id: "OLD", rare: "heritage" } },
              { x: 3, y: 3, properties: { id: "ODD", rare: "shiny" } },
            ],
          },
        ]),
      },
    ],
    options,
  );

  it("finds the tree in its tile and gives its mark", async () => {
    const bucket = bucketOf(file);
    expect(await rarityOf(bucket, "OLD", at)).toBe("heritage");
    expect(await rarityOf(bucket, "COMMON", at)).toBeNull();
    // A mark this build does not know is no mark.
    expect(await rarityOf(bucket, "ODD", at)).toBeNull();
    expect(await rarityOf(bucket, "MISSING", at)).toBeNull();
  });

  it("has no mark without the tiles, rather than failing", async () => {
    expect(await rarityOf(undefined, "OLD", at)).toBeNull();
    const broken = {
      get: async () => {
        throw new Error("R2 is down");
      },
    } as unknown as R2Bucket;
    expect(await rarityOf(broken, "OLD", at)).toBeNull();
  });
});
