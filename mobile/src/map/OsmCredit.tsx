import { Linking, Pressable, StyleSheet, type ViewStyle } from "react-native";
import { Text } from "@/theme/type";
import { MAP_COLORS } from "./style";

/*
 * The one credit left on the map itself: a small "© OpenStreetMap" in the
 * map's label brown on a light pill, linking to OpenStreetMap's copyright
 * page, as its licence asks to be seen on the map. The rest of the credits
 * are in the settings menu (MapControls). A name, so not translated.
 */

export const OSM_COPYRIGHT = "https://www.openstreetmap.org/copyright";

export function OsmCredit({ style }: { style?: ViewStyle }) {
  return (
    <Pressable
      onPress={() => void Linking.openURL(OSM_COPYRIGHT)}
      accessibilityRole="link"
      hitSlop={8}
      style={[styles.pill, style]}
    >
      <Text style={styles.text} maxFontSizeMultiplier={1.4}>
        © OpenStreetMap
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: "rgba(245, 245, 245, 0.7)",
  },
  text: { color: MAP_COLORS.label, fontSize: 10 },
});
