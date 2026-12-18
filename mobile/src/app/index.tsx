import { readRecents } from "@client/pages/home/recents";
import { placeName } from "@client/features/places/search";
import { rankFor } from "@client/features/collection/progress";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "@/theme/type";
import { SymbolView } from "expo-symbols";
import { BrandGlass } from "@/components/Brand";
import {
  demoParam,
  setDemoMode,
  toggleDemoMode,
  useDemoMode,
} from "@client/features/demo/mode";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  HOME_SHEET_LOW,
  HomeSheet,
  type HomeExit,
} from "@/components/HomeSheet";
import { AboveSheet, useSheetTop } from "@/components/AboveSheet";
import {
  MAP_CONTROLS_HEIGHT,
  MapControls,
  RoundMapButton,
} from "@/components/MapControls";
import { useLaunched } from "@/components/LaunchIntro";
import { getCollection } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LANG, t } from "@/lib/i18n";
import { sideInsets } from "@/lib/insets";
import { pointParam } from "@/lib/params";
import { startFilters, type MapFilters } from "@client/features/map/defaults";
import { useTakeView } from "@/map/handoff";
import { lastPoint } from "@/map/lastView";
import { useLocation } from "@/map/location";
import { MapView, type MapHandle } from "@/map/MapView";
import { colors, palette } from "@/theme/colors";
import { useWeatherNow } from "@/lib/weather";
import { useStoryMarks } from "@/map/useStoryMarks";
import { useTreesToVerify } from "@/map/useTreesToVerify";
import {
  tilesForView,
  VERIFY_MIN_ZOOM,
} from "@client/features/map/treesToVerify";

