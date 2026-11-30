import {
  DynamicColorIOS,
  Platform,
  PlatformColor,
  type ColorValue,
} from "react-native";

/*
 * Colours. Text, backgrounds and separators are the system's own semantic
 * colours, so the app follows light and dark mode, Increase Contrast and the
 * rest the way every other iPhone app does. The brand colours (the leaf
 * green, the brown, the sun) are the web app's tokens in
 * client/styles/tokens.css, with their dark values, for the few places the
 * brand shows: shaded route stretches, the tint, the location dot.
 */

function dynamic(light: string, dark: string): ColorValue {
  return Platform.OS === "ios" ? DynamicColorIOS({ light, dark }) : light;
}

function system(name: string, fallback: string): ColorValue {
  return Platform.OS === "ios" ? PlatformColor(name) : fallback;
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

  /** The app's tint: the brand brown, and the leaf green in the dark. */
  tint: dynamic("#584533", "#80af80"),
  leaf: dynamic("#80af80", "#80af80"),
  sun: dynamic("#d9a441", "#f1f58d"),
  /** Text on a tinted button. */
  onTint: dynamic("#ffffff", "#1a2120"),
} as const;
