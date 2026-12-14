import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import {
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type ColorValue,
  type StyleProp,
  type TextStyle,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { Text } from "@/theme/type";
import { markerColors } from "@client/features/map/colors";
import { iconNames, type Stamp } from "@client/features/map/markerIcons";
import { MARKER_IMAGES } from "@/map/markerImages";
import { MAP_COLORS } from "@/map/style";
import { m3 } from "@/android/m3";
import {
  colors,
  glassPalette,
  palette,
  radii,
  useScheme,
} from "@/theme/colors";

/*
 * Android's Brand.tsx. Material 3 has no glass: where iOS lays Liquid
 * Glass over the map, Android draws the Figma's solid panes ("Android ·
 * M3 Expressive"): brown with light words, or the #f5f5f5 light pane with
 * brown ones, and the sky or the sun where a control is tinted. MapChip
 * and TreeBadge are the iOS ones.
 */

export function BrandGlass({
  style,
  children,
  tone = "dark",
  tintColor,
  ...props
}: Omit<ViewProps, "children"> & {
  children?: ViewProps["children"];
  tone?: "dark" | "light";
  tintColor?: ColorValue;
  solidColor?: ViewStyle["backgroundColor"];
  isInteractive?: boolean;
}) {
  // The glass's own props mean nothing here.
  const { solidColor, isInteractive, ...view } = props;
  void solidColor;
  void isInteractive;
  return (
    <View
      {...view}
      style={[
        { backgroundColor: paneColor(tone, tintColor) },
        // Material's elevation 2: the panes float over the map.
        styles.raised,
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** The Figma's fill for a pane the iOS code tints. */
function paneColor(tone: "dark" | "light", tint?: ColorValue) {
  if (tint === palette.light.sky || tint === palette.dark.sky) return m3.sky;
  if (tint === glassPalette.sun) return m3.action;
  return tone === "dark" ? m3.pane : m3.light;
}

export function MapChip({
  children,
  style,
  textStyle,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={[styles.chip, style]}>
      <Text style={[styles.chipText, textStyle]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

const BADGE = { small: 28, medium: 36, large: 56 } as const;

export function TreeBadge({
  stamp,
  size = "small",
  selected = false,
  accessibilityLabel,
}: {
  stamp?: Stamp;
  size?: keyof typeof BADGE;
  selected?: boolean;
  accessibilityLabel?: string;
}) {
  const { fontScale } = useWindowDimensions();
  const scheme = useScheme();
  const source = stamp
    ? MARKER_IMAGES[
        selected
          ? iconNames.next(stamp)
          : iconNames.badge(stamp, markerColors(MAP_COLORS[scheme]))
      ]
    : undefined;
  const side = Math.round(BADGE[size] * Math.min(2, Math.max(1, fontScale)));
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? "image" : undefined}
      importantForAccessibility={
        accessibilityLabel ? "yes" : "no-hide-descendants"
      }
      style={[
        styles.badge,
        {
          width: side,
          height: side,
          borderRadius: side / 2,
          backgroundColor: selected ? colors.sun : colors.badge,
          borderColor: selected && !source ? colors.sunEdge : "transparent",
        },
      ]}
    >
      {source ? (
        <Image
          source={source}
          style={{ width: side, height: side }}
          resizeMode="contain"
        />
      ) : (
        <SymbolView
          name="tree.fill"
          size={side * 0.55}
          tintColor={selected ? colors.onSun : colors.badgeStamp}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  raised: {
    elevation: 3,
    shadowColor: "#000",
  },
  chip: {
    alignSelf: "flex-start",
    backgroundColor: colors.chip,
    borderRadius: radii.capsule,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { color: colors.onChip, fontSize: 13, fontWeight: "600" },
  badge: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 2,
  },
});
