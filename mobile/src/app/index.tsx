import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "@/components/GlassButton";
import { t } from "@/lib/i18n";
import { useLocation } from "@/map/location";
import { MapView, type MapHandle } from "@/map/MapView";

/** Borochov junction to Givatayim park, as on the web's route screen. */
const EXAMPLE = { from: "32.0647,34.8074", to: "32.0776,34.8142" };

/**
 * Home: the map of shaded streets around you, full screen. The search and
 * the sheets come in the next step; for now a button opens an example
 * route.
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const location = useLocation();

  return (
    <View style={styles.screen}>
      <MapView ref={map} showsUser={location.status === "found"} />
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
        style={[styles.bottom, { bottom: insets.bottom + 16 }]}
        pointerEvents="box-none"
      >
        <GlassButton
          label={t.route.example}
          onPress={() => router.push({ pathname: "/route", params: EXAMPLE })}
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
