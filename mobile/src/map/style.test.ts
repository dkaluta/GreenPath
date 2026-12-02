import { describe, expect, it } from "vitest";
import { OVERLAY } from "@client/features/map/style";
import { splitStyle } from "./style";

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
    ]);
    expect(overlay.markers.length).toBeGreaterThan(0);
  });

  it("hands back the layers the map menu shows and hides", () => {
    const { base, overlay } = splitStyle("light", "he");
    const ids = overlay.toggleable.map((t) => t.layer.id);
    expect(ids).toEqual(
      expect.arrayContaining(["park-fill", "poi-fountain", "poi-bench"]),
    );
    expect(base.layers.some((l) => ids.includes(l.id))).toBe(false);
    const baseIds = base.layers.map((l) => l.id);
    for (const { beforeId } of overlay.toggleable)
      if (beforeId) expect(baseIds).toContain(beforeId);
  });

  it("paints the dark land colour in dark mode", () => {
    const land = splitStyle("dark", "en").base.layers.find(
      (l) => l.type === "background",
    );
    expect(land && "paint" in land ? land.paint : null).toMatchObject({
      "background-color": "#2e3a3a",
    });
  });
});
