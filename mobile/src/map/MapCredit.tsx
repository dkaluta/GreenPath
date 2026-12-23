import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, type ViewStyle } from "react-native";
import { t } from "@/lib/i18n";
import { MAP_COLORS } from "./style";

/*
 * The map's (i), in the app's look, as on the web: the labels' brown "i"
 * on a small light circle. It opens MapLibre's own credits dialog, with
 * the map's credit ("© OpenMapTiles © OpenStreetMap contributors", the
 * style's ATTRIBUTION). MapLibre's native button is off: it cannot take
 * these colours, and tinting the map would tint the location dot too. The
 * rest of the credits are in the settings menu.
 */
export function MapCredit({
  onPress,
  style,
}: {
  onPress: () => void;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t.map.attribution}
      hitSlop={10}
      style={[styles.circle, style]}
    >
      <SymbolView
        name="info"
        size={12}
        weight="bold"
        tintColor={MAP_COLORS.label}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245, 245, 245, 0.8)",
  },
});
