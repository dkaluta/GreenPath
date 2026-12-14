import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { SymbolView } from "expo-symbols";
import type { ComponentProps, ReactNode } from "react";
import {
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Text } from "@/theme/type";
import { markerColors } from "@client/features/map/colors";
import { iconNames, type Stamp } from "@client/features/map/markerIcons";
import { MARKER_IMAGES } from "@/map/markerImages";
import { MAP_COLORS } from "@/map/style";
import { useReduceTransparency } from "@/theme/accessibility";
import {
  colors,
  GLASS_SCHEME,
  glassPalette,
  radii,
  useScheme,
} from "@/theme/colors";

/*
 * The brand's three shared pieces, so every screen draws them the same way:
 * - BrandGlass: the system's Liquid Glass, as the Figma's panes: brown, or
 *   light; a solid material under Reduce Transparency or before iOS 26.
 * - MapChip: the dark brown capsule with pale words that the map design
 *   puts beside the location dot ("עוד 820 מ׳").
 * - TreeBadge: the map's own tree drawing (the species stamp in its round
 *   badge, markerIcons.ts), the size of an SF Symbol in a list row; the
 *   yellow disc with the brown stamp when it is the one chosen, as the
 *   next tree on the route is drawn.
 * Text in them is the system font, and grows with Dynamic Type.
 */

const liquid = isLiquidGlassAvailable();

export function BrandGlass({
  style,
  children,
  solidColor,
  tone = "dark",
  ...props
}: ComponentProps<typeof GlassView> & {
  /** The fill without glass, for a tinted control; the system background otherwise. */
  solidColor?: ViewStyle["backgroundColor"];
  /**
   * Brown glass, the Figma's brown panes, with light words; or light glass,
   * its #f5f5f5 panes (the turn banner, the free walk pill), with brown.
   */
  tone?: "dark" | "light";
}) {
  const brand = glassPalette;
  const reduced = useReduceTransparency();
  const solid = !liquid || reduced;
  return (
    <GlassView
      {...props}
      tintColor={
        solid
          ? undefined
          : (props.tintColor ?? (tone === "dark" ? brand.glass : brand.pane))
      }
      glassEffectStyle={solid ? "none" : props.glassEffectStyle}
      // The glass, and what is on it, in the tone's colours.
      colorScheme={solid ? undefined : tone === "dark" ? GLASS_SCHEME : "light"}
      style={[
        style,
        solid && styles.solid,
        solid && solidColor !== undefined && { backgroundColor: solidColor },
      ]}
    >
      {children}
    </GlassView>
  );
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

/** The point size of a badge at the default text size; it grows with it. */
const BADGE = { small: 28, medium: 36, large: 56 } as const;

export function TreeBadge({
  stamp,
  size = "small",
  selected = false,
  accessibilityLabel,
}: {
  /** The tree's drawing (stampFor); a tree symbol without one. */
  stamp?: Stamp;
  size?: keyof typeof BADGE;
  /** The chosen tree: yellow, with the route's darker edge. */
  selected?: boolean;
  accessibilityLabel?: string;
}) {
  // Scales as text does, up to twice its size at the largest settings.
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
          // The drawings carry their own edge.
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
  solid: { backgroundColor: colors.background },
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
