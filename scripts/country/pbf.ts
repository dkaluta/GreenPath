/*
 * A small reader for OpenStreetMap's PBF format, enough for the country build.
 *
 * A .osm.pbf file is a sequence of blocks, each a length, a BlobHeader and a
 * zlib-compressed Blob (https://wiki.openstreetmap.org/wiki/PBF_Format).
 * Data blocks hold a string table and groups of nodes (usually "dense"),
 * ways and relations, all as protobuf messages. This decodes them with a
 * hand-written protobuf reader and Node's zlib, so the build needs no
 * dependency. It reads one block at a time, so memory stays small whatever
 * the size of the file.
 *
 * Only what the build uses is decoded: node ids and positions (and their
 * tags when asked), ways with their tags and node ids, and relations with
 * their tags and members. Metadata (versions, users, timestamps) is skipped.
 */

import { open } from "node:fs/promises";
import { inflateSync } from "node:zlib";

export type Tags = Record<string, string>;

export type OsmMember = {
  type: "node" | "way" | "relation";
  id: number;
  role: string;
};

export type PbfHandlers = {
  /**
   * A batch of nodes: ids and positions in degrees, `count` long (the arrays
   * may be longer; they are reused between calls, so copy what you keep).
   * `tags[i]` is node i's tags, only when `nodeTags` is set and it has any.
   */
  nodes?: (batch: NodeBatch) => void;
  /** Decode node tags too (slower; only for passes that need them). */
  nodeTags?: boolean;
  way?: (id: number, refs: number[], tags: Tags) => void;
  relation?: (id: number, members: OsmMember[], tags: Tags) => void;
};

export type NodeBatch = {
  count: number;
  ids: Float64Array;
  lat: Float64Array;
  lng: Float64Array;
  tags: (Tags | undefined)[];
};

/** Reads every block of the file, calling the handlers in file order. */
export async function readPbf(path: string, handlers: PbfHandlers) {
  const file = await open(path, "r");
  try {
    const size = (await file.stat()).size;
    let position = 0;
    const lengthBytes = Buffer.alloc(4);
    while (position < size) {
      await file.read(lengthBytes, 0, 4, position);
      const headerLength = lengthBytes.readUInt32BE(0);
      const header = Buffer.alloc(headerLength);
      await file.read(header, 0, headerLength, position + 4);
      const { type, dataSize } = blobHeader(header);
      const blob = Buffer.alloc(dataSize);
      await file.read(blob, 0, dataSize, position + 4 + headerLength);
      position += 4 + headerLength + dataSize;
      if (type === "OSMData") decodeBlock(blobData(blob), handlers);
      else if (type === "OSMHeader") checkHeader(blobData(blob));
    }
  } finally {
    await file.close();
  }
}

// --- Protobuf --------------------------------------------------------------------

/** Reads protobuf fields from bytes. 64-bit values come back as numbers. */
export class ProtoReader {
  bytes: Uint8Array;
  pos: number;
  end: number;

  constructor(bytes: Uint8Array, start = 0, end = bytes.length) {
    this.bytes = bytes;
    this.pos = start;
    this.end = end;
  }

  get done() {
    return this.pos >= this.end;
  }

  /** The next field's number and wire type. */
  tag(): [number, number] {
    const key = this.varint();
    return [Math.floor(key / 8), key % 8];
  }

  /** An unsigned varint, exact up to 2^53. */
  varint() {
    let result = 0;
    let scale = 1;
    for (;;) {
      const byte = this.bytes[this.pos++];
      result += (byte & 0x7f) * scale;
      if (byte < 0x80) return result;
      scale *= 128;
    }
  }

  /** A zigzag-encoded signed varint (sint32, sint64). */
  svarint() {
    const n = this.varint();
    return n % 2 === 1 ? -(n + 1) / 2 : n / 2;
  }

  /** A length-delimited field, as a reader over its bytes. */
  sub() {
    const length = this.varint();
    const reader = new ProtoReader(this.bytes, this.pos, this.pos + length);
    this.pos += length;
    return reader;
  }

