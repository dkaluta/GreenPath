import { sunPosition } from "@shared/sun";
import { FIGMA_COLORS } from "../../lib/figmaColors";
import type { MapColorToken, MapColors } from "./colors";
import type { LngLat } from "./overlays";

/*
 * The map's colours follow the time of day: the Figma's map as it is at
 * midday, a little of the sky's blue in the morning, of the sun's yellow
 * in the evening and of the brown at night. Only the Figma's own colour
 * variables are mixed in (שפה גרפית: תכלת, צהוב, חום), so the map stays in
 * the palette and never becomes a dark map (there is none any more).
 */

export type DayPhase = "morning" | "midday" | "evening" | "night";

/** The sun this far below the horizon, in degrees, and it is night. */
const NIGHT_BELOW = -4;
/** Below this height, in degrees, the sun is low: morning or evening. */
const LOW_SUN = 20;

/** The part of the day at `now` where `point` is. */
export function dayPhase(now: Date, [lng, lat]: LngLat): DayPhase {
  const altitude = degrees(sunPosition(now, lat, lng).altitude);
  if (altitude < NIGHT_BELOW) return "night";
  if (altitude >= LOW_SUN) return "midday";
  // Low: rising in the morning, setting in the evening.
  const later = new Date(now.getTime() + 10 * 60_000);
  const rising = degrees(sunPosition(later, lat, lng).altitude) > altitude;
  return rising ? "morning" : "evening";
}

/** The Figma colour variable that each part of the day mixes in. */
export const PHASE_STYLES = {
  morning: FIGMA_COLORS.תכלת,
  evening: FIGMA_COLORS.צהוב,
  night: FIGMA_COLORS.חום,
} as const;

/** How much of it goes into each tinted map colour, 0 to 1. */
const MIX: Record<
  Exclude<DayPhase, "midday">,
  Partial<Record<MapColorToken, number>>
> = {
  morning: {
    land: 0.14,
    "land-far": 0.14,
    park: 0.12,
    building: 0.14,
    "building-shadow": 0.1,
    tree: 0.08,
    "tree-shadow": 0.1,
    sand: 0.12,
  },
  evening: {
    land: 0.16,
    "land-far": 0.14,
    park: 0.14,
    building: 0.18,
    "building-shadow": 0.1,
    tree: 0.08,
    "tree-shadow": 0.12,
    sand: 0.12,
    street: 0.12,
  },
  night: {
    land: 0.24,
    "land-far": 0.22,
    park: 0.26,
    building: 0.22,
    "building-shadow": 0.2,
    tree: 0.22,
    "tree-shadow": 0.22,
    sand: 0.22,
    water: 0.14,
    street: 0.1,
    "label-halo": 0.08,
  },
};

/**
 * The map's colours for `phase`. Midday is the Figma's, unchanged; the
 * route, the markers and the labels are never tinted.
 */
export function tintMapColors(colors: MapColors, phase: DayPhase): MapColors {
  if (phase === "midday") return colors;
  const toward = PHASE_STYLES[phase];
  const tinted = { ...colors };
  for (const [token, amount] of Object.entries(MIX[phase])) {
    const key = token as MapColorToken;
    tinted[key] = mixHex(colors[key], toward, amount);
  }
  return tinted;
}

/** How light the paper's grain is on average, and how much of it shows. */
const GRAIN = { light: 0.154, opacity: 0.33 };

/**
 * A map colour as it looks under the paper's grain, which darkens it: the
 * overlay blend of .grain in MapView.module.css, with the grain's average.
 */
export function underGrain(color: string): string {
  const channels = parseHex(color);
  if (!channels) return color;
  return (
    "#" +
    channels
      .map((channel) => {
        const c = channel / 255;
        const overlaid =
          c < 0.5 ? 2 * c * GRAIN.light : 1 - 2 * (1 - c) * (1 - GRAIN.light);
        return Math.round((c + (overlaid - c) * GRAIN.opacity) * 255)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

/** `from` with `amount` (0 to 1) of `to` mixed in, as #rrggbb. */
export function mixHex(from: string, to: string, amount: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  if (!a || !b) return from;
  return (
    "#" +
    a
      .map((channel, i) =>
        Math.round(channel + (b[i] - channel) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

function parseHex(value: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const hex =
    match[1].length === 3 ? [...match[1]].map((c) => c + c).join("") : match[1];
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
}

const degrees = (radians: number) => (radians * 180) / Math.PI;
