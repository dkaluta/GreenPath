import { describe, expect, it } from "vitest";
import { FALLBACK_MAP_COLORS } from "./colors";
import type { LngLat } from "./overlays";
import {
  dayPhase,
  mixHex,
  PHASE_STYLES,
  tintMapColors,
  underGrain,
} from "./timeOfDay";

const GIVATAYIM: LngLat = [34.81, 32.07];
// Israel in July is UTC+3: these are local times.
const at = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 6, 15, hour - 3, minute));

describe("dayPhase", () => {
  it("follows the sun through a July day", () => {
    expect(dayPhase(at(3), GIVATAYIM)).toBe("night");
    expect(dayPhase(at(6, 30), GIVATAYIM)).toBe("morning");
    expect(dayPhase(at(12), GIVATAYIM)).toBe("midday");
    expect(dayPhase(at(19), GIVATAYIM)).toBe("evening");
    expect(dayPhase(at(22), GIVATAYIM)).toBe("night");
  });
});

const landMix = { morning: 0.14, evening: 0.16, night: 0.24 } as const;

describe("tintMapColors", () => {
  it("leaves midday as the Figma draws it", () => {
    expect(tintMapColors(FALLBACK_MAP_COLORS, "midday")).toBe(
      FALLBACK_MAP_COLORS,
    );
  });

  it("mixes in only the Figma's colour variables, never touching the route or markers", () => {
    for (const phase of ["morning", "evening", "night"] as const) {
      const tinted = tintMapColors(FALLBACK_MAP_COLORS, phase);
      // Somewhere between the Figma's land and the phase's colour style.
      expect(tinted.land).toBe(
        mixHex(FALLBACK_MAP_COLORS.land, PHASE_STYLES[phase], landMix[phase]),
      );
      expect(tinted.land).not.toBe(FALLBACK_MAP_COLORS.land);
      expect(tinted.route).toBe(FALLBACK_MAP_COLORS.route);
      expect(tinted.marker).toBe(FALLBACK_MAP_COLORS.marker);
      expect(tinted.label).toBe(FALLBACK_MAP_COLORS.label);
    }
  });

  it("darkens the map at night, but keeps it a light map", () => {
    const night = tintMapColors(FALLBACK_MAP_COLORS, "night");
    const lightness = (hex: string) =>
      [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0) /
      3;
    expect(lightness(night.land)).toBeLessThan(
      lightness(FALLBACK_MAP_COLORS.land),
    );
    expect(lightness(night.land)).toBeGreaterThan(140);
  });
});

describe("mixHex", () => {
  it("mixes two colours", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#fff", "#000", 0)).toBe("#ffffff");
    expect(mixHex("not a colour", "#000", 0.5)).toBe("not a colour");
  });
});

describe("underGrain", () => {
  it("darkens the land as the grain on the map does", () => {
    // Night's land, and the same land read off a picture of the map.
    const seen = [131, 154, 119];
    const hex = underGrain("#9aab91").slice(1);
    seen.forEach((channel, i) =>
      expect(
        Math.abs(parseInt(hex.slice(i * 2, i * 2 + 2), 16) - channel),
      ).toBeLessThanOrEqual(3),
    );
  });

  it("leaves a colour it cannot read", () => {
    expect(underGrain("var(--x)")).toBe("var(--x)");
  });
});
