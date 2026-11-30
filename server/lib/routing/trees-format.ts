/*
 * The layout of the country's packed tree file (see packed-trees.ts), and
 * the encoder the build uses (scripts/country/trees.ts). No imports, so
 * Node can run it straight from the build script.
 */

export const MAGIC = "GPT1";
/** Grid cells of about 100 m, as in trees.ts. */
export const CELL_DEG = 0.001;
export const SURVEY_BIT = 0x80000000;

/** One tree to pack. */
export type TreeRecord = {
  id: string;
  lng: number;
  lat: number;
  speciesHe: string | null;
  speciesEn: string | null;
  genus: string | null;
  heightM: number | null;
  canopyM2: number | null;
  source: "survey" | "canopy";
};

export type Header = { count: number; built: string; species: string[][] };

export const cellOf = (lng: number, lat: number) =>
  Math.floor(lng / CELL_DEG) * 1_000_000 + Math.floor(lat / CELL_DEG);

/** Packs trees, sorted by cell, into the binary form. */
export function encodeTrees(records: TreeRecord[], built: string): Uint8Array {
  const trees = [...records].sort(
    (a, b) => cellOf(a.lng, a.lat) - cellOf(b.lng, b.lat),
  );
  const speciesKey = new Map<string, number>();
  const species: string[][] = [];
  const speciesOf = (t: TreeRecord) => {
    if (!t.speciesHe && !t.speciesEn && !t.genus) return 0;
    const value = [t.speciesHe ?? "", t.speciesEn ?? "", t.genus ?? ""];
    const key = value.join("|");
    if (!speciesKey.has(key)) speciesKey.set(key, species.push(value));
    return speciesKey.get(key)!;
  };
  const n = trees.length;
  const lng = new Int32Array(n);
  const lat = new Int32Array(n);
  const height = new Float32Array(n);
  const canopy = new Float32Array(n);
  const kind = new Uint32Array(n);
  const ids = trees.map((t) => new TextEncoder().encode(t.id));
  const idStart = new Uint32Array(n + 1);
  trees.forEach((t, i) => {
    lng[i] = Math.round(t.lng * 1e6);
    lat[i] = Math.round(t.lat * 1e6);
    height[i] = t.heightM ?? NaN;
    canopy[i] = t.canopyM2 ?? NaN;
    kind[i] = speciesOf(t) | (t.source === "survey" ? SURVEY_BIT : 0);
    idStart[i + 1] = idStart[i] + ids[i].length;
  });

  const header = new TextEncoder().encode(
    JSON.stringify({ count: n, built, species } satisfies Header),
  );
  const start = align4(8 + header.length);
  const columns = [lng, lat, height, canopy, kind, idStart];
  const columnBytes = columns.reduce((sum, c) => sum + c.byteLength, 0);
  const bytes = new Uint8Array(start + columnBytes + idStart[n]);
  bytes.set(new TextEncoder().encode(MAGIC), 0);
  new DataView(bytes.buffer).setUint32(4, header.length, true);
  bytes.set(header, 8);
  let at = start;
  for (const column of columns) {
    bytes.set(new Uint8Array(column.buffer), at);
    at += column.byteLength;
  }
  for (const id of ids) {
    bytes.set(id, at);
    at += id.length;
  }
  return bytes;
}

export function align4(n: number) {
  return (n + 3) & ~3;
}
