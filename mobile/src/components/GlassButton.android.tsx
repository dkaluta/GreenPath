import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import { Text } from "@/theme/type";
import { m3, shape } from "@/android/m3";

/*
 * Android's GlassButton: Material 3 buttons in the Figma's colours. Round
 * with only an icon (a brown icon button with a yellow icon), a full-round
 * button with a label: the main action in #eef37b, ending something in
 * the error red, the rest as text on the brown pane.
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
  tone?: "danger" | "accent" | "sun";
  children?: ReactNode;
}) {
  const round = !label && !children;
  const filled = tone === "sun" || tone === "accent";
  const container = filled
    ? m3.action
    : tone === "danger"
      ? m3.danger
      : round
        ? m3.paneRaised
        : "transparent";
  const ink = filled
    ? m3.onAction
    : tone === "danger"
      ? "#ffffff"
      : round
        ? m3.onPaneAccent
        : m3.onPane;
  return (
    <View
      style={[
        styles.clip,
        round ? styles.round : styles.pill,
        { backgroundColor: container },
        style,
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        android_ripple={{ color: "rgba(88, 69, 55, 0.16)" }}
        style={[styles.press, round ? null : styles.pillPress]}
        hitSlop={4}
      >
        {icon ? <SymbolView name={icon} size={20} tintColor={ink} /> : null}
        {label ? (
          <Text style={[styles.label, { color: ink }]}>{label}</Text>
        ) : null}
        {children}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  round: { width: 48, height: 48, borderRadius: 24 },
  pill: { minHeight: 52, borderRadius: shape.full },
  press: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  pillPress: { paddingHorizontal: 24 },
  label: { fontSize: 16, fontWeight: "600" },
});
