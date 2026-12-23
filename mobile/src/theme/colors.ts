import {
  DynamicColorIOS,
  Platform,
  PlatformColor,
  useColorScheme,
  type ColorValue,
} from "react-native";
import { MAP_COLORS } from "@/map/style";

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

/** "#afcbaf" at 28%, as "rgba(175, 203, 175, 0.28)". */
function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/*
 * What the map draws comes from the map's own colours (MAP_COLORS, the web's
 * --map-* tokens), so the controls follow when the map's palette changes.
 */
const map = MAP_COLORS;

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
    sun: map.light.route,
    sunEdge: map.light["route-casing"],
    /** Text and icons on the yellow. */
    onSun: map.light.marker,
    /** Map-anchored labels: "עוד 820 מ׳". */
    chip: map.light.marker,
    onChip: map.light["marker-ring"],
    /** The round badges that hold the tree drawings, and their stamp. */
    badge: map.light.badge,
    badgeStamp: map.light["badge-stamp"],
    /** Laid over Liquid Glass, which is dark (glassPalette): the brand brown. */
    glass: alpha("#584537", 0.55),
    /** The Figma's sky blue (#d9e7ff), as a glass tint: the free walk pill. */
    sky: alpha("#d9e7ff", 0.75),
    skySolid: "#d9e7ff",
  },
  dark: {
    tint: "#a9c2a8",
    onTint: "#1a2120",
    leaf: "#91a890",
    sun: map.dark.route,
    sunEdge: map.dark["route-casing"],
    onSun: map.dark.marker,
    chip: map.dark.marker,
    // The dark map writes #91a890 on the brown (3.6:1); a paler sage keeps
    // the chip's words readable at small sizes (5.8:1).
    onChip: "#d3e0d2",
    badge: map.dark.badge,
    badgeStamp: map.dark["badge-stamp"],
    glass: alpha("#584537", 0.55),
    sky: alpha("#24406b", 0.6),
    skySolid: "#24406b",
  },
};

export type Palette = (typeof palette)["light"];

/** The old name, kept for the screens that read a single brand colour. */
export const brand = palette;

function dynamic(light: string, dark: string): ColorValue {
  return Platform.OS === "ios" ? DynamicColorIOS({ light, dark }) : light;
}

function system(name: string, fallback: string): ColorValue {
  return Platform.OS === "ios" ? PlatformColor(name) : fallback;
}

function both(key: keyof Palette) {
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
  /** The Figma's pages (#f5f5f5, the garden): not iOS's grouped grey. */
  paper: dynamic("#f5f5f5", "#1a2120"),

  tint: both("tint"),
  onTint: both("onTint"),
  leaf: both("leaf"),
  sun: both("sun"),
  sunEdge: both("sunEdge"),
  onSun: both("onSun"),
  chip: both("chip"),
  sky: both("skySolid"),
  onChip: both("onChip"),
  badge: both("badge"),
  badgeStamp: both("badgeStamp"),
} as const;

/** The scheme on screen, for SwiftUI views and glass, which take plain colours. */
export function useScheme(): Scheme {
  return useColorScheme() === "dark" ? "dark" : "light";
}

/**
 * The glass over the map (the sheets, the floating controls, the turn
 * banner) is dark glass tinted the brand brown, in light mode and dark,
 * so what is drawn on it takes the dark scheme's colours: these, and
 * GLASS_SCHEME for the system's own.
 */
export const glassPalette = {
  ...palette.dark,
  /**
   * As the Figma writes on its brown (the level badge, 1058:965): its
   * yellow for what stands out, and its off-white (#f5f5f5, the light
   * panes' fill) for the rest, faded for hints as its 60% "לאן?" is.
   */
  tint: "#f1f58d",
  text: "#f5f5f5",
  /**
   * Hints and second lines: the off-white at 85%, not the Figma's 60% or
   * the system's secondary. The glass's brown shows the map through it, and
   * without an HDR screen (the iPhone 11) 60% read at 3.6:1; this keeps
   * them past the 4.5:1 that small words need.
   */
  muted: alpha("#f5f5f5", 0.85),
  /**
   * The edge of a control set into the brown (the search field, the
   * avatar): over 3:1 against the sheet, where Liquid Glass's own rim
   * leans on HDR's highlights and vanishes on an SDR screen.
   */
  edge: alpha("#f5f5f5", 0.5),
  /**
   * The Figma's light panes (the search bar, the turn banner, the route
   * rows: #f5f5f5 with brown words), as light glass among the brown.
   */
  pane: alpha("#f5f5f5", 0.7),
  ink: "#584537",
  /**
   * Over a sheet's own glass, which SwiftUI does not let us tint: the
   * brown, laid over the whole sheet.
   */
  sheet: alpha("#3f3128", 0.7),
  /**
   * The same over a router sheet's glass, which stays light: deeper, so
   * the dark contents read on it.
   */
  routerSheet: alpha("#3f3128", 0.9),
};
export const GLASS_SCHEME = "dark" as const;

/**
 * The walk setup's sky pane, as the Figma draws it (שפה גרפית, 1482:4618,
 * and the web's WalkSetup): the sky blue, brown words, brown controls
 * outlined or filled, and the brown button with the yellow on it. Light,
 * in light mode and dark, so it takes SKY_SCHEME for the system's own.
 */
export const skyPalette = {
  /** Over a router sheet's light glass: near opaque, so it reads as the sky. */
  pane: alpha("#d9e7ff", 0.94),
  /** The same as a tint on the sheet's own glass, the map faint through it. */
  glass: alpha("#d9e7ff", 0.82),
  ink: "#584533",
  // 82%: 4.7:1 on the sky, past the 4.5:1 that small words need.
  muted: alpha("#584533", 0.82),
  /** The outlined rows: the accessible route, the start. */
  line: "#584537",
  /** The time/distance choice: the light field, the chosen one in sage. */
  field: "#f5f4f3",
  chosen: "#c6dec5",
  /** On the brown: the − and +, and "מצא מסלול". */
  onInk: "#f1f58d",
  leaf: "#4f7f4e",
};
export const SKY_SCHEME = "light" as const;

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
