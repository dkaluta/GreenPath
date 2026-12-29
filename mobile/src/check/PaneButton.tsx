import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { paneColors } from "@/theme/colors";
import { Text } from "@/theme/type";

/*
 * The two buttons of the Figma's solid pages (the match, the thanks, the
 * level-up, the summary): the main one filled, brown with yellow words, and
 * the quiet one, only words with the Figma's ">" after them. They lie on
 * the page itself, so they are plain rather than glass.
 */

export function PaneButton({
  label,
  onPress,
  disabled = false,
  busy = false,
  color = paneColors.brown,
  ink = paneColors.sun,
  height = 52,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Waiting for the server: a spinner in place of the words. */
  busy?: boolean;
  color?: string;
  ink?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        styles.filled,
        { backgroundColor: color, minHeight: height },
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <Text style={[styles.filledText, { color: ink }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function QuietButton({
  label,
  onPress,
  disabled = false,
  busy = false,
  medium = false,
  ink = paneColors.ink,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  medium?: boolean;
  ink?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.quiet,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <Text
          style={[styles.quietText, { color: ink }, medium && styles.medium]}
        >
          {`${label} >`}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filled: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 11,
    borderCurve: "continuous",
  },
  filledText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "500",
    textAlign: "center",
  },
  quiet: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  quietText: { fontSize: 16, lineHeight: 20, textAlign: "center" },
  medium: { fontWeight: "500" },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.75 },
});
