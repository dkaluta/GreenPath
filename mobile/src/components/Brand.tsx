import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { SymbolView } from "expo-symbols";
import type { ComponentProps, ReactNode } from "react";
import {
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useReduceTransparency } from "@/theme/accessibility";
import { colors, radii, usePalette } from "@/theme/colors";

/*
 * The brand's three shared pieces, so every screen draws them the same way:
 * - BrandGlass: the system's Liquid Glass, tinted toward the map's green,
 *   and a solid material under Reduce Transparency or before iOS 26.
 * - MapChip: the dark brown capsule with pale words that the map design
 *   puts beside the location dot ("עוד 820 מ׳").
 * - TreeBadge: a tree drawing in a round cream badge, the size of an SF
 *   Symbol in a list row; yellow behind brown when it is the one chosen.
 * Text in them is the system font, and grows with Dynamic Type.
 */

const liquid = isLiquidGlassAvailable();

export function BrandGlass({
  style,
  children,
  ...props
}: ComponentProps<typeof GlassView>) {
  const brand = usePalette();
  const reduced = useReduceTransparency();
  const solid = !liquid || reduced;
  return (
    <GlassView
      {...props}
      tintColor={solid ? undefined : brand.glass}
      glassEffectStyle={solid ? "none" : props.glassEffectStyle}
      style={[style, solid && styles.solid]}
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
  source,
  size = "small",
  selected = false,
  accessibilityLabel,
}: {
  /** A tree drawing (the map's badge pictures); a leaf symbol without one. */
  source?: ImageSourcePropType;
  size?: keyof typeof BADGE;
  /** The chosen tree: yellow, with the route's darker edge. */
  selected?: boolean;
  accessibilityLabel?: string;
}) {
  // Scales as text does, up to twice its size at the largest settings.
  const { fontScale } = useWindowDimensions();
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
          borderColor: selected ? colors.sunEdge : "transparent",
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
          tintColor={colors.onSun}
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
