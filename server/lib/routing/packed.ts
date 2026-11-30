import type { GraphSource } from "./graph";

/*
 * The street graph as one binary file instead of JSON.
 *
 * The arrays are the same as in the JSON (RawGraph): node positions in
 * millionths of a degree from `origin`, edge quads (a, b, length in
 * decimetres, shade in percent) and height changes in decimetres. They are
 * stored as little-endian 32-bit integers, so reading a file is a few
 * typed-array views over its bytes: no parsing, and no copy of the data. That
 * is what lets the whole country's graph load in a fraction of a second (see
 * docs/07-country-routing.markdown).
 *
 *   bytes 0-3   "GPG1"
 *   bytes 4-7   header length h (uint32)
 *   8 .. 8+h    header, JSON: { area, bbox, origin, nodes, edges, elevation }
 *               (counts of nodes and edges, and whether heights follow),
 *               then zero bytes to a multiple of 4
 *   then        int32 × 2·nodes   positions
 *               int32 × 4·edges   edge quads
 *               int32 × nodes     height changes, if `elevation`
 */

const MAGIC = "GPG1";

type Header = {
  area: string;
  bbox: number[];
  origin: number[];
  nodes: number;
  edges: number;
  elevation: boolean;
};

const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/** Packs a graph into the binary form. */
export function encodeGraph(raw: GraphSource): Uint8Array {
  if (!littleEndian) throw new Error("Packing needs a little-endian machine");
  const nodes = raw.nodes.length / 2;
  const edges = raw.edges.length / 4;
  if (!Number.isInteger(nodes) || !Number.isInteger(edges))
    throw new Error("Nodes come in pairs and edges in quads");
  if (raw.elevation && raw.elevation.length !== nodes)
    throw new Error("One height per node");
  const header: Header = {
    area: raw.area,
    bbox: raw.bbox,
    origin: raw.origin,
    nodes,
    edges,
    elevation: !!raw.elevation,
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const start = align4(8 + headerBytes.length);
  const ints = 2 * nodes + 4 * edges + (raw.elevation ? nodes : 0);
  const bytes = new Uint8Array(start + 4 * ints);

  bytes.set(new TextEncoder().encode(MAGIC), 0);
  new DataView(bytes.buffer).setUint32(4, headerBytes.length, true);
  bytes.set(headerBytes, 8);
  const body = new Int32Array(bytes.buffer, start, ints);
  body.set(raw.nodes, 0);
  body.set(raw.edges, 2 * nodes);
  if (raw.elevation) body.set(raw.elevation, 2 * nodes + 4 * edges);
  return bytes;
}

/**
 * Reads the binary form. The arrays returned are views over `bytes`, which
 * must not change while they are in use.
 */
export function decodeGraph(bytes: Uint8Array): GraphSource {
  if (!littleEndian) throw new Error("Reading needs a little-endian machine");
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== MAGIC)
    throw new Error("Not a packed GreenPath graph");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLength = view.getUint32(4, true);
  const header = JSON.parse(
    new TextDecoder().decode(bytes.subarray(8, 8 + headerLength)),
  ) as Header;
  const ints = 2 * header.nodes + 4 * header.edges;
  const total = ints + (header.elevation ? header.nodes : 0);
  const start = align4(8 + headerLength);
  if (bytes.byteLength < start + 4 * total)
    throw new Error("The packed graph is cut short");

  // An Int32Array view needs a 4-byte-aligned offset in its buffer.
  const aligned =
    (bytes.byteOffset + start) % 4 === 0
      ? bytes
      : bytes.slice(start, start + 4 * total);
  const offset = aligned === bytes ? bytes.byteOffset + start : 0;
  const body = new Int32Array(aligned.buffer, offset, total);
  return {
    area: header.area,
    bbox: header.bbox,
    origin: header.origin,
    nodes: body.subarray(0, 2 * header.nodes),
    edges: body.subarray(2 * header.nodes, ints),
    elevation: header.elevation ? body.subarray(ints, total) : undefined,
  };
}

function align4(n: number) {
  return (n + 3) & ~3;
}
