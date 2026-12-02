import {
  DynamicColorIOS,
  Platform,
  PlatformColor,
  useColorScheme,
  type ColorValue,
} from "react-native";

/*
 * Colours. Text, backgrounds and separators are the system's own semantic
 * colours, so the app follows light and dark mode, Increase Contrast and the
 * rest the way every other iPhone app does. The brand is the final map
 * design's palette (Figma 0o5WXuCJZgpvKmoM8FypEF, "מפה · גרסאות סופיות":
 * the light set 723:6740 and the dark one 736:297), carried into the parts
 * the Human Interface Guidelines leave to the app: the tint, the glass's
 * tint, and the few things anchored to the map (the brown chip, the round
 * tree badges, the yellow of the route).
 *
 * Rules the values keep:
 * - The tint is the map's brown, and a pale sage in the dark: both read as
 *   text on glass and on the system backgrounds (over 7:1).
 * - The route's yellow is never text or an icon on a light surface: it is a
 *   fill, always behind the brown (`onSun`), as the route and the next tree
 *   are on the map.
 * - `leaf` is darker than the map's own greens, so an icon or a progress
 *   bar in it still stands out against white (over 4.5:1).
 */

export type Scheme = "light" | "dark";

/** The brand colours as plain strings, for APIs that cannot take a dynamic colour. */
export const palette = {
  light: {
    /** The app's tint: the pin's and the chip's brown. */
    tint: "#584537",
    /** Text and icons on a tinted fill. */
    onTint: "#ffffff",
    /** Shade, trees and progress: a deeper green than the map's. */
    leaf: "#4f7f4e",
    /** The route's yellow, and its darker edge. A fill only. */
    sun: "#f1f58d",
    sunEdge: "#cfd25e",
    /** Text and icons on the yellow. */
    onSun: "#584537",
    /** Map-anchored labels: "עוד 820 מ׳". */
    chip: "#584537",
    onChip: "#f5f5f5",
    /** The round badges that hold the tree drawings. */
    badge: "#f6f1df",
    badgeEdge: "#584537",
    /** The map's land, for the glass's tint. */
    land: "#afcbaf",
    /** Laid over Liquid Glass: a breath of the map's green. */
    glass: "rgba(175, 203, 175, 0.28)",
  },
  dark: {
    tint: "#a9c2a8",
    onTint: "#1a2120",
    leaf: "#91a890",
    sun: "#f1f58d",
    sunEdge: "#cfd25e",
    onSun: "#584537",
    chip: "#584537",
    // The dark map writes #91a890 on the brown (3.6:1); a paler sage keeps
    // the chip's words readable at small sizes (5.8:1).
    onChip: "#d3e0d2",
    badge: "#91a890",
    badgeEdge: "#584537",
    land: "#3d4f3d",
    glass: "rgba(61, 79, 61, 0.35)",
  },
} as const;

/** The old name, kept for the screens that read a single brand colour. */
export const brand = palette;

function dynamic(light: string, dark: string): ColorValue {
  return Platform.OS === "ios" ? DynamicColorIOS({ light, dark }) : light;
}

function system(name: string, fallback: string): ColorValue {
  return Platform.OS === "ios" ? PlatformColor(name) : fallback;
}

function both(key: keyof (typeof palette)["light"]) {
  return dynamic(palette.light[key], palette.dark[key]);
}

export const colors = {
  label: system("label", "#1c1b1a"),
  secondaryLabel: system("secondaryLabel", "#6b625a"),
  tertiaryLabel: system("tertiaryLabel", "#9a9088"),
  background: system("systemBackground", "#ffffff"),
  groupedBackground: system("systemGroupedBackground", "#f2f2f7"),
  cell: system("secondarySystemGroupedBackground", "#ffffff"),
  separator: system("separator", "#d1d1d6"),
  fill: system("tertiarySystemFill", "#eeeeef"),
  danger: system("systemRed", "#c0362c"),

  tint: both("tint"),
  onTint: both("onTint"),
  leaf: both("leaf"),
  sun: both("sun"),
  sunEdge: both("sunEdge"),
  onSun: both("onSun"),
  chip: both("chip"),
  onChip: both("onChip"),
  badge: both("badge"),
  badgeEdge: both("badgeEdge"),
} as const;

/** The scheme on screen, for SwiftUI views and glass, which take plain colours. */
export function useScheme(): Scheme {
  return useColorScheme() === "dark" ? "dark" : "light";
}

/** The brand colours for the scheme on screen, as plain strings. */
export function usePalette() {
  return palette[useScheme()];
}

/** Corner radii, in points. Continuous corners, as the system draws them. */
export const radii = {
  /** Cards inside a sheet: recents, the route's steps. */
  card: 22,
  /** A floating card over the map: the turn banner, the tree prompt. */
  floating: 28,
  /** Capsules: the chip, pill buttons. */
  capsule: 999,
} as const;
