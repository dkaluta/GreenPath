import { font as systemFont } from "@expo/ui/swift-ui/modifiers";
import Constants from "expo-constants";
import type { ComponentProps } from "react";
import { StyleSheet, Text as NativeText, type TextStyle } from "react-native";

/*
 * The app's type: the Figma's TheBasics (HaGilda) when the build embedded it
 * (app.config.ts), else the system font. It has two weights, Regular and
 * Medium; anything from medium up is drawn in Medium.
 *
 * SwiftUI views take `font()` from here instead of @expo/ui's, and React
 * Native views this `Text`. The Live Activity (navigation/WalkActivity.tsx)
 * runs in the widget extension, which has no TheBasics, and keeps the
 * system font.
 */
export const BRAND_FONT: boolean =
  Constants.expoConfig?.extra?.brandFont === true;

const REGULAR = "TheBasics-Regular";
const MEDIUM = "TheBasics-Medium";

type FontParams = Parameters<typeof systemFont>[0];
type Weight = NonNullable<FontParams["weight"]>;

const MEDIUM_WEIGHTS = new Set<Weight>([
  "medium",
  "semibold",
  "bold",
  "heavy",
  "black",
]);

/** Apple's sizes for each text style, at the default Dynamic Type size. */
const TEXT_STYLE_SIZE: Record<NonNullable<FontParams["textStyle"]>, number> = {
  largeTitle: 34,
  title: 28,
  title2: 22,
  title3: 20,
  headline: 17,
  subheadline: 15,
  body: 17,
  callout: 16,
  footnote: 13,
  caption: 12,
  caption2: 11,
};

/** The TheBasics face for a weight. */
export function brandFace(medium: boolean) {
  return medium ? MEDIUM : REGULAR;
}

/**
 * @expo/ui's font modifier, in TheBasics. A text style still scales with
 * Dynamic Type (Font.custom's relativeTo); a custom family needs its size,
 * so each style gets Apple's default size for it.
 */
export function font(params: FontParams) {
  if (!BRAND_FONT || params.family) return systemFont(params);
  // Headline is semibold by default.
  const weight =
    params.weight ?? (params.textStyle === "headline" ? "semibold" : "regular");
  return systemFont({
    textStyle: params.textStyle,
    family: brandFace(MEDIUM_WEIGHTS.has(weight)),
    size:
      params.size ??
      (params.textStyle ? TEXT_STYLE_SIZE[params.textStyle] : 17),
  });
}

const MEDIUM_NUMBERS = new Set(["500", "600", "700", "800", "900", "bold"]);

/** React Native's Text, in TheBasics: the weight picks the face. */
export function Text({ style, ...props }: ComponentProps<typeof NativeText>) {
  if (!BRAND_FONT) return <NativeText style={style} {...props} />;
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};
  // A family set on purpose (a monospace figure, say) stays.
  if (flat.fontFamily) return <NativeText style={style} {...props} />;
  const medium = MEDIUM_NUMBERS.has(String(flat.fontWeight ?? "400"));
  return (
    <NativeText
      style={[style, { fontFamily: brandFace(medium), fontWeight: "normal" }]}
      {...props}
    />
  );
}
