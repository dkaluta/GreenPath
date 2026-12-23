import { describe, expect, it } from "vitest";
import { FALLBACK_MAP_COLORS } from "../features/map/colors";
import { FIGMA_COLORS } from "./figmaColors";

describe("the map's colours", () => {
  it("are the Figma colour variables they name", () => {
    expect(FALLBACK_MAP_COLORS.water).toBe(FIGMA_COLORS.תכלת);
    expect(FALLBACK_MAP_COLORS.street).toBe(FIGMA_COLORS["מפה לבן שבילים"]);
    expect(FALLBACK_MAP_COLORS.tree).toBe(FIGMA_COLORS["מפה ירוק עצים"]);
    expect(FALLBACK_MAP_COLORS["tree-shadow"]).toBe(
      FIGMA_COLORS["מפה ירוק צל"],
    );
    expect(FALLBACK_MAP_COLORS.label).toBe(FIGMA_COLORS.חום);
    expect(FALLBACK_MAP_COLORS.marker).toBe(FIGMA_COLORS["חום מתחת לטקסטורה"]);
  });
});
