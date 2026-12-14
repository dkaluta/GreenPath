import { describe, expect, it } from "vitest";
import { stripJpegMetadata } from "./jpeg";

/*
 * The JPEG cleaner: the GPS and time in EXIF never leave, and the picture's
 * own segments stay exactly as they were.
 */

const segment = (marker: number, body: number[]) => {
  const length = body.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...body];
};
const text = (s: string) => [...new TextEncoder().encode(s)];

const SOI = [0xff, 0xd8];
const JFIF = segment(0xe0, text("JFIF\0"));
const EXIF = segment(0xe1, text("Exif\0\0GPS 32.07 34.81 2026:12:14 21:30"));
const XMP = segment(0xe1, text("http://ns.adobe.com/xap/1.0/"));
const COMMENT = segment(0xfe, text("taken on Heshin Street"));
const DQT = segment(0xdb, [0, 1, 2, 3]);
const SOS = [
  ...segment(0xda, [1, 2, 3]),
  0x11,
  0xff,
  0x00,
  0x22,
  0xff,
  0xd0,
  0x33,
];
const EOI = [0xff, 0xd9];

describe("stripJpegMetadata", () => {
  it("drops EXIF, XMP and comments and keeps the picture", () => {
    const input = new Uint8Array([
      ...SOI,
      ...JFIF,
      ...EXIF,
      ...XMP,
      ...COMMENT,
      ...DQT,
      ...SOS,
      ...EOI,
    ]);
    const out = stripJpegMetadata(input);
    expect(out).toEqual(
      new Uint8Array([...SOI, ...JFIF, ...DQT, ...SOS, ...EOI]),
    );
    const decoded = new TextDecoder().decode(out!);
    for (const leak of ["Exif", "GPS", "21:30", "xap", "Heshin"]) {
      expect(decoded).not.toContain(leak);
    }
  });

  it("leaves a clean JPEG as it was", () => {
    const input = new Uint8Array([...SOI, ...JFIF, ...DQT, ...SOS, ...EOI]);
    expect(stripJpegMetadata(input)).toEqual(input);
  });

  it("refuses what is not a JPEG it can read", () => {
    expect(stripJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(
      null,
    );
    // A segment that claims to run past the end of the file.
    expect(
      stripJpegMetadata(new Uint8Array([...SOI, 0xff, 0xe1, 0x40, 0x00, 1])),
    ).toBe(null);
  });
});
