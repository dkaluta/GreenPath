/*
 * Just enough of the Mapbox Vector Tile format (version 2.1) to write point
 * layers: https://github.com/mapbox/vector-tile-spec/tree/master/2.1
 *
 * A tile is a protobuf message of layers; each layer keeps its own table of
 * property keys and values, and each feature refers to them by index, so a
 * species name used by a hundred trees in a tile is stored once.
 */

export const EXTENT = 4096;

export type PointFeature = {
  /** Position inside the tile, 0 to EXTENT. */
  x: number;
  y: number;
  /** Missing (null) properties are left out of the feature. */
  properties: Record<string, string | number | null>;
};

export type PointLayer = { name: string; features: PointFeature[] };

class Writer {
  bytes: number[] = [];
  varint(value: number) {
    while (value >= 0x80) {
      this.bytes.push((value % 0x80) | 0x80);
      value = Math.floor(value / 0x80);
    }
    this.bytes.push(value);
  }
  tag(field: number, wireType: 0 | 1 | 2) {
    this.varint(field * 8 + wireType);
  }
  /** A length-delimited field: a string, packed numbers or a message. */
  bytesField(field: number, bytes: ArrayLike<number>) {
    this.tag(field, 2);
    this.varint(bytes.length);
    for (let i = 0; i < bytes.length; i++) this.bytes.push(bytes[i]);
  }
  double(field: number, value: number) {
    this.tag(field, 1);
    const buffer = new DataView(new ArrayBuffer(8));
    buffer.setFloat64(0, value, true);
    for (let i = 0; i < 8; i++) this.bytes.push(buffer.getUint8(i));
  }
}

const zigzag = (n: number) => (n < 0 ? -n * 2 - 1 : n * 2);
const utf8 = new TextEncoder();

function packed(values: number[]): number[] {
  const writer = new Writer();
  for (const value of values) writer.varint(value);
  return writer.bytes;
}

function encodeValue(value: string | number): number[] {
  const writer = new Writer();
  if (typeof value === "string") {
    writer.bytesField(1, utf8.encode(value));
  } else if (Number.isInteger(value) && value >= 0) {
    writer.tag(5, 0); // uint_value
    writer.varint(value);
  } else if (Number.isInteger(value)) {
    writer.tag(6, 0); // sint_value
    writer.varint(zigzag(value));
  } else {
    writer.double(3, value);
  }
  return writer.bytes;
}

function encodeLayer(layer: PointLayer): number[] {
  const keys: string[] = [];
  const keyIndex = new Map<string, number>();
  const values: (string | number)[] = [];
  const valueIndex = new Map<string, number>();
  const indexOf = <T>(
    list: T[],
    index: Map<string, number>,
    key: string,
    item: T,
  ) => {
    let i = index.get(key);
    if (i === undefined) {
      i = list.length;
      list.push(item);
      index.set(key, i);
    }
    return i;
  };

  const writer = new Writer();
  writer.tag(15, 0); // version
  writer.varint(2);
  writer.bytesField(1, utf8.encode(layer.name));
  for (const feature of layer.features) {
    const tags: number[] = [];
    for (const [key, value] of Object.entries(feature.properties)) {
      if (value === null) continue;
      tags.push(
        indexOf(keys, keyIndex, key, key),
        indexOf(values, valueIndex, `${typeof value}:${value}`, value),
      );
    }
    const f = new Writer();
    f.bytesField(2, packed(tags));
    f.tag(3, 0); // type: point
    f.varint(1);
    // MoveTo, once, then the position as a zigzag delta from (0, 0).
    f.bytesField(
      4,
      packed([9, zigzag(Math.round(feature.x)), zigzag(Math.round(feature.y))]),
    );
    writer.bytesField(2, f.bytes);
  }
  for (const key of keys) writer.bytesField(3, utf8.encode(key));
  for (const value of values) writer.bytesField(4, encodeValue(value));
  writer.tag(5, 0); // extent
  writer.varint(EXTENT);
  return writer.bytes;
}

export function encodeTile(layers: PointLayer[]): Uint8Array {
  const writer = new Writer();
  for (const layer of layers) {
    if (layer.features.length > 0) writer.bytesField(3, encodeLayer(layer));
  }
  return Uint8Array.from(writer.bytes);
}
