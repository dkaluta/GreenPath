import MaskedViewClass from "@react-native-masked-view/masked-view";
import type { ComponentType, ReactElement, ReactNode } from "react";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/*
 * A soft blur behind the status bar over a full-screen map, as Apple Maps
 * does: strongest at the very top and fading to the sharp map below it, so
 * the time and icons read over street names. A system material (it follows
 * light and dark), masked by a vertical gradient.
 */
// The package's types predate React 19's class component types.
const MaskedView = MaskedViewClass as unknown as ComponentType<
  ViewProps & { maskElement: ReactElement; children?: ReactNode }
>;

export function StatusBarBlur() {
  const insets = useSafeAreaInsets();
  const height = insets.top + 44;
  return (
    <View
      pointerEvents="none"
      style={[styles.bar, { height }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={
          <LinearGradient
            style={StyleSheet.absoluteFill}
            colors={["#000", "#000", "rgba(0,0,0,0)"]}
            locations={[0, insets.top / height, 1]}
          />
        }
      >
        <BlurView
          style={StyleSheet.absoluteFill}
          tint="systemChromeMaterial"
          intensity={80}
        />
      </MaskedView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", top: 0, left: 0, right: 0 },
});
