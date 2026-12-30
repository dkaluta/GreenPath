import { readRecents } from "@client/features/places/recents";
import { placeName } from "@client/features/places/search";
import { rankFor } from "@client/features/collection/progress";
import * as Haptics from "expo-haptics";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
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
import { useShownCollection } from "@/lib/collection";
import { LANG, t } from "@/lib/i18n";
import { sideInsets } from "@/lib/insets";
import { pointParam } from "@/lib/params";
import { useTakeView } from "@/map/handoff";
import { lastPoint } from "@/map/lastView";
import { useLocation } from "@/map/location";
import { MapView, type MapHandle } from "@/map/MapView";
import { MapCredit } from "@/map/MapCredit";
import { colors, palette } from "@/theme/colors";
import { useTreesToVerify } from "@/map/useTreesToVerify";
import {
  tilesForView,
  VERIFY_MIN_ZOOM,
} from "@client/features/map/treesToVerify";

/**
 * Home (wireframe 100:36), laid out like Apple Maps' home: the map full
 * screen, the search sheet at the bottom (HomeSheet), the walker for a
 * free walk where Apple Maps has Look Around (at the start side), and the
 * address and location capsule at the end side; both mirror in Hebrew and
 * Arabic, as Apple Maps does. The map's credits are in the
 * capsule's settings menu.
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const sides = sideInsets(insets);
  const map = useRef<MapHandle>(null);
  // Back from the routes: the map shows what theirs did (handoff.ts).
  useTakeView((bounds) => map.current?.showBounds(bounds));
  const location = useLocation();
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
  const verify = useMemo(
    () => ({
      trees: verifyTrees,
      cluster: true,
      onSelect: (tree: { id: string }) =>
        router.push({ pathname: "/check", params: { tree: tree.id } }),
    }),
    [verifyTrees],
  );
  // Demo mode (shared/demo.ts): greenpath://?demo=1 or ?demo=0, or holding
  // the "report a tree" button.
  const demo = useDemoMode();
  const { demo: demoLink, open } = useLocalSearchParams<{
    demo?: string;
    /** "garden": opened from over this screen (check/ClassLevelUp.tsx). */
    open?: string;
  }>();
  useEffect(() => {
    if (typeof demoLink !== "string") return;
    const wanted = demoParam(`?demo=${demoLink}`);
    if (wanted !== null) setDemoMode(wanted);
    router.setParams({ demo: undefined });
  }, [demoLink]);
  const collection = useShownCollection();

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
  // The sheet has to be up to be taken down, which is what opens the garden.
  const presented = focused && settled && launched;
  useEffect(() => {
    if (open !== "garden" || !presented) return;
    const timer = setTimeout(() => {
      router.setParams({ open: undefined });
      setLeaving({ to: "collection" });
    });
    return () => clearTimeout(timer);
  }, [open, presented]);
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
        // The (i) is above the free walk pill instead, clear of the sheet.
        credit={false}
        padding={{ bottom: sheetHeight }}
        // As in Apple Maps: with the sheet at half height the map slides up
        // to keep its middle in view, and goes no further under a full one.
        // On iOS only; Android's map stays as it was.
        raise={
          Platform.OS === "ios"
            ? (Math.min(sheetHeight + insets.bottom, height / 2) - insets.top) /
              2
            : 0
        }
        onWalkTo={(point, name) =>
          leave({ to: "point", point: { lat: point[1], lng: point[0] }, name })
        }
        onViewChange={setView}
        verify={verify}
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
            tintColor={palette.sky}
            solidColor={palette.skySolid}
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
        {/* The map's (i), above the pill (MapCredit). */}
        <MapCredit
          onPress={() => map.current?.showCredits()}
          style={{
            position: "absolute",
            bottom: 14 + 44 + 8,
            left: 16 + sides.left,
          }}
        />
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
            // Over the capsule: the address menu and my location.
            bottom: 14 + MAP_CONTROLS_HEIGHT + 12,
            right: 16 + sides.right,
          }}
        />
        <MapControls
          style={{ position: "absolute", bottom: 14, right: 16 + sides.right }}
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
        presented={presented && !leaving}
        rank={collection.data ? rankFor(collection.data.points) : null}
        point={found ?? roughPoint}
        recents={recents}
        onLeave={leave}
        sheet={sheetTop}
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