  bytesField() {
    const length = this.varint();
    const out = this.bytes.subarray(this.pos, this.pos + length);
    this.pos += length;
    return out;
  }

  skip(wireType: number) {
    if (wireType === 0) this.varint();
    else if (wireType === 1) this.pos += 8;
    else if (wireType === 2) {
      // Read the length first: `this.pos += this.varint()` would add it to
      // the position from before the length's own bytes.
      const length = this.varint();
      this.pos += length;
    } else if (wireType === 5) this.pos += 4;
    else throw new Error(`Unsupported protobuf wire type ${wireType}`);
  }

  /** A packed repeated varint field. */
  packed(signed = false) {
    const sub = this.sub();
    const out: number[] = [];
    while (!sub.done) out.push(signed ? sub.svarint() : sub.varint());
    return out;
  }
}

// --- Blocks ------------------------------------------------------------------------

function blobHeader(bytes: Uint8Array) {
  const r = new ProtoReader(bytes);
  let type = "";
  let dataSize = 0;
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) type = new TextDecoder().decode(r.bytesField());
    else if (field === 3) dataSize = r.varint();
    else r.skip(wire);
  }
  return { type, dataSize };
}

function blobData(bytes: Uint8Array): Uint8Array {
  const r = new ProtoReader(bytes);
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) return r.bytesField();
    if (field === 3) return inflateSync(r.bytesField());
    if (field === 4 || field === 6 || field === 7)
      throw new Error("Only raw and zlib PBF blobs are supported");
    r.skip(wire);
  }
  throw new Error("A PBF blob has no data");
}

const SUPPORTED_FEATURES = new Set([
  "OsmSchema-V0.6",
  "DenseNodes",
  "HistoricalInformation",
]);

function checkHeader(bytes: Uint8Array) {
  const r = new ProtoReader(bytes);
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 4) {
      const feature = new TextDecoder().decode(r.bytesField());
      if (!SUPPORTED_FEATURES.has(feature))
        throw new Error(`The PBF needs an unsupported feature: ${feature}`);
    } else r.skip(wire);
  }
}

type Block = {
  strings: string[];
  granularity: number;
  latOffset: number;
  lonOffset: number;
};

function decodeBlock(bytes: Uint8Array, handlers: PbfHandlers) {
  const block: Block = {
    strings: [],
    granularity: 100,
    latOffset: 0,
    lonOffset: 0,
  };
  const groups: ProtoReader[] = [];
  const r = new ProtoReader(bytes);
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) block.strings = stringTable(r.sub());
    else if (field === 2) groups.push(r.sub());
    else if (field === 17) block.granularity = r.varint();
    else if (field === 19) block.latOffset = r.varint();
    else if (field === 20) block.lonOffset = r.varint();
    else r.skip(wire);
  }
  for (const group of groups) decodeGroup(group, block, handlers);
}

function stringTable(r: ProtoReader) {
  const decoder = new TextDecoder();
  const strings: string[] = [];
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) strings.push(decoder.decode(r.bytesField()));
    else r.skip(wire);
  }
  return strings;
}

function decodeGroup(r: ProtoReader, block: Block, handlers: PbfHandlers) {
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1 && handlers.nodes) plainNode(r.sub(), block, handlers);
    else if (field === 2 && handlers.nodes)
      denseNodes(r.sub(), block, handlers);
    else if (field === 3 && handlers.way) way(r.sub(), block, handlers);
    else if (field === 4 && handlers.relation)
      relation(r.sub(), block, handlers);
    else r.skip(wire);
  }
}

function degrees(value: number, offset: number, block: Block) {
  return 1e-9 * (offset + block.granularity * value);
}

function tagsOf(keys: number[], values: number[], strings: string[]): Tags {
  const tags: Tags = {};
  for (let i = 0; i < keys.length; i++)
    tags[strings[keys[i]]] = strings[values[i]];
  return tags;
}

let batch: NodeBatch = {
  count: 0,
  ids: new Float64Array(8000),
  lat: new Float64Array(8000),
  lng: new Float64Array(8000),
  tags: [],
};

