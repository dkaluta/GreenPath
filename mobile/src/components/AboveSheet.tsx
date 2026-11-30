import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";

/*
 * Map buttons that ride on a sheet's top edge, as in Apple Maps: they move
 * with the sheet while it is dragged, not once it settles, and fade out as
 * it nears the top. The sheet reports its top edge (`onTopChange`) on every
 * frame of the drag; Reanimated draws it on the UI thread, with no render.
 */

/** Further than a drag moves the sheet in one frame, in points. */
const JUMP = 24;
/** Close to the sheet's own settling animation. */
const SHEET_SPRING = { duration: 450, dampingRatio: 1 };

/** The sheet's top edge, in points from the top of the screen. */
export function useSheetTop(lowHeight: number) {
  const { height } = useWindowDimensions();
  const top = useSharedValue(height - lowHeight);
  const onTopChange = (y: number) => {
    // A drag reports each frame, a few points apart: follow the finger.
    // Once released, iOS reports only where the sheet will settle and
    // animates it there; glide along with it rather than jump.
    top.value =
      Math.abs(y - top.value) > JUMP ? withSpring(y, SHEET_SPRING) : y;
  };
  return { top, onTopChange };
}

/**
 * A screen-sized layer whose bottom is the sheet's top edge; place the
 * buttons in it with `position: "absolute"` and `bottom`.
 */
export function AboveSheet({
  top,
  interactive,
  children,
}: {
  top: SharedValue<number>;
  /** False once the sheet is high and the buttons are faded out. */
  interactive: boolean;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const follow = useAnimatedStyle(() => ({
    // Whole at the half-height stop, gone a little past it, as in Apple
    // Maps.
    opacity: interpolate(
      top.value,
      [height * 0.38, height * 0.46],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [{ translateY: top.value - height }],
  }));
  return (
    <Animated.View
      pointerEvents={interactive ? "box-none" : "none"}
      style={[styles.layer, { height }, follow]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute", top: 0, left: 0, right: 0 },
});
