import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "@/components/GlassButton";
import { t } from "@/lib/i18n";
import { useLocation } from "@/map/location";
import { StatusBarBlur } from "@/components/StatusBarBlur";
import { MapView, type MapHandle } from "@/map/MapView";

/**
 * Home (wireframe 100:36): the map of shaded streets around you, full
 * screen, with your location. Search is the tab bar's search tab; the
 * button at the bottom sets up a free walk.
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const location = useLocation();

  return (
    <View style={styles.screen}>
      <MapView ref={map} showsUser={location.status === "found"} />
      <StatusBarBlur />
      <View
        style={[styles.controls, { top: insets.top + 8 }]}
        pointerEvents="box-none"
      >
        <GlassButton
          icon="location.fill"
          accessibilityLabel={t.map.myLocation}
          onPress={() => {
            if (location.status === "found")
              map.current?.flyTo([location.point.lng, location.point.lat]);
          }}
        />
      </View>
      <View
        style={[styles.bottom, { bottom: insets.bottom + 72 }]}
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
  controls: { position: "absolute", right: 16, gap: 12 },
  bottom: { position: "absolute", left: 16, right: 16, alignItems: "center" },
});
