import type { MaterialColors } from "@expo/ui/jetpack-compose";

/*
 * The Android app's colours: the Figma page "Android · M3 Expressive"
 * (0o5WXuCJZgpvKmoM8FypEF, 1066:8), the "Ready for dev" palette as
 * Material 3 roles. The map's panes keep the brand's own pair, whatever
 * the phone's theme or wallpaper:
 * - brown panes, with yellow headings and off-white words;
 * - light panes and fields, with brown words.
 */
export const m3 = {
  /** The brown panes: the sheets, the map buttons, the toolbar. */
  pane: "#584533",
  /** Headings and icons on the brown. */
  onPaneAccent: "#f1f58d",
  /** Words on the brown. */
  onPane: "#f5f5f5",
  /**
   * Hints on the brown: the off-white at 80%, past 4.5:1 on the raised rows
   * too (70% was 4.0:1 there).
   */
  onPaneMuted: "rgba(245, 245, 245, 0.8)",
  /** A row set into the brown. */
  paneRaised: "#6a5646",
  /** The level avatar, and the search field beside it in its colour. */
  avatar: "#f4decd",

  /** The light panes: the search field, the turn banner, the route rows. */
  light: "#f5f5f5",
  /** Words on the light panes. */
  onLight: "#584537",
  /**
   * Hints on the light panes and the search field: the brown at 85%. The
   * Figma's 60% is 2.8:1 on the field's peach, too faint on an SDR screen.
   */
  onLightMuted: "rgba(88, 69, 55, 0.85)",

  /** The main button: "לאמת את העץ", "יוצאים". */
  action: "#eef37b",
  onAction: "#584537",
  /** The chosen route: tertiary container, the route's yellow. */
  sun: "#f1f58d",
  onSun: "#584537",
  /** The free walk pill: secondary container, the sky. */
  sky: "#d9e7ff",
  onSky: "#24324a",

  /** The route-choice sheet: surface container low. */
  surface: "#fbf2ec",
  surfaceHigh: "#efe6df",
  onSurface: "#584537",
  onSurfaceVariant: "#6f5e52",
  // 3.5:1 on the surfaces, past the 3:1 a control's edge needs.
  outline: "#8f7e72",
  outlineVariant: "#d7c6ba",
  leaf: "#4f7f4e",
  danger: "#b3261e",
  scrim: "rgba(0, 0, 0, 0.32)",
} as const;

/** The same, as Compose's colour roles, for @expo/ui's Host. */
export const composeColors: Partial<MaterialColors> = {
  primary: "#584537",
  onPrimary: "#ffffff",
  primaryContainer: "#f4decd",
  onPrimaryContainer: "#3e2021",
  secondary: "#52607a",
  onSecondary: "#ffffff",
  secondaryContainer: "#d9e7ff",
  onSecondaryContainer: "#24324a",
  tertiary: "#5e6400",
  onTertiary: "#ffffff",
  tertiaryContainer: "#f1f58d",
  onTertiaryContainer: "#584537",
  surface: "#fff8f4",
  onSurface: "#584537",
  surfaceContainerLow: "#fbf2ec",
  surfaceContainer: "#f5ece5",
  surfaceContainerHigh: "#efe6df",
  surfaceContainerHighest: "#e9e0d9",
  onSurfaceVariant: "#6f5e52",
  outline: "#8f7e72",
  outlineVariant: "#d7c6ba",
  inverseSurface: "#3a2e26",
  inverseOnSurface: "#f5f5f5",
};

/** Corner radii from the Figma's shape scale, in dp. */
export const shape = {
  chip: 8,
  menu: 12,
  fab: 16,
  card: 20,
  sheet: 28,
  full: 999,
} as const;
