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
  "park-edge",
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
  "reference",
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
 * stylesheet. They match the light values in tokens.css.
 */
export const FALLBACK_MAP_COLORS: MapColors = {
  land: "#afcbaf",
  "land-far": "#dfdccd",
  park: "#9fc29e",
  "park-edge": "#80af80",
  sand: "#cdc7a3",
  water: "#d9e7ff",
  building: "#bdd5bc",
  "building-shadow": "#80ab7f",
  street: "#f5f5f5",
  "street-casing": "#e2ddd2",
  tree: "#76956e",
  "tree-shadow": "#93b892",
  shade: "#80af80",
  sun: "#d9a441",
  label: "#584533",
  "label-park": "#3f6b47",
  "label-halo": "#f5f5f5",
  location: "#584533",
  poi: "#3f6b47",
  route: "#f1f58d",
  "route-casing": "#cfd25e",
  reference: "#7d7b74",
  walked: "#ffffff",
  "walked-dots": "#584537",
  badge: "#f5f5f5",
  "badge-stamp": "#584537",
  marker: "#584537",
  "marker-ring": "#f5f5f5",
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
