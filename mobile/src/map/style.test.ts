import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { markerColors } from "@client/features/map/colors";
import { allIcons } from "@client/features/map/markerIcons";
import { OVERLAY } from "@client/features/map/style";
import { MAP_COLORS, splitStyle } from "./style";

describe("splitStyle", () => {
  it("keeps the base map and hands back the overlay layers", () => {
    const { base, overlay } = splitStyle("dark", "he");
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
      OVERLAY.routeDashes,
    ]);
    expect(overlay.markers.length).toBeGreaterThan(0);
    expect(overlay.verify.map((l) => l.id)).toEqual([OVERLAY.verify]);
    expect(Object.keys(base.sources)).not.toContain(OVERLAY.verifySource);
  });

  it("hands back the layers the map menu shows and hides", () => {
    const { base, overlay } = splitStyle(
      "light",
      "he",
      "https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}",
    );
    const ids = overlay.toggleable.map((t) => t.layer.id);
    expect(ids).toEqual(
      expect.arrayContaining(["landcover-green", "poi-fountain", "poi-bench"]),
    );
    expect(base.layers.some((l) => ids.includes(l.id))).toBe(false);
    const baseIds = base.layers.map((l) => l.id);
    for (const { beforeId } of overlay.toggleable)
      if (beforeId) expect(baseIds).toContain(beforeId);
  });

  it("hands back the street trees as a filter, over their own tiles", () => {
    const { base, overlay } = splitStyle(
      "light",
      "he",
      "https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}",
    );
    expect(base.sources.trees).toMatchObject({ type: "vector" });
    expect(
      overlay.toggleable
        .filter((t) => t.filter === "trees")
        .map((t) => t.layer.id),
    ).toEqual([
      "trees-density",
      "trees-shadow",
      "trees-canopy",
      "trees-rare",
      // Demo mode's made-up trees, empty unless it is on.
      "demo-trees-canopy",
    ]);
  });

  it("hands back the flat and standing buildings and the 3D trees", () => {
    const { base, overlay } = splitStyle(
      "light",
      "he",
      "https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}",
    );
    expect(
      overlay.toggleable
        .filter((t) => t.filter === null)
        .map((t) => t.layer.id),
    ).toEqual(["building", "building-3d"]);
    expect(overlay.canopies.map((c) => c.layer.id)).toEqual([OVERLAY.canopies]);
    expect(Object.keys(base.sources)).not.toContain(OVERLAY.canopiesSource);
    const baseIds = base.layers.map((l) => l.id);
    expect(baseIds).not.toContain("building-3d");
    // Over the trees' shadows, under the fountains.
    expect(overlay.canopies[0].beforeId).toBe("poi-fountain");
  });

  it("keeps demo mode's trees on the phone, in the base style", () => {
    const tiles = "https://greenpath.org.il/api/tiles/trees/{z}/{x}/{y}";
    const features = (on: boolean) =>
      (
        splitStyle("light", "he", tiles, on).base.sources["demo-trees"] as {
          data: { features: unknown[] };
        }
      ).data.features;
    expect(features(false)).toHaveLength(0);
    expect(features(true)).toHaveLength(1);
  });

  it("paints the dark land colours in dark mode", () => {
    const land = splitStyle("dark", "en").base.layers.find(
      (l) => l.type === "background",
    );
    expect(land && "paint" in land ? land.paint : null).toMatchObject({
      "background-color": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        "#3b3b34",
        11,
        "#3f4f3f",
      ],
    });
  });
});

describe("marker pictures", () => {
  it("has a PNG for every picture either theme's style asks for", () => {
    // markerImages.ts is made by scripts/map-icons.ts; read as text, since
    // its require()s of PNGs only work under Metro.
    const listed = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "markerImages.ts"),
      "utf8",
    );
    for (const scheme of ["light", "dark"] as const) {
      for (const icon of allIcons(markerColors(MAP_COLORS[scheme]))) {
        expect(listed).toContain(`"${icon.name}": require(`);
      }
    }
  });
});
