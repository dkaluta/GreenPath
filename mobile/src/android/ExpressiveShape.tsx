import { Box, Host } from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  fillMaxSize,
  Shapes,
} from "@expo/ui/jetpack-compose/modifiers";
import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type ColorValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";

/*
 * Material 3 Expressive's shape library (the Figma's cookie FABs, the
 * nine-sided avatar, the sunny tree badge), drawn by Jetpack Compose
 * through @expo/ui, with React Native content on top. A press goes to
 * React Native's Pressable over the shape, with the platform's ripple.
 */

export type ExpressiveShapeName = keyof typeof Shapes.Material;

export function ExpressiveShape({
  shape,
  size,
  color,
  children,
  onPress,
  onLongPress,
  accessibilityLabel,
  rippleColor = "rgba(255, 255, 255, 0.24)",
  style,
}: {
  shape: ExpressiveShapeName;
  /** The side of the square the shape fills, in dp. */
  size: number;
  color: ColorValue;
  children?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  rippleColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const content = (
    <>
      <Host style={StyleSheet.absoluteFill} pointerEvents="none">
        <Box
          modifiers={[
            fillMaxSize(),
            clip(Shapes.Material[shape]),
            background(color),
          ]}
        />
      </Host>
      <View style={styles.content} pointerEvents="none">
        {children}
      </View>
    </>
  );
  const box = [{ width: size, height: size }, style];
  if (!onPress) {
    return (
      <View
        style={box}
        accessible={!!accessibilityLabel}
        accessibilityLabel={accessibilityLabel}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={1200}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      android_ripple={{
        color: rippleColor,
        borderless: true,
        radius: size / 2,
      }}
      style={box}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});
