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
 *   8 .. 8+h    header, JSON: { area, bbox, origin, nodes, edges, elevation,
 *               sun? } (counts of nodes and edges, whether heights follow,
 *               and the day and hours of the building shadows, if any),
 *               then zero bytes to a multiple of 4
 *   then        int32 × 2·nodes   positions
 *               int32 × 4·edges   edge quads
 *               int32 × nodes     height changes, if `elevation`
 *               uint8 × hours·edges   shade per hour in percent, hour by
 *                                     hour, if `sun` (see graph.ts)
 *               uint8 × edges     stairs and benches, if `access`
 *                                 (RawGraph.access)
 */

const MAGIC = "GPG1";

type Header = {
  area: string;
  bbox: number[];
  origin: number[];
  nodes: number;
  edges: number;
  elevation: boolean;
  sun?: { day: string; hours: number[] };
  /** Missing in files packed before it: no access bytes. */
  access?: boolean;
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
  const sunBytes = raw.sun ? raw.sun.hours.length * edges : 0;
  if (raw.sun && raw.sun.shade.length !== sunBytes)
    throw new Error("One shade per edge and hour");
  if (raw.access && raw.access.length !== edges)
    throw new Error("One access byte per edge");
  const accessBytes = raw.access ? edges : 0;
  const header: Header = {
    area: raw.area,
    bbox: raw.bbox,
    origin: raw.origin,
    nodes,
    edges,
    elevation: !!raw.elevation,
    ...(raw.sun ? { sun: { day: raw.sun.day, hours: raw.sun.hours } } : {}),
    ...(raw.access ? { access: true } : {}),
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const start = align4(8 + headerBytes.length);
  const ints = 2 * nodes + 4 * edges + (raw.elevation ? nodes : 0);
  const bytes = new Uint8Array(start + 4 * ints + sunBytes + accessBytes);

  bytes.set(new TextEncoder().encode(MAGIC), 0);
  new DataView(bytes.buffer).setUint32(4, headerBytes.length, true);
  bytes.set(headerBytes, 8);
  const body = new Int32Array(bytes.buffer, start, ints);
  body.set(raw.nodes, 0);
  body.set(raw.edges, 2 * nodes);
  if (raw.elevation) body.set(raw.elevation, 2 * nodes + 4 * edges);
  if (raw.sun) bytes.set(raw.sun.shade, start + 4 * ints);
  if (raw.access) bytes.set(raw.access, start + 4 * ints + sunBytes);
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
  const sunBytes = header.sun ? header.sun.hours.length * header.edges : 0;
  const accessBytes = header.access ? header.edges : 0;
  if (bytes.byteLength < start + 4 * total + sunBytes + accessBytes)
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
    sun: header.sun
      ? {
          ...header.sun,
          shade: bytes.subarray(
            start + 4 * total,
            start + 4 * total + sunBytes,
          ),
        }
      : undefined,
    access: header.access
      ? bytes.subarray(
          start + 4 * total + sunBytes,
          start + 4 * total + sunBytes + accessBytes,
        )
      : undefined,
  };
}

function align4(n: number) {
  return (n + 3) & ~3;
}
