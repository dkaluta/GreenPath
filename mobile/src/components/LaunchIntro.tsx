import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "@/theme/type";
import Animated, {
  Easing,
  FadeIn,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { Art } from "@/art/TreeArt";
import { DIRECTION, t } from "@/lib/i18n";
import { useScheme } from "@/theme/colors";

/*
 * The launch, after the system's launch screen (app.json's
 * expo-splash-screen: the dashed crown on the yellow, or on the dark land).
 * As the Figma's animation (Ready for dev, 1058:668, "ספלאש פתיחה"): the
 * outline waits empty a moment, then the crown comes in from off the screen
 * at the name's side, tumbling over the name, and settles into it with a
 * wobble; then the screen fades into the map. About 2 s; under Reduce
 * Motion the crown is simply there.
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
  // From off the screen at the name's side: the end side, left in Hebrew.
  const side = DIRECTION === "rtl" ? -1 : 1;
  const from = side * width;
  const turn = side * 40;

  const fly = useSharedValue(still ? 1 : 0);
  const fade = useSharedValue(1);

  useEffect(() => {
    const finish = () => {
      setDone(true);
      setLaunched();
    };
    fly.value = withDelay(
      450,
      withTiming(1, {
        duration: 1000,
        easing: Easing.bezier(0.33, 0.1, 0.25, 1),
      }),
    );
    fade.value = withDelay(
      still ? 500 : 1850,
      withTiming(
        0,
        { duration: 320, easing: Easing.out(Easing.quad) },
        (ok) => {
          if (ok) runOnJS(finish)();
        },
      ),
    );
  }, [fly, fade, still]);

  // The web's keyframes (client/features/launch): a tumble and a wobble.
  const STOPS = [0, 0.4, 0.72, 0.86, 1];
  const crown = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          from * interpolate(fly.value, STOPS, [1, 0.35, -0.025, 0.008, 0]),
      },
      { translateY: interpolate(fly.value, STOPS, [-8, -20, 1, 0, 0]) },
      {
        rotate: `${turn * interpolate(fly.value, STOPS, [1, -0.4, 0.2, -0.08, 0])}deg`,
      },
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
  // Above the name: the crown flies over it.
  crown: { width: CROWN, height: CROWN, zIndex: 1 },
  // Wide enough for "GreenPath"; "המסלול הירוק" breaks in two, as the logo.
  name: { position: "absolute", maxWidth: 112 },
  nameText: {
    fontSize: 21,
    lineHeight: 22,
    fontWeight: "800",
    textAlign: "left",
  },
});
