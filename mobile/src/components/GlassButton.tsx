import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, type ViewStyle } from "react-native";
import { Text } from "@/theme/type";
import { colors, radii, usePalette } from "@/theme/colors";
import { BrandGlass } from "./Brand";

/*
 * A control that floats over the map: Liquid Glass tinted toward the map's
 * green where the system has it (iOS 26 and later), a plain material
 * elsewhere and under Reduce Transparency (BrandGlass). Round with only an
 * icon, a pill with a label. At least 48 points, past the 44 the HIG asks.
 */

export function GlassButton({
  icon,
  label,
  accessibilityLabel,
  onPress,
  style,
  tone,
  children,
}: {
  icon?: SFSymbol;
  label?: string;
  accessibilityLabel?: string;
  onPress: () => void;
  style?: ViewStyle;
  /**
   * "danger" colours the icon and label red, for ending something;
   * "accent" puts them in the app's tint, for the screen's main action;
   * "sun" tints the glass the route's yellow, brown on it, for the one
   * thing the Figma marks in yellow (checking a tree).
   */
  tone?: "danger" | "accent" | "sun";
  children?: ReactNode;
}) {
  const round = !label && !children;
  const ink =
    tone === "danger"
      ? colors.danger
      : tone === "accent"
        ? colors.tint
        : tone === "sun"
          ? colors.onSun
          : colors.label;
  const brand = usePalette();
  return (
    <BrandGlass
      isInteractive
      tintColor={tone === "sun" ? brand.sun : undefined}
      solidColor={tone === "sun" ? colors.sun : undefined}
      style={[styles.base, round ? styles.round : styles.pill, style]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        style={[styles.press, round ? null : styles.pillPress]}
        hitSlop={4}
      >
        {icon ? (
          <SymbolView name={icon} size={20} tintColor={ink} weight="medium" />
        ) : null}
        {label ? (
          <Text style={[styles.label, { color: ink }]}>{label}</Text>
        ) : null}
        {children}
      </Pressable>
    </BrandGlass>
  );
}

const styles = StyleSheet.create({
  base: { overflow: "hidden" },
  round: { width: 48, height: 48, borderRadius: 24 },
  pill: { minHeight: 48, borderRadius: radii.capsule },
  press: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  pillPress: { paddingHorizontal: 18 },
  label: { color: colors.label, fontSize: 17, fontWeight: "600" },
});
