import { describe, expect, it } from "vitest";
import { palettePng } from "./palettePng";

describe("palettePng", () => {
  it("writes a valid paletted PNG", async () => {
    const width = 3;
    const height = 2;
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++)
      rgba.set(i % 2 ? [128, 175, 128, 255] : [243, 240, 232, 255], i * 4);
    const png = await palettePng(rgba, width, height);
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const text = new TextDecoder("latin1").decode(png);
    expect(text).toContain("IHDR");
    expect(text).toContain("PLTE");
    expect(text).toContain("IEND");
    // Colour type 3: a palette.
    expect(png[25]).toBe(3);
    // Two colours, three bytes each.
    expect(new DataView(png.buffer).getUint32(33)).toBe(6);
  });
});
