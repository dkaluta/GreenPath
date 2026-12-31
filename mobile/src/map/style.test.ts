import { DEMO_TREES } from "@shared/demo";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { markerColors } from "@client/features/map/colors";
import { allIcons } from "@client/features/map/markerIcons";
import { OVERLAY, PARK_MARKER } from "@client/features/map/style";
import { MAP_COLORS, splitStyle } from "./style";

describe("splitStyle", () => {
  it("keeps the base map and hands back the overlay layers", () => {
    const { base, overlay } = splitStyle("he");
    expect(Object.keys(base.sources)).not.toContain(OVERLAY.linesSource);
    expect(
      base.layers.some(
        (l) => "source" in l && l.source === OVERLAY.linesSource,
      ),
    ).toBe(false);
    expect(overlay.lines.map((l) => l.id)).toEqual([
      OVERLAY.linesCasing,
      OVERLAY.lines,
      OVERLAY.walkedDots,
      OVERLAY.sunDashes,
    ]);
    expect(overlay.markers.length).toBeGreaterThan(0);
    expect(overlay.verify.map((l) => l.id)).toEqual([OVERLAY.verify]);
    expect(Object.keys(base.sources)).not.toContain(OVERLAY.verifySource);
  });

  it("hands back the street trees and the park badges, over their own tiles", () => {
    const { base, overlay } = splitStyle(
      "he",
      "https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}",
    );
    expect(base.sources.trees).toMatchObject({ type: "vector" });
    const ids = overlay.own.map((t) => t.layer.id);
    expect(ids).toEqual([
      "trees-density",
      "trees-shadow",
      "trees-canopy",
      "trees-rare",
      // Demo mode's made-up trees, empty unless it is on.
      "demo-trees-shadow",
      "demo-trees-canopy",
      PARK_MARKER,
      "demo-trees-mark",
    ]);
    expect(base.layers.some((l) => ids.includes(l.id))).toBe(false);
    const baseIds = base.layers.map((l) => l.id);
    for (const { beforeId } of overlay.own)
      if (beforeId) expect(baseIds).toContain(beforeId);
    // Fountains and benches are gone, parks still green.
    expect(baseIds).toContain("landcover-green");
    expect(baseIds.some((id) => id.startsWith("poi-"))).toBe(false);
  });

  it("keeps the buildings flat, in the base style", () => {
    const { base, overlay } = splitStyle(
      "he",
      "https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}",
    );
    const building = base.layers.find((l) => l.id === "building");
    expect(building?.type).toBe("fill");
    expect(base.layers.some((l) => l.type === "fill-extrusion")).toBe(false);
    expect(overlay.own.map((t) => t.layer.id)).not.toContain("building");
  });

  it("keeps demo mode's trees on the phone, in the base style", () => {
    const tiles = "https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}";
    const features = (on: boolean) =>
      (
        splitStyle("he", tiles, on).base.sources["demo-trees"] as {
          data: { features: unknown[] };
        }
      ).data.features;
    expect(features(false)).toHaveLength(0);
    expect(features(true)).toHaveLength(DEMO_TREES.length);
  });
});

describe("marker pictures", () => {
  it("has a PNG for every picture the style asks for", () => {
    // markerImages.ts is made by scripts/map-icons.ts; read as text, since
    // its require()s of PNGs only work under Metro.
    const listed = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "markerImages.ts"),
      "utf8",
    );
    for (const icon of allIcons(markerColors(MAP_COLORS))) {
      expect(listed).toContain(`"${icon.name}": require(`);
    }
  });
});
