/*
 * PMTiles version 3: one file holding a whole tile pyramid, read with HTTP
 * range requests (https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md).
 *
 * The tree tiles are written by scripts/country/tree-tiles.ts and read by
 * the Worker (server/routes/tiles.ts) straight out of R2. This file has the
 * parts both need: tile ids, the header and the directories. Compression is
 * left to the caller, since Node and Workers do it differently. It imports
 * nothing, so the script and the Worker can both use it.
 */

export const HEADER_BYTES = 127;
/** The header and the root directory always fit in the first 16 KiB. */
export const ROOT_BYTES = 16384;

export const Compression = { none: 1, gzip: 2 } as const;
export const TileType = { mvt: 1 } as const;

export type Header = {
  rootDirectoryOffset: number;
  rootDirectoryLength: number;
  metadataOffset: number;
  metadataLength: number;
  leafDirectoryOffset: number;
  leafDirectoryLength: number;
  tileDataOffset: number;
  tileDataLength: number;
  addressedTiles: number;
  tileEntries: number;
  tileContents: number;
  clustered: boolean;
  internalCompression: number;
  tileCompression: number;
  tileType: number;
  minZoom: number;
  maxZoom: number;
  /** [west, south, east, north] in degrees. */
  bounds: [number, number, number, number];
  centerZoom: number;
  center: [number, number];
};

/**
 * One directory entry. `runLength` 0 points at a leaf directory instead of
 * a tile; more than 1 means the next ids hold the same bytes.
 */
export type Entry = {
  tileId: number;
  offset: number;
  length: number;
  runLength: number;
};

/** The tile's place on the Hilbert curve that orders a PMTiles file. */
export function tileId(z: number, x: number, y: number): number {
  // Tiles of all the zooms above this one come first: (4^z - 1) / 3.
  let id = (4 ** z - 1) / 3;
  const n = 2 ** z;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = (x & s) > 0 ? 1 : 0;
    const ry = (y & s) > 0 ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    // Rotate the quadrant so the curve stays continuous.
    if (ry === 0) {
      if (rx === 1) {
        x = n - 1 - x;
        y = n - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return id;
}

export function encodeHeader(header: Header): Uint8Array {
  const bytes = new Uint8Array(HEADER_BYTES);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("PMTiles"), 0);
  bytes[7] = 3;
  const u64 = (at: number, value: number) =>
    view.setBigUint64(at, BigInt(value), true);
  u64(8, header.rootDirectoryOffset);
  u64(16, header.rootDirectoryLength);
  u64(24, header.metadataOffset);
  u64(32, header.metadataLength);
  u64(40, header.leafDirectoryOffset);
  u64(48, header.leafDirectoryLength);
  u64(56, header.tileDataOffset);
  u64(64, header.tileDataLength);
  u64(72, header.addressedTiles);
  u64(80, header.tileEntries);
  u64(88, header.tileContents);
  bytes[96] = header.clustered ? 1 : 0;
  bytes[97] = header.internalCompression;
  bytes[98] = header.tileCompression;
  bytes[99] = header.tileType;
  bytes[100] = header.minZoom;
  bytes[101] = header.maxZoom;
  const e7 = (at: number, degrees: number) =>
    view.setInt32(at, Math.round(degrees * 1e7), true);
  e7(102, header.bounds[0]);
  e7(106, header.bounds[1]);
  e7(110, header.bounds[2]);
  e7(114, header.bounds[3]);
  bytes[118] = header.centerZoom;
  e7(119, header.center[0]);
  e7(123, header.center[1]);
  return bytes;
}

export function decodeHeader(bytes: Uint8Array): Header {
  const magic = new TextDecoder().decode(bytes.subarray(0, 7));
  if (magic !== "PMTiles" || bytes[7] !== 3) {
    throw new Error("Not a PMTiles version 3 file.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u64 = (at: number) => Number(view.getBigUint64(at, true));
  const e7 = (at: number) => view.getInt32(at, true) / 1e7;
  return {
    rootDirectoryOffset: u64(8),
    rootDirectoryLength: u64(16),
    metadataOffset: u64(24),
    metadataLength: u64(32),
    leafDirectoryOffset: u64(40),
    leafDirectoryLength: u64(48),
    tileDataOffset: u64(56),
    tileDataLength: u64(64),
    addressedTiles: u64(72),
    tileEntries: u64(80),
    tileContents: u64(88),
    clustered: bytes[96] === 1,
    internalCompression: bytes[97],
    tileCompression: bytes[98],
    tileType: bytes[99],
    minZoom: bytes[100],
    maxZoom: bytes[101],
    bounds: [e7(102), e7(106), e7(110), e7(114)],
    centerZoom: bytes[118],
    center: [e7(119), e7(123)],
  };
}

/** A directory's bytes, before compression. Entries must be sorted by id. */
export function encodeDirectory(entries: readonly Entry[]): Uint8Array {
  const out: number[] = [];
  const varint = (value: number) => {
    while (value >= 0x80) {
      out.push((value % 0x80) | 0x80);
      value = Math.floor(value / 0x80);
    }
    out.push(value);
  };
  varint(entries.length);
  let last = 0;
  for (const entry of entries) {
    varint(entry.tileId - last);
    last = entry.tileId;
  }
  for (const entry of entries) varint(entry.runLength);
  for (const entry of entries) varint(entry.length);
  entries.forEach((entry, i) => {
    const previous = entries[i - 1];
    // 0 means "right after the previous entry", which is most of them.
    if (previous && entry.offset === previous.offset + previous.length) {
      varint(0);
    } else {
      varint(entry.offset + 1);
    }
  });
  return Uint8Array.from(out);
}

export function decodeDirectory(bytes: Uint8Array): Entry[] {
  let at = 0;
  const varint = () => {
    let value = 0;
    let scale = 1;
    for (;;) {
      const byte = bytes[at++];
      if (byte === undefined) throw new Error("Directory ends too early.");
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) return value;
      scale *= 0x80;
    }
  };
  const count = varint();
  const entries: Entry[] = [];
  let id = 0;
  for (let i = 0; i < count; i++) {
    id += varint();
    entries.push({ tileId: id, offset: 0, length: 0, runLength: 1 });
  }
  for (const entry of entries) entry.runLength = varint();
  for (const entry of entries) entry.length = varint();
  entries.forEach((entry, i) => {
    const value = varint();
    const previous = entries[i - 1];
    entry.offset =
      value === 0 && previous ? previous.offset + previous.length : value - 1;
  });
  return entries;
}

/**
 * The entry that holds `id` in a directory: the tile itself, a run that
 * covers it, or the leaf directory to look in next. Null if it is not there.
 */
export function findEntry(entries: readonly Entry[], id: number): Entry | null {
  let low = 0;
  let high = entries.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const entry = entries[mid];
    if (entry.tileId === id) return entry;
    if (entry.tileId < id) low = mid + 1;
    else high = mid - 1;
  }
  // `high` is now the last entry before `id`.
  const before = entries[high];
  if (!before) return null;
  if (before.runLength === 0) return before;
  if (id - before.tileId < before.runLength) return before;
  return null;
}
