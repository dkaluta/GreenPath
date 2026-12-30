import { useEffect, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { Text } from "@/theme/type";
import { markerColors } from "@client/features/map/colors";
import {
  BADGE_PX,
  iconNames,
  RING_SCALE,
  SELECTED_PX,
} from "@client/features/map/markerIcons";
import {
  PULSE_EVERY_MS,
  PULSE_MS,
  RING_TURN_MS,
  SELECT_GROW_MS,
} from "@client/features/map/treesToVerify";
import { MAP_COLORS } from "./style";
import { MARKER_IMAGES } from "./markerImages";

/*
 * Drawn over the map as views, not map layers: a tapped tree growing from
 * its light badge into the large yellow disc (Figma 723:6206), and the
 * distance left beside the location dot (723:6021).
 */

/**
 * A tapped tree to verify, growing into its yellow disc, `size` across: no
 * smaller than its crown.
 */
export function SelectedTree({ size }: { size: number }) {
  return (
    <GrowingBadge
      size={size}
      from={iconNames.badge(markerColors(MAP_COLORS))}
      to={iconNames.next}
    />
  );
}

/** A light badge (`from`) growing into a yellow disc (`to`), by image name. */
function GrowingBadge({
  from,
  to,
  size,
}: {
  from: string;
  to: string;
  size: number;
}) {
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(grow, {
      toValue: 1,
      duration: SELECT_GROW_MS,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: true,
    }).start();
  }, [grow]);
  const scale = grow.interpolate({
    inputRange: [0, 1],
    outputRange: [BADGE_PX / SELECTED_PX, 1],
  });
  return (
    <Animated.View
      style={{ width: size, height: size, transform: [{ scale }] }}
      pointerEvents="none"
    >
      <Animated.Image
        source={MARKER_IMAGES[from]}
        style={[
          StyleSheet.absoluteFill,
          { opacity: Animated.subtract(1, grow) },
        ]}
      />
      <Animated.Image
        source={MARKER_IMAGES[to]}
        style={[StyleSheet.absoluteFill, { opacity: grow }]}
      />
    </Animated.View>
  );
}

/**
 * Around the yellow tree, `size` across: its dashes, turning, and every
 * four seconds a glow from its edge to twice its width, as on the web. Only
 * rings, so the disc and the location dot under them stay clear.
 */
export function TreePulse({ size }: { size: number }) {
  const still = useReducedMotion();
  const [glow] = useState(() => new Animated.Value(0));
  const [turn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const loops = [
      Animated.loop(
        Animated.sequence([
          Animated.timing(glow, {
            toValue: 1,
            duration: PULSE_MS,
            easing: Easing.out(Easing.quad),
            // The glow's width is layout, which the native driver cannot move.
            useNativeDriver: false,
          }),
          Animated.delay(PULSE_EVERY_MS - PULSE_MS),
        ]),
      ),
      Animated.loop(
        Animated.timing(turn, {
          toValue: 1,
          duration: RING_TURN_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ),
    ];
    for (const loop of loops) loop.start();
    return () => {
      for (const loop of loops) loop.stop();
    };
  }, [glow, turn, still]);
  const between = (from: number, to: number) =>
    glow.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const across = between(size, size * 2);
  const ring = size * RING_SCALE;
  return (
    <View
      style={[styles.pulse, { width: size * 2, height: size * 2 }]}
      pointerEvents="none"
    >
      {still ? null : (
        <Animated.View
          style={{
            width: across,
            height: across,
            borderRadius: size,
            borderColor: MAP_COLORS.route,
            borderWidth: between(0, size / 2),
            opacity: between(0.6, 0),
          }}
        />
      )}
      <Animated.Image
        source={MARKER_IMAGES[iconNames.ring]}
        style={{
          position: "absolute",
          width: ring,
          height: ring,
          transform: [
            {
              rotate: turn.interpolate({
                inputRange: [0, 1],
                outputRange: ["0deg", "360deg"],
              }),
            },
          ],
        }}
      />
    </View>
  );
}

/** "עוד 820 מ׳", in a dark pill beside the location dot. */
export function UserLabel({ text }: { text: string }) {
  return (
    <View style={styles.label} pointerEvents="none">
      <Text style={styles.labelText}>{text}</Text>
    </View>
  );
}

const marker = MAP_COLORS;

const styles = StyleSheet.create({
  pulse: { alignItems: "center", justifyContent: "center" },
  label: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
    backgroundColor: marker.marker,
  },
  labelText: {
    color: marker["marker-ring"],
    fontSize: 10,
    fontWeight: "600",
  },
});
