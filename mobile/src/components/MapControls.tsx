import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import { SymbolView, type SFSymbol } from "expo-symbols";
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { t } from "@/lib/i18n";
import { colors } from "@/theme/colors";

/*
 * The map's own buttons, as Apple Maps has them: one vertical glass
 * capsule at the end side of the map, just above whatever sits at the
 * bottom. "My location" when the screen can move the map, and the map's
 * credits, which the OpenStreetMap and OpenMapTiles licences require to be
 * one tap away (MapLibre's own floating "i" is switched off in MapView).
 */

const glass = isLiquidGlassAvailable();

/** The credits for the map tiles and data. Names, so not translated. */
const CREDITS = "OpenFreeMap\n© OpenMapTiles\n© OpenStreetMap contributors";

export function showMapCredits() {
  Alert.alert(t.map.attribution, CREDITS, [
    {
      text: "OpenStreetMap",
      onPress: () =>
        void Linking.openURL("https://www.openstreetmap.org/copyright"),
    },
    { text: t.map.sheetClose, style: "cancel" },
  ]);
}

export function MapControls({
  onLocate,
  style,
}: {
  onLocate?: () => void;
  style?: ViewStyle;
}) {
  const buttons: { icon: SFSymbol; label: string; onPress: () => void }[] = [];
  if (onLocate) {
    buttons.push({
      icon: "location",
      label: t.map.myLocation,
      onPress: () => {
        void Haptics.selectionAsync();
        onLocate();
      },
    });
  }
  buttons.push({
    icon: "info.circle",
    label: t.map.attribution,
    onPress: showMapCredits,
  });

  return (
    <GlassView
      isInteractive
      style={[styles.capsule, !glass && styles.fallback, style]}
    >
      {buttons.map((button, i) => (
        <View key={button.icon}>
          {i > 0 ? <View style={styles.divider} /> : null}
          <Pressable
            onPress={button.onPress}
            accessibilityRole="button"
            accessibilityLabel={button.label}
            style={styles.button}
            hitSlop={2}
          >
            <SymbolView
              name={button.icon}
              size={21}
              tintColor={colors.label}
              weight="medium"
            />
          </Pressable>
        </View>
      ))}
    </GlassView>
  );
}

const styles = StyleSheet.create({
  capsule: { width: 48, borderRadius: 24, overflow: "hidden" },
  fallback: {
    backgroundColor: colors.background,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  button: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 10,
    backgroundColor: colors.separator,
  },
});
