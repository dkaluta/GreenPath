import * as SplashScreen from "expo-splash-screen";
import { ROLL, ROLL_MS, rollFrames } from "@client/features/launch/roll";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
 * outline waits empty a moment, then the crown rolls in from off the screen
 * at the name's side, over the name, and settles into it; then the screen
 * fades into the map. About 3 s; under Reduce Motion the crown is simply
 * there.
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
  // It rolls in along its foot's line (@client/features/launch/roll).
  const fromLeft = DIRECTION === "rtl";
  const frames = useMemo(
    () => rollFrames((width / 2 + CROWN / 2) / CROWN + 0.75, fromLeft),
    [width, fromLeft],
  );

  const roll = useSharedValue(still ? 1 : 0);
  const fade = useSharedValue(1);

  useEffect(() => {
    const finish = () => {
      setDone(true);
      setLaunched();
    };
    roll.value = withDelay(
      ROLL.delayMs,
      withTiming(1, { duration: ROLL_MS, easing: Easing.linear }),
    );
    fade.value = withDelay(
      still ? 500 : ROLL.delayMs + ROLL_MS + 250,
      withTiming(
        0,
        { duration: 320, easing: Easing.out(Easing.quad) },
        (ok) => {
          if (ok) runOnJS(finish)();
        },
      ),
    );
  }, [roll, fade, still]);

  const crown = useAnimatedStyle(() => ({
    transform: [
      { translateX: CROWN * interpolate(roll.value, frames.t, frames.x) },
      { translateY: CROWN * interpolate(roll.value, frames.t, frames.y) },
      { rotate: `${interpolate(roll.value, frames.t, frames.rotate)}deg` },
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