function batchOf(count: number) {
  if (batch.ids.length < count) {
    batch = {
      count,
      ids: new Float64Array(count),
      lat: new Float64Array(count),
      lng: new Float64Array(count),
      tags: [],
    };
  }
  batch.count = count;
  batch.tags.length = 0;
  return batch;
}

function plainNode(r: ProtoReader, block: Block, handlers: PbfHandlers) {
  let id = 0;
  let lat = 0;
  let lon = 0;
  let keys: number[] = [];
  let values: number[] = [];
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) id = r.svarint();
    else if (field === 2) keys = r.packed();
    else if (field === 3) values = r.packed();
    else if (field === 8) lat = r.svarint();
    else if (field === 9) lon = r.svarint();
    else r.skip(wire);
  }
  const out = batchOf(1);
  out.ids[0] = id;
  out.lat[0] = degrees(lat, block.latOffset, block);
  out.lng[0] = degrees(lon, block.lonOffset, block);
  if (handlers.nodeTags && keys.length > 0)
    out.tags[0] = tagsOf(keys, values, block.strings);
  handlers.nodes!(out);
}

function denseNodes(r: ProtoReader, block: Block, handlers: PbfHandlers) {
  let ids: number[] = [];
  let lats: number[] = [];
  let lons: number[] = [];
  let keysValues: number[] = [];
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) ids = r.packed(true);
    else if (field === 8) lats = r.packed(true);
    else if (field === 9) lons = r.packed(true);
    else if (field === 10 && handlers.nodeTags) keysValues = r.packed();
    else r.skip(wire);
  }
  const out = batchOf(ids.length);
  let id = 0;
  let lat = 0;
  let lon = 0;
  let kv = 0;
  for (let i = 0; i < ids.length; i++) {
    id += ids[i];
    lat += lats[i];
    lon += lons[i];
    out.ids[i] = id;
    out.lat[i] = degrees(lat, block.latOffset, block);
    out.lng[i] = degrees(lon, block.lonOffset, block);
    if (keysValues.length > 0) {
      let tags: Tags | undefined;
      while (kv < keysValues.length && keysValues[kv] !== 0) {
        tags ??= {};
        tags[block.strings[keysValues[kv]]] = block.strings[keysValues[kv + 1]];
        kv += 2;
      }
      kv++; // the 0 that ends this node's tags
      if (tags) out.tags[i] = tags;
    }
  }
  handlers.nodes!(out);
}

function way(r: ProtoReader, block: Block, handlers: PbfHandlers) {
  let id = 0;
  let keys: number[] = [];
  let values: number[] = [];
  let deltas: number[] = [];
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) id = r.varint();
    else if (field === 2) keys = r.packed();
    else if (field === 3) values = r.packed();
    else if (field === 8) deltas = r.packed(true);
    else r.skip(wire);
  }
  const refs = new Array<number>(deltas.length);
  for (let i = 0, ref = 0; i < deltas.length; i++) refs[i] = ref += deltas[i];
  handlers.way!(id, refs, tagsOf(keys, values, block.strings));
}

const MEMBER_TYPES = ["node", "way", "relation"] as const;

function relation(r: ProtoReader, block: Block, handlers: PbfHandlers) {
  let id = 0;
  let keys: number[] = [];
  let values: number[] = [];
  let roles: number[] = [];
  let memberDeltas: number[] = [];
  let types: number[] = [];
  while (!r.done) {
    const [field, wire] = r.tag();
    if (field === 1) id = r.varint();
    else if (field === 2) keys = r.packed();
    else if (field === 3) values = r.packed();
    else if (field === 8) roles = r.packed();
    else if (field === 9) memberDeltas = r.packed(true);
    else if (field === 10) types = r.packed();
    else r.skip(wire);
  }
  const members: OsmMember[] = [];
  for (let i = 0, ref = 0; i < memberDeltas.length; i++) {
    ref += memberDeltas[i];
    members.push({
      type: MEMBER_TYPES[types[i]],
      id: ref,
      role: block.strings[roles[i]],
    });
  }
  handlers.relation!(id, members, tagsOf(keys, values, block.strings));
}
