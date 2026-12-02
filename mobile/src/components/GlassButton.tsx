import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, type ViewStyle } from "react-native";
import { colors } from "@/theme/colors";

/*
 * A control that floats over the map: Liquid Glass where the system has it
 * (iOS 26 and later), a plain material elsewhere. Round with only an icon,
 * a pill with a label.
 */

const glass = isLiquidGlassAvailable();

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
  /** "danger" colours the icon and label red, for ending something. */
  tone?: "danger";
  children?: ReactNode;
}) {
  const round = !label && !children;
  const ink = tone === "danger" ? colors.danger : colors.label;
  return (
    <GlassView
      isInteractive
      style={[
        styles.base,
        round ? styles.round : styles.pill,
        !glass && styles.fallback,
        style,
      ]}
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
    </GlassView>
  );
}

const styles = StyleSheet.create({
  base: { overflow: "hidden" },
  round: { width: 48, height: 48, borderRadius: 24 },
  pill: { minHeight: 48, borderRadius: 24 },
  fallback: {
    backgroundColor: colors.background,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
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
