import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ProtoReader, readPbf, type OsmMember, type Tags } from "./pbf.ts";

/*
 * A tiny protobuf and PBF writer, enough to make a test file with the same
 * structure as a real extract: a header block, then a data block with a
 * string table, dense nodes, a way and a relation.
 */

function varint(n: number): number[] {
  const out: number[] = [];
  while (n >= 128) {
    out.push((n % 128) | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return out;
}
const zigzag = (n: number) => (n < 0 ? -2 * n - 1 : 2 * n);
const key = (field: number, wire: number) => varint(field * 8 + wire);
const vField = (field: number, n: number) => [...key(field, 0), ...varint(n)];
const bField = (field: number, bytes: number[] | Uint8Array) => [
  ...key(field, 2),
  ...varint(bytes.length),
  ...bytes,
];
const sField = (field: number, text: string) =>
  bField(field, [...new TextEncoder().encode(text)]);
const packed = (field: number, values: number[], signed = false) =>
  bField(
    field,
    values.flatMap((v) => varint(signed ? zigzag(v) : v)),
  );
const deltas = (values: number[]) =>
  values.map((v, i) => (i === 0 ? v : v - values[i - 1]));

function block(type: string, data: number[], compress: boolean) {
  const blob = compress
    ? [
        ...vField(2, data.length),
        ...bField(3, deflateSync(Uint8Array.from(data))),
      ]
    : bField(1, data);
  const header = [...sField(1, type), ...vField(3, blob.length)];
  const length = [
    (header.length >>> 24) & 255,
    (header.length >>> 16) & 255,
    (header.length >>> 8) & 255,
    header.length & 255,
  ];
  return [...length, ...header, ...blob];
}

function testFile() {
  const strings = [
    "",
    "highway",
    "footway",
    "name",
    "גינה",
    "type",
    "boundary",
    "outer",
  ];
  const s = (text: string) => strings.indexOf(text);
  const stringTable = strings.flatMap((t) => sField(1, t));

  // Ids above 2^32, positions south and west of 0 to test signs.
  const ids = [5_000_000_001, 5_000_000_002, 5_000_000_010];
  const lat = [320_712_000, 320_655_000, -1_000];
  const lon = [348_105_000, 348_031_000, -2_000];
  const dense = [
    ...packed(1, deltas(ids), true),
    ...packed(8, deltas(lat), true),
    ...packed(9, deltas(lon), true),
    // Node 0 has no tags, node 1 has name=גינה, node 2 none.
    ...packed(10, [0, s("name"), s("גינה"), 0, 0]),
  ];
  const way = [
    ...vField(1, 77),
    ...packed(2, [s("highway")]),
    ...packed(3, [s("footway")]),
    ...packed(8, deltas([ids[0], ids[1], ids[2]]), true),
  ];
  const relation = [
    ...vField(1, 1473946),
    ...packed(2, [s("type")]),
    ...packed(3, [s("boundary")]),
    ...packed(8, [s("outer"), s("")]),
    ...packed(9, deltas([77, ids[2]]), true),
    ...packed(10, [1, 0]),
  ];
  const data = [
    ...bField(1, stringTable),
    ...bField(2, bField(2, dense)),
    ...bField(2, bField(3, way)),
    ...bField(2, bField(4, relation)),
    ...vField(17, 100),
  ];
  const header = [...sField(4, "OsmSchema-V0.6"), ...sField(4, "DenseNodes")];
  const bytes = [
    ...block("OSMHeader", header, false),
    ...block("OSMData", data, true),
  ];
  const path = join(mkdtempSync(join(tmpdir(), "pbf-")), "test.osm.pbf");
  writeFileSync(path, Uint8Array.from(bytes));
  return path;
}

describe("ProtoReader", () => {
  it("reads varints beyond 32 bits and zigzag negatives", () => {
    const bytes = Uint8Array.from([
      ...varint(12_345_678_901),
      ...varint(zigzag(-7)),
      ...varint(zigzag(-9_876_543_210)),
    ]);
    const r = new ProtoReader(bytes);
    expect(r.varint()).toBe(12_345_678_901);
    expect(r.svarint()).toBe(-7);
    expect(r.svarint()).toBe(-9_876_543_210);
    expect(r.done).toBe(true);
  });

  it("skips length-delimited fields whole", () => {
    const bytes = Uint8Array.from([...sField(5, "skip me"), ...vField(6, 42)]);
    const r = new ProtoReader(bytes);
    const [, wire] = r.tag();
    r.skip(wire);
    expect(r.tag()).toEqual([6, 0]);
    expect(r.varint()).toBe(42);
  });
});

describe("readPbf", () => {
  it("reads dense nodes, ways and relations", async () => {
    const nodes: { id: number; lat: number; lng: number; tags?: Tags }[] = [];
    const ways: { id: number; refs: number[]; tags: Tags }[] = [];
    const relations: { id: number; members: OsmMember[]; tags: Tags }[] = [];
    await readPbf(testFile(), {
      nodeTags: true,
      nodes(batch) {
        for (let i = 0; i < batch.count; i++)
          nodes.push({
            id: batch.ids[i],
            lat: batch.lat[i],
            lng: batch.lng[i],
            tags: batch.tags[i],
          });
      },
      way: (id, refs, tags) => ways.push({ id, refs, tags }),
      relation: (id, members, tags) => relations.push({ id, members, tags }),
    });

    expect(nodes.map((n) => n.id)).toEqual([
      5_000_000_001, 5_000_000_002, 5_000_000_010,
    ]);
    expect(nodes[0].lat).toBeCloseTo(32.0712, 9);
    expect(nodes[0].lng).toBeCloseTo(34.8105, 9);
    expect(nodes[2].lat).toBeCloseTo(-0.0001, 9);
    expect(nodes[2].lng).toBeCloseTo(-0.0002, 9);
    expect(nodes[0].tags).toBeUndefined();
    expect(nodes[1].tags).toEqual({ name: "גינה" });

    expect(ways).toEqual([
      {
        id: 77,
        refs: [5_000_000_001, 5_000_000_002, 5_000_000_010],
        tags: { highway: "footway" },
      },
    ]);
    expect(relations).toEqual([
      {
        id: 1473946,
        tags: { type: "boundary" },
        members: [
          { type: "way", id: 77, role: "outer" },
          { type: "node", id: 5_000_000_010, role: "" },
        ],
      },
    ]);
  });

  it("only decodes what has a handler", async () => {
    let ways = 0;
    await readPbf(testFile(), { way: () => ways++ });
    expect(ways).toBe(1);
  });
});
