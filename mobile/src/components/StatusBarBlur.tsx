import MaskedViewClass from "@react-native-masked-view/masked-view";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import type { ComponentType, ReactElement, ReactNode } from "react";
import { I18nManager, StyleSheet, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "@/theme/colors";

/*
 * A soft blur behind the status bar over a full-screen map, as Apple Maps
 * does: strongest at the edge and fading to the sharp map, so the time and
 * icons read over street names. A system material, washed with the map's
 * own land colour so the fade reads as the map softened rather than as
 * grey, masked by a gradient.
 *
 * The status bar is not always at the top: on the foldable iPhone Duo it
 * runs down a side, and the safe area there is on the left or right. The
 * blur follows whichever edge has the largest inset, and moves when the
 * posture changes (the insets update with the window).
 */

// The package's types predate React 19's class component types.
const MaskedView = MaskedViewClass as unknown as ComponentType<
  ViewProps & { maskElement: ReactElement; children?: ReactNode }
>;

/** How far past the safe area the blur fades out, in points. */
const FADE = 44;

export function StatusBarBlur() {
  const insets = useSafeAreaInsets();
  const { statusBar } = usePalette();
  const edge =
    Math.max(insets.left, insets.right) > insets.top
      ? insets.right >= insets.left
        ? "right"
        : "left"
      : "top";
  const inset = insets[edge];
  const size = inset + FADE;
  const vertical = edge === "top";
  // The insets are physical; React Native swaps left and right in styles
  // when the layout is right to left, so swap back.
  const styleEdge =
    edge === "top"
      ? "top"
      : (edge === "right") !== I18nManager.isRTL
        ? "right"
        : "left";
  const from = edge === "left" ? 0 : 1;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.bar,
        vertical
          ? { top: 0, left: 0, right: 0, height: size }
          : { top: 0, bottom: 0, width: size, [styleEdge]: 0 },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={
          <LinearGradient
            style={StyleSheet.absoluteFill}
            colors={["#000", "#000", "rgba(0,0,0,0)"]}
            locations={[0, inset / size, 1]}
            start={vertical ? { x: 0, y: 0 } : { x: from, y: 0 }}
            end={vertical ? { x: 0, y: 1 } : { x: 1 - from, y: 0 }}
          />
        }
      >
        <BlurView
          style={StyleSheet.absoluteFill}
          tint="systemChromeMaterial"
          intensity={80}
        />
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: statusBar }]}
        />
      </MaskedView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute" },
});
