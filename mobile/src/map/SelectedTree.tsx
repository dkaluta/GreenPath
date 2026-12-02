import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { markerColors } from "@client/features/map/colors";
import {
  BADGE_PX,
  iconNames,
  SELECTED_PX,
  type Stamp,
} from "@client/features/map/markerIcons";
import { SELECT_GROW_MS } from "@client/features/map/treesToVerify";
import { MAP_COLORS } from "./style";
import { MARKER_IMAGES } from "./markerImages";

/*
 * Drawn over the map as views, not map layers: a tapped tree growing from
 * its light badge into the large yellow disc (Figma 723:6206), and the
 * distance left beside the location dot (723:6021).
 */

/** A tapped tree to verify, growing into its yellow disc. */
export function SelectedTree({
  stamp,
  scheme,
}: {
  stamp: Stamp;
  scheme: "light" | "dark";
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
  const colors = markerColors(MAP_COLORS[scheme]);
  const scale = grow.interpolate({
    inputRange: [0, 1],
    outputRange: [BADGE_PX / SELECTED_PX, 1],
  });
  return (
    <Animated.View
      style={[styles.disc, { transform: [{ scale }] }]}
      pointerEvents="none"
    >
      <Animated.Image
        source={MARKER_IMAGES[iconNames.badge(stamp, colors)]}
        style={[
          StyleSheet.absoluteFill,
          { opacity: Animated.subtract(1, grow) },
        ]}
      />
      <Animated.Image
        source={MARKER_IMAGES[iconNames.next(stamp)]}
        style={[StyleSheet.absoluteFill, { opacity: grow }]}
      />
    </Animated.View>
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

const marker = MAP_COLORS.light;

const styles = StyleSheet.create({
  disc: { width: SELECTED_PX, height: SELECTED_PX },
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
