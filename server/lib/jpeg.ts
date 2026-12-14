/*
 * Takes the metadata out of a JPEG without decoding it: EXIF (with the
 * phone app's GPS geotag and the time the photo was taken), XMP, IPTC and
 * comments. Only the segments that draw the picture stay, so nothing about
 * where or when it was taken goes out with a shared photo.
 *
 * The phone app writes its photos upright (mobile/src/contribute/
 * treePhoto.ts), so dropping EXIF's orientation turns nothing sideways.
 */

const SOI = 0xd8;
const SOS = 0xda;
const EOI = 0xd9;
const APP0 = 0xe0;
const APP15 = 0xef;
const COM = 0xfe;

/** Segments that are only metadata: APP1 to APP15, and comments. */
const isMetadata = (marker: number) =>
  (marker > APP0 && marker <= APP15) || marker === COM;

/**
 * The same JPEG with its metadata segments left out, or null when the bytes
 * are not a JPEG this can read.
 */
export function stripJpegMetadata(
  bytes: Uint8Array,
): Uint8Array<ArrayBuffer> | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return null;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let at = 2;
  while (at < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    // Any number of 0xFF fill bytes may come before a marker.
    let markerAt = at + 1;
    while (bytes[markerAt] === 0xff) markerAt++;
    const marker = bytes[markerAt];
    if (marker === undefined) return null;
    if (marker === EOI) {
      parts.push(bytes.subarray(at, markerAt + 1));
      break;
    }
    // Markers with no length: TEM and the restart markers.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(at, markerAt + 1));
      at = markerAt + 1;
      continue;
    }
    if (markerAt + 2 >= bytes.length) return null;
    const length = (bytes[markerAt + 1] << 8) | bytes[markerAt + 2];
    const end = markerAt + 1 + length;
    if (length < 2 || end > bytes.length) return null;
    if (marker === SOS) {
      // The picture itself, to the end of the file.
      parts.push(bytes.subarray(at));
      break;
    }
    if (!isMetadata(marker)) parts.push(bytes.subarray(at, end));
    at = end;
  }
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
