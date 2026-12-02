/*
 * RGBA pixels to a paletted PNG (one byte per pixel, at most 256 colours).
 * A map has few colours, but resvg writes full RGBA, three times larger:
 * too large for WhatsApp, which skips preview images over about 300 KB.
 *
 * Colours are rounded to 32 levels a channel, the 256 most common kept, and
 * every pixel given the nearest of them. The image is opaque (the map has a
 * background), so alpha is dropped.
 */

const LEVEL = 8;

/** The nearest palette entry, by squared distance. */
function nearest(palette: number[][], r: number, g: number, b: number) {
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const [pr, pg, pb] = palette[i];
    const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2;
    if (d < bestDistance) [best, bestDistance] = [i, d];
  }
  return best;
}

export async function palettePng(
  rgba: Uint8Array,
  width: number,
  height: number,
): Promise<Uint8Array> {
  const key = (i: number) => {
    const q = (v: number) => Math.min(255, Math.round(v / LEVEL) * LEVEL);
    return (q(rgba[i]) << 16) | (q(rgba[i + 1]) << 8) | q(rgba[i + 2]);
  };
  const counts = new Map<number, number>();
  for (let i = 0; i < rgba.length; i += 4) {
    const k = key(i);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const kept = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 256)
    .map(([k]) => k);
  const palette = kept.map((k) => [(k >> 16) & 255, (k >> 8) & 255, k & 255]);
  const index = new Map<number, number>(kept.map((k, i) => [k, i]));

  // Scanlines, each led by filter type 0 (none).
  const raw = new Uint8Array(height * (width + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const k = key(i);
      let entry = index.get(k);
      if (entry === undefined) {
        entry = nearest(palette, rgba[i], rgba[i + 1], rgba[i + 2]);
        index.set(k, entry);
      }
      raw[y * (width + 1) + 1 + x] = entry;
    }
  }

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 3, 0, 0, 0], 8); // 8 bits, palette, deflate, no filter, no interlace

  return concat([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("PLTE", new Uint8Array(palette.flat())),
    chunk("IDAT", await zlib(raw)),
    chunk("IEND", new Uint8Array()),
  ]);
}

async function zlib(data: Uint8Array) {
  const stream = new Blob([data])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

let table: Uint32Array | null = null;
function crc32(bytes: Uint8Array) {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
