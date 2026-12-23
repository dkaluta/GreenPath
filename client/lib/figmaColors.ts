/**
 * The colour variables of the Figma library (שפה גרפית), by their Figma
 * names, and the one place their values live in the code. Everything else
 * names one of these: the time of day's tints (client/features/map/
 * timeOfDay.ts) and the map's colours when no CSS is there to read
 * (client/features/map/colors.ts). The --map-* and --pane-* tokens in
 * client/styles/tokens.css hold the same values; change both together, and
 * only when the Figma variable changes.
 */
export const FIGMA_COLORS = {
  תכלת: "#d9e7ff",
  צהוב: "#eff385",
  חום: "#584533",
  "חום מתחת לטקסטורה": "#584537",
  "מפה ירוק בניינים": "#c6dec5",
  "מפה ירוק עצים": "#76956e",
  "מפה ירוק צל": "#93b892",
  "מפה לבן שבילים": "#f5f5f5",
  "אפור רקע": "#f5f4f3",
} as const;

export type FigmaColor = keyof typeof FIGMA_COLORS;
