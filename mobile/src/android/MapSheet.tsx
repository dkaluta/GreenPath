import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  PanResponder,
  StyleSheet,
  useWindowDimensions,
  View,
  type ColorValue,
} from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { shape } from "./m3";

/*
 * A Material 3 standard bottom sheet over the map: it stays up, leaves the
 * map usable above it, and stops at a few heights (detents). Dragged by
 * its handle or its body; a fling goes on to the next stop. Android's
 * stand-in for the SwiftUI sheets iOS presents (HomeSheet, RouteSheet).
 *
 * `presented` slides it in and out; `onDismiss` follows once it is down,
 * as SwiftUI's does, so the screens that wait for it work unchanged.
 */

const SPRING = { damping: 28, stiffness: 260, mass: 0.9 };
/** Past this speed (dp per ms), a release goes on to the next stop. */
const FLING = 0.6;

export function MapSheet({
  detents,
  index,
  onIndexChange,
  presented,
  onDismiss,
  onTopChange,
  color,
  handleColor,
  children,
}: {
  /** The sheet's heights, in dp from the bottom of the screen, low to high. */
  detents: number[];
  index: number;
  onIndexChange: (index: number) => void;
  presented: boolean;
  onDismiss?: () => void;
  /** The sheet's top edge, in dp from the top of the screen, as it moves. */
  onTopChange?: (y: number) => void;
  color: ColorValue;
  handleColor: ColorValue;
  children: ReactNode;
}) {
  const { height: screen } = useWindowDimensions();
  const height = useSharedValue(0);
  const target = detents[Math.min(index, detents.length - 1)];
  const latest = useRef({ detents, onIndexChange, onTopChange, screen });
  useEffect(() => {
    latest.current = { detents, onIndexChange, onTopChange, screen };
  });
  const shown = useRef(false);

  // In and out, and to a new stop when the screen picks one.
  useEffect(() => {
    if (presented) {
      shown.current = true;
      height.value = withSpring(target, SPRING);
      onTopChange?.(screen - target);
    } else if (shown.current) {
      shown.current = false;
      height.value = withTiming(0, { duration: 220 }, (done) => {
        if (done && onDismiss) runOnJS(onDismiss)();
      });
    }
    // onDismiss and onTopChange are read when they run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presented, target, screen]);

  // The drag. PanResponder's handlers run on touches, never while
  // rendering; the React Compiler's rules cannot tell, so they are off for
  // this one call.
  /* eslint-disable react-hooks/refs */
  const [pan] = useState(() => {
    const start = { height: 0 };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        start.height = height.value;
      },
      onPanResponderMove: (_, g) => {
        const {
          detents: stops,
          onTopChange: top,
          screen: full,
        } = latest.current;
        const next = Math.min(
          stops.at(-1)! + 24,
          Math.max(stops[0] - 24, start.height - g.dy),
        );
        height.value = next;
        top?.(full - next);
      },
      onPanResponderRelease: (_, g) => {
        const {
          detents: stops,
          onIndexChange: change,
          onTopChange: top,
          screen: full,
        } = latest.current;
        let to = nearest(stops, start.height - g.dy);
        if (Math.abs(g.vy) > FLING) {
          const from = nearest(stops, start.height);
          to = Math.max(
            0,
            Math.min(stops.length - 1, from + (g.vy < 0 ? 1 : -1)),
          );
        }
        height.value = withSpring(stops[to], SPRING);
        top?.(full - stops[to]);
        change(to);
      },
    });
  });
  /* eslint-enable react-hooks/refs */

  const style = useAnimatedStyle(() => ({ height: height.value }));

  return (
    <Animated.View
      style={[styles.sheet, { backgroundColor: color }, style]}
      {...pan.panHandlers}
    >
      <View style={styles.handleSlot} accessible={false}>
        <View style={[styles.handle, { backgroundColor: handleColor }]} />
      </View>
      {children}
    </Animated.View>
  );
}

function nearest(stops: number[], value: number) {
  let best = 0;
  stops.forEach((stop, i) => {
    if (Math.abs(stop - value) < Math.abs(stops[best] - value)) best = i;
  });
  return best;
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: shape.sheet,
    borderTopRightRadius: shape.sheet,
    overflow: "hidden",
    elevation: 4,
  },
  handleSlot: { height: 22, alignItems: "center", justifyContent: "center" },
  handle: { width: 32, height: 4, borderRadius: 2 },
});
