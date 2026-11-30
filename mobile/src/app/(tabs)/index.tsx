import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "@/components/GlassButton";
import { MapControls } from "@/components/MapControls";
import { t } from "@/lib/i18n";
import { physicalRight, sideInsets } from "@/lib/insets";
import { useLocation } from "@/map/location";
import { StatusBarBlur } from "@/components/StatusBarBlur";
import { MapView, type MapHandle } from "@/map/MapView";

/**
 * The floating tab bar's height above the safe area. The bar floats over
 * this screen's content, so the buttons sit above it.
 */
const TAB_BAR = 62;

/**
 * Home (wireframe 100:36): the map of shaded streets around you, full
 * screen, with your location. Search is the tab bar's search tab; the
 * button at the bottom sets up a free walk.
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const sides = sideInsets(insets);
  // On the iPhone Duo the bars run down a side, and the tab bar with them.
  const sideBars = Math.max(insets.left, insets.right) > insets.top;
  const pillBottom = insets.bottom + (sideBars ? 0 : TAB_BAR) + 10;
  const map = useRef<MapHandle>(null);
  const location = useLocation();

  return (
    <View style={styles.screen}>
      <MapView ref={map} showsUser={location.status === "found"} />
      <StatusBarBlur />
      <MapControls
        style={{
          position: "absolute",
          bottom: pillBottom + 48 + 12,
          ...physicalRight(insets, 16),
        }}
        onLocate={() => {
          if (location.status === "found")
            map.current?.flyTo([location.point.lng, location.point.lat]);
        }}
      />
      <View
        style={[
          styles.bottom,
          {
            bottom: pillBottom,
            left: 16 + sides.left,
            right: 16 + sides.right,
          },
        ]}
        pointerEvents="box-none"
      >
        <GlassButton
          icon="figure.walk"
          label={t.home.freeWalkPill}
          onPress={() => {
            void Haptics.selectionAsync();
            router.push("/walk");
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bottom: { position: "absolute", left: 16, right: 16, alignItems: "center" },
});
