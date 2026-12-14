import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Art } from "@/art/TreeArt";
import { DIRECTION, t } from "@/lib/i18n";
import { useScheme } from "@/theme/colors";

/*
 * The launch, after the system's launch screen (app.json's
 * expo-splash-screen: the dashed crown on the yellow, or on the dark land).
 * As the Figma's animation (Ready for dev, 1058:668, "ספלאש פתיחה"): the
 * logo's crown flies in from beside the name, turning, and settles into its
 * outline; then the screen fades into the map. Under 1.5 s, as launch
 * screens should be; under Reduce Motion the crown is simply there.
 */

// Keep the system's launch screen until this one is drawn over it.
void SplashScreen.preventAutoHideAsync().catch(() => {});

/*
 * Whether the launch is over, for screens that present a system sheet
 * (home's): iOS draws a presented sheet above everything, this screen too.
 */
let launched = false;
const listeners = new Set<() => void>();
function setLaunched() {
  launched = true;
  for (const listener of listeners) listener();
}
export function useLaunched() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => launched,
  );
}

/** The crown's size, the same as app.json's imageWidth, so nothing jumps. */
const CROWN = 120;
const COLOURS = {
  light: { background: "#f2f59a", ink: "#584537" },
  dark: { background: "#3f4f3f", ink: "#a9c2a8" },
};

export function LaunchIntro() {
  const [done, setDone] = useState(false);
  const scheme = useScheme();
  const still = useReducedMotion();
  const { width } = useWindowDimensions();
  const colour = COLOURS[scheme];
  // The crown comes from the name's side: the end side, left in Hebrew.
  const from = (DIRECTION === "rtl" ? -1 : 1) * (CROWN + 40);

  const fly = useSharedValue(still ? 1 : 0);
  const fade = useSharedValue(1);

  useEffect(() => {
    const finish = () => {
      setDone(true);
      setLaunched();
    };
    fly.value = withSpring(1, { damping: 14, stiffness: 120, mass: 0.9 });
    fade.value = withDelay(
      still ? 500 : 1050,
      withTiming(
        0,
        { duration: 320, easing: Easing.out(Easing.quad) },
        (ok) => {
          if (ok) runOnJS(finish)();
        },
      ),
    );
  }, [fly, fade, still]);

  const crown = useAnimatedStyle(() => ({
    opacity: Math.min(1, fly.value * 3),
    transform: [
      { translateX: (1 - fly.value) * from },
      { translateY: (1 - fly.value) * -18 },
      { rotate: `${(1 - fly.value) * -28}deg` },
    ],
  }));
  const screen = useAnimatedStyle(() => ({ opacity: fade.value }));

  if (done) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.screen,
        { backgroundColor: colour.background },
        screen,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // Take the system's launch screen down once this one is drawn, so
      // nothing shows between them.
      onLayout={() =>
        requestAnimationFrame(
          () => void SplashScreen.hideAsync().catch(() => {}),
        )
      }
    >
      <View style={styles.crown}>
        <Art name="splash-crown-dashed" height={CROWN} color={colour.ink} />
        <Animated.View style={[StyleSheet.absoluteFill, crown]}>
          <Art name="splash-crown" height={CROWN} color={colour.ink} />
        </Animated.View>
      </View>
      {/* The name, at the crown's end side; `left` is the start side in
          right to left. */}
      <Animated.View
        entering={still ? undefined : FadeIn.duration(250)}
        style={[styles.name, { left: width / 2 + CROWN / 2 + 6 }]}
      >
        <Text style={[styles.nameText, { color: colour.ink }]}>
          {t.appName}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { alignItems: "center", justifyContent: "center", zIndex: 10 },
  crown: { width: CROWN, height: CROWN },
  // Wide enough for "GreenPath"; "המסלול הירוק" breaks in two, as the logo.
  name: { position: "absolute", maxWidth: 112 },
  nameText: {
    fontSize: 21,
    lineHeight: 22,
    fontWeight: "800",
    textAlign: "left",
  },
});
