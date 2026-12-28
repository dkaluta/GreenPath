import type { MarkerColors } from "./markerIcons";

/**
 * The map's colours, read from the --map-* tokens in client/styles/tokens.css
 * while the app runs, so the map and the UI are always in the same palette.
 * Change a colour there, never here.
 */

/** Every --map-* token the style uses, by its name without the prefix. */
export const MAP_COLOR_TOKENS = [
  "land",
  "land-far",
  "park",
  "sand",
  "water",
  "building",
  "building-shadow",
  "street",
  "street-casing",
  "tree",
  "tree-shadow",
  "shade",
  "sun",
  "label",
  "label-park",
  "label-halo",
  "location",
  "poi",
  // The route, the trees to verify and the markers on top (overlays).
  "route",
  "route-casing",
  "option",
  "option-sun",
  "walked",
  "walked-dots",
  "badge",
  "badge-stamp",
  "marker",
  "marker-ring",
] as const;

export type MapColorToken = (typeof MAP_COLOR_TOKENS)[number];
export type MapColors = Record<MapColorToken, string>;

/**
 * Used when a token is missing, for example in tests where there is no
 * stylesheet. They match the values in tokens.css; those that are a Figma
 * colour variable name it, and a test keeps them equal to
 * client/lib/figmaColors.ts. Plain values, with no import, so the phone's
 * icon script (scripts/map-icons.ts) can read this file under plain Node.
 */
export const FALLBACK_MAP_COLORS: MapColors = {
  land: "#afcbaf",
  "land-far": "#dfdccd",
  park: "#9fc29e",
  sand: "#cdc7a3",
  water: "#d9e7ff", // תכלת
  building: "#bdd5bc",
  "building-shadow": "#80ab7f",
  street: "#f5f5f5", // מפה לבן שבילים
  "street-casing": "#e2ddd2",
  tree: "#76956e", // מפה ירוק עצים
  "tree-shadow": "#93b892", // מפה ירוק צל
  shade: "#80af80",
  sun: "#d9a441",
  label: "#584533", // חום
  "label-park": "#3f6b47",
  "label-halo": "#f5f5f5", // מפה לבן שבילים
  location: "#584533", // חום
  poi: "#3f6b47",
  route: "#f1f58d",
  "route-casing": "#cfd25e",
  option: "#584533", // חום
  "option-sun": "#d9e7ff", // תכלת
  walked: "#ffffff",
  "walked-dots": "#584537", // חום מתחת לטקסטורה
  badge: "#f5f5f5", // מפה לבן שבילים
  "badge-stamp": "#584537", // חום מתחת לטקסטורה
  marker: "#584537", // חום מתחת לטקסטורה
  "marker-ring": "#f5f5f5", // מפה לבן שבילים
};

/** The colours the marker pictures (markerIcons.ts) are drawn in. */
export function markerColors(colors: MapColors): MarkerColors {
  return {
    badge: colors.badge,
    badgeStamp: colors["badge-stamp"],
    route: colors.route,
    routeCasing: colors["route-casing"],
    marker: colors.marker,
    markerRing: colors["marker-ring"],
  };
}

export const FALLBACK_MARKER_COLORS = markerColors(FALLBACK_MAP_COLORS);

/**
 * Reads the tokens from the page. A custom property's computed value has its
 * var() references already filled in, so `--map-park: var(--color-leaf)`
 * comes back as the hex value.
 */
export function readMapColors(
  element: Element = document.documentElement,
): MapColors {
  const style = getComputedStyle(element);
  const colors = { ...FALLBACK_MAP_COLORS };
  for (const token of MAP_COLOR_TOKENS) {
    const value = style.getPropertyValue(`--map-${token}`).trim();
    if (value) colors[token] = value;
  }
  return colors;
}