/**
 * Home (wireframe 100:36), laid out like Apple Maps' home: the map full
 * screen, the search sheet at the bottom (HomeSheet), the walker for a
 * free walk where Apple Maps has Look Around (at the start side), and the
 * map and location capsule at the end side; both mirror in Hebrew and
 * Arabic, as Apple Maps does. The map's credits end the search sheet.
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const sides = sideInsets(insets);
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const map = useRef<MapHandle>(null);
  // Back from the routes: the map shows what theirs did (handoff.ts).
  useTakeView((bounds) => map.current?.showBounds(bounds));
  const location = useLocation();
  // Trees, parks, fountains and benches, from the map menu; all on to begin
  // with.
  const [filters, setFilters] = useState<MapFilters>(startFilters);
  // The trees waiting to be verified in view, close enough in (frame 4):
  // pills where they crowd, a stamp each once apart; one tapped opens the
  // verification on it.
  const [view, setView] = useState<{
    bounds: [number, number, number, number];
    zoom: number;
  } | null>(null);
  const tiles = useMemo(
    () =>
      view && view.zoom >= VERIFY_MIN_ZOOM ? tilesForView(view.bounds) : [],
    [view],
  );
  const verifyTrees = useTreesToVerify(tiles);
  // A small mark on trees that have notes (tree stories).
  const storyMarks = useStoryMarks(tiles);
  const verify = useMemo(
    () => ({
      trees: verifyTrees,
      cluster: true,
      onSelect: (tree: { id: string }) =>
        router.push({ pathname: "/contribute", params: { tree: tree.id } }),
    }),
    [verifyTrees],
  );
  const { session } = useAuth();
  // Demo mode (shared/demo.ts): greenpath://?demo=1 or ?demo=0, or holding
  // the "report a tree" button.
  const demo = useDemoMode();
  const { demo: demoLink } = useLocalSearchParams<{ demo?: string }>();
  useEffect(() => {
    if (typeof demoLink !== "string") return;
    const wanted = demoParam(`?demo=${demoLink}`);
    if (wanted !== null) setDemoMode(wanted);
    router.setParams({ demo: undefined });
  }, [demoLink]);
  const collection = useQuery({
    queryKey: ["collection", session?.user.id],
    queryFn: ({ signal }) => getCollection(signal),
    enabled: session !== null,
  });

  // Without permission the map opens roughly where the IP address is, the
  // first time; after that it opens where the person last was (lastView).
  // The exact location waits for the "my location" button.
  const [knewWhere] = useState(() => lastPoint() !== null);
  const roughPoint = location.status === "approximate" ? location.point : null;
  useEffect(() => {
    if (roughPoint && !knewWhere)
      map.current?.flyTo([roughPoint.lng, roughPoint.lat], 13);
  }, [roughPoint, knewWhere]);
  // The button was pressed before the exact location arrived: fly there then.
  const flyWhenFound = useRef(false);
  const found = location.status === "found" ? location.point : null;
  // The same query as the home sheet's greeting: asked once, for both.
  const weather = useWeatherNow(found ?? roughPoint);
  useEffect(() => {
    if (found && flyWhenFound.current) {
      flyWhenFound.current = false;
      map.current?.flyTo([found.lng, found.lat]);
    }
  }, [found]);

  // The sheet is shown once this screen is in front, and taken down before
  // any other screen opens (iOS opens none under a sheet).
  const focused = useIsFocused();
  const launched = useLaunched();
  const [settled, setSettled] = useState(false);
  const [leaving, setLeaving] = useState<HomeExit | null>(null);
  useEffect(() => {
    if (!focused) return;
    const timer = setTimeout(() => setSettled(true), 350);
    return () => {
      clearTimeout(timer);
      setSettled(false);
      setLeaving(null);
    };
  }, [focused]);
  const [sheetHeight, setSheetHeight] = useState(HOME_SHEET_LOW);
  const sheetTop = useSheetTop(HOME_SHEET_LOW);
  // Recents change on the search screen; read them each time home shows.
  const recents = focused && settled ? readRecents() : [];

  const leave = (exit: HomeExit) => {
    void Haptics.selectionAsync();
    setLeaving(exit);
  };
  const go = (exit: HomeExit) => {
    switch (exit.to) {
      case "search":
        return router.push("/search");
      case "collection":
        return router.push("/collection");
      case "walk":
        return router.push("/walk");
      case "contribute":
        return router.push("/contribute");
      case "place":
        return router.push({
          pathname: "/route",
          params: {
            to: pointParam(exit.place),
            name: placeName(exit.place, LANG),
          },
        });
      case "point":
        return router.push({
          pathname: "/route",
          params: { to: pointParam(exit.point), name: exit.name },
        });
    }
  };

  return (
    <View style={styles.screen}>
      <MapView
        ref={map}
        showsUser={location.status === "found"}
        filters={filters}
        padding={{ bottom: sheetHeight }}
        onWalkTo={(point, name) =>
          leave({ to: "point", point: { lat: point[1], lng: point[0] }, name })
        }
        onViewChange={setView}
        verify={verify}
        markers={storyMarks}
        weather={weather}
      />
      {demo ? (
        <View
          pointerEvents="none"
          style={[styles.demo, { top: insets.top + 2 }]}
          accessibilityRole="text"
        >
          <Text style={styles.demoText}>{t.map.tree.demo}</Text>
        </View>
      ) : null}

      <AboveSheet top={sheetTop.top} interactive={sheetHeight < height * 0.6}>
        {/* Free walk: the Figma's sky blue pill (Ready for dev 1058:973),
            as a sky-tinted glass capsule over the map. */}
        <Pressable
          accessibilityRole="button"
          onPress={() => leave({ to: "walk" })}
          style={{ position: "absolute", bottom: 14, left: 16 + sides.left }}
        >
          <BrandGlass
            isInteractive
            tone="light"
            tintColor={palette.light.sky}
            solidColor={palette[scheme].skySolid}
            style={styles.pill}
          >
            <Text style={styles.pillText}>{t.home.freeWalkPill}</Text>
            <SymbolView
              name="chevron.forward"
              size={13}
              weight="semibold"
              tintColor={colors.tint}
            />
          </BrandGlass>
        </Pressable>
        {/* Report a tree: above "my location", at the end side. */}
        <RoundMapButton
          icon="tree"
          label={t.contribute.button}
          size={52}
          onPress={() => leave({ to: "contribute" })}
          onLongPress={() => {
            void Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success,
            );
            toggleDemoMode();
          }}
          style={{
            position: "absolute",
            // Over the capsule: map menu, 2D/3D and my location.
            bottom: 14 + MAP_CONTROLS_HEIGHT + 12,
            right: 16 + sides.right,
          }}
        />
        <MapControls
          style={{ position: "absolute", bottom: 14, right: 16 + sides.right }}
          filters={filters}
          onToggleFilter={(filter) =>
            setFilters((now) => ({ ...now, [filter]: !now[filter] }))
          }
          onLocate={() => {
            if (location.status === "found")
              map.current?.flyTo([location.point.lng, location.point.lat]);
            else {
              flyWhenFound.current = true;
              location.request();
            }
          }}
        />
      </AboveSheet>

      <HomeSheet
        presented={focused && settled && !leaving && launched}
        rank={collection.data ? rankFor(collection.data.trees_verified) : null}
        point={found ?? roughPoint}
        recents={recents}
        onLeave={leave}
        onTopChange={sheetTop.onTopChange}
        onDismiss={() => {
          if (leaving) go(leaving);
        }}
        onDetentChange={(detent) =>
          setSheetHeight(
            typeof detent === "object" && "height" in detent
              ? detent.height
              : detent === "large"
                ? height * 0.9
                : height / 2,
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
  },
  pillText: { color: colors.tint, fontSize: 16, fontWeight: "600" },
  demo: {
    position: "absolute",
    alignSelf: "center",
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: colors.sun,
  },
  demoText: { color: "#584533", fontSize: 12, fontWeight: "700" },
});
