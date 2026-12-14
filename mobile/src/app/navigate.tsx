import type { Route, RouteRequest } from "@shared/schemas/route";
import { directions, type Step } from "@client/features/routes/directions";
import { verifyTreeFrom } from "@client/features/map/treesToVerify";
import { rerouteRequest } from "@client/features/routes/navigation";
import { stampFor } from "@client/features/map/markerIcons";
import {
  measureLine,
  OFF_ROUTE_M,
  ON_ROUTE,
  progressAlong,
  routeAhead,
  snapToLine,
  trackOffRoute,
  walkedPart,
  type OffRoute,
  type Snap,
} from "@client/features/routes/progress";
import { useQuery } from "@tanstack/react-query";
import * as Location from "expo-location";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import { router, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Text } from "@/theme/type";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandGlass, TreeBadge } from "@/components/Brand";
import { GlassButton } from "@/components/GlassButton";
import { MapControls } from "@/components/MapControls";
import { StatusBarBlur } from "@/components/StatusBarBlur";
import { getRoutes } from "@/lib/api";
import { DIRECTION, fill, t } from "@/lib/i18n";
import { sideInsets } from "@/lib/insets";
import { words } from "@/lib/words";
import { useLocation } from "@/map/location";
import {
  MapView,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "@/map/MapView";
import { takeHandOff, type WalkState } from "@/navigation/handoff";
import { turnSymbol } from "@/navigation/symbols";
import { useTreePrompts } from "@/navigation/useTreePrompts";
import { useWalkActivity } from "@/navigation/useWalkActivity";
import { WalkPanel } from "@/navigation/WalkPanel";
import { colors, radii } from "@/theme/colors";

/**
 * Wireframe 100:141, navigation: turn by turn along the route chosen on
 * /route, from where the person is. The steps, the snapping to the line,
 * leaving the route and the new route from here are the web's
 * (client/features/routes/directions.ts, progress.ts, navigation.ts), so
 * both apps guide the same way.
 *
 * Navigation only ever starts from the person's own location: a route
 * planned from somewhere else is swapped, on the first fix, for a route
 * from here to the same place (or a loop of the same length).
 */
/** A tree this close ahead, in metres, is being passed: not the next one. */
const PASSED_M = 5;

export default function NavigateScreen() {
  const [state, setState] = useState<WalkState | null>(takeHandOff);
  const [generation, setGeneration] = useState(0);

  if (!state) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={styles.body}>{t.screens.navigate.noRoute}</Text>
        <GlassButton
          label={t.actions.backToMap}
          onPress={() => router.dismissAll()}
        />
      </View>
    );
  }
  return (
    <Navigation
      key={generation}
      state={state}
      onNewRoute={(next) => {
        setState(next);
        setGeneration((n) => n + 1);
      }}
    />
  );
}

/** A tap of the phone this close to each turn. */
const BUZZ_M = 20;

function Navigation({
  state,
  onNewRoute,
}: {
  state: WalkState;
  onNewRoute: (state: WalkState) => void;
}) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const sides = sideInsets(insets);
  const [panelHeight, setPanelHeight] = useState(120);
  const { route } = state;
  const steps = useMemo(() => directions(route), [route]);
  const line = useMemo(() => measureLine(route.geometry.coordinates), [route]);
  const here = useLocation(true, Location.Accuracy.BestForNavigation, true);

  // Each fix moves the person along the line; kept with the fix it came
  // from and updated while rendering, as on the web.
  // A new route from here: asked for when off the route, and at once when
  // the first fix shows the route starts somewhere else.
  const [reroute, setReroute] = useState<RouteRequest | null>(null);

  const [tracked, setTracked] = useState<{
    timestamp: number | null;
    snap: Snap | null;
    off: OffRoute;
  }>({ timestamp: null, snap: null, off: ON_ROUTE });
  if (here.status === "found" && here.timestamp !== tracked.timestamp) {
    const position: LngLat = [here.point.lng, here.point.lat];
    const snap = snapToLine(line, position, tracked.snap?.along ?? 0);
    if (tracked.timestamp === null && snap.distance > OFF_ROUTE_M) {
      setReroute(rerouteRequest(state, here.point, line.total));
    }
    setTracked({
      timestamp: here.timestamp,
      snap,
      off: trackOffRoute(
        tracked.off,
        snap.distance,
        here.accuracy,
        here.timestamp,
      ),
    });
  }
  const { snap, off } = tracked;
  const progress = progressAlong(line, steps, snap?.along ?? 0);
  const step = steps[progress.current];
  const next = progress.next === null ? null : steps[progress.next];
  const ahead = useMemo(
    () => (snap ? routeAhead(route, line, snap) : null),
    [route, line, snap],
  );

  // What is left is yellow, what is walked dotted (Figma 723:5958).
  const lines = useMemo<MapLine[]>(() => {
    if (!snap || !ahead)
      return [
        { id: "route", coordinates: route.geometry.coordinates, kind: "route" },
      ];
    return [
      { id: "walked", coordinates: walkedPart(line, snap), kind: "walked" },
      {
        id: "route",
        coordinates: ahead.route.geometry.coordinates,
        kind: "route",
      },
    ];
  }, [route, line, snap, ahead]);
  const markers = useMemo<MapMarker[]>(() => {
    const coords = route.geometry.coordinates;
    const start: MapMarker = {
      id: "start",
      position: coords[0],
      kind: "start",
    };
    return route.kind === "loop"
      ? [start]
      : [
          start,
          { id: "destination", position: coords.at(-1)!, kind: "destination" },
        ];
  }, [route]);

  useBuzzAtTurns(progress.current, step, progress.toStep, progress.arrived);

  const found = useQuery({
    queryKey: ["reroute", reroute],
    queryFn: ({ signal }) => getRoutes(reroute!, signal),
    enabled: reroute !== null,
  });
  useEffect(() => {
    const routes = found.data?.routes;
    if (!routes || !reroute) return;
    // מסלול הגילוי is the last loop; any other, the same kind as before.
    const same: Route =
      (state.discovery && reroute.kind === "free"
        ? routes.at(-1)
        : routes.find((r) => r.kind === route.kind)) ?? routes[0];
    onNewRoute({
      route: same,
      request: reroute.kind === "destination" ? reroute : state.request,
      discovery: state.discovery,
    });
  }, [
    found.data,
    reroute,
    route.kind,
    state.request,
    state.discovery,
    onNewRoute,
  ]);

  const remaining = ahead?.length ?? line.total;
  const seconds =
    route.distance_m > 0
      ? (route.duration_s * remaining) / route.distance_m
      : 0;

  const instruction =
    step.kind === "arrive" && !progress.arrived
      ? t.screens.navigate.ahead[step.loop ? "start" : "destination"]
      : words.formatStep(step);

  const countdown =
    progress.arrived || progress.toStep < 5
      ? ""
      : fill(t.screens.navigate.inDistance, {
          distance: words.formatDistance(progress.toStep),
        });
  const detail = `${words.formatDistance(remaining)} · ${words.formatShade(ahead?.shade ?? route.shade)}`;

  // A tree to photograph just ahead: often on מסלול הגילוי, rarely
  // otherwise, never off the route or at a corner.
  const trees = useTreePrompts({
    route,
    line,
    along:
      snap && here.status === "found" && !off.off && !progress.arrived
        ? snap.along
        : null,
    now: tracked.timestamp ?? 0,
    discovery: state.discovery ?? false,
  });
  const prompt = trees.prompt;
  // The trees to verify on the way: a stamp each, the next one ahead (the
  // one prompted for, else the first not yet passed) large and yellow.
  const walkedTo = snap?.along ?? 0;
  const onRoute = useMemo(
    () =>
      trees.trees.flatMap((t) => {
        const tree = verifyTreeFrom(t.tree);
        return tree ? [{ tree, along: t.along }] : [];
      }),
    [trees.trees],
  );
  const nextTree =
    prompt?.tree.tree.id ??
    onRoute.find((t) => t.along > walkedTo + PASSED_M)?.tree.id ??
    null;
  const verify = useMemo(
    () => ({
      trees: onRoute.map((t) => t.tree),
      next: nextTree,
      onSelect: (tree: { id: string }) => photograph(tree.id),
    }),
    // photograph is made anew each render; it only reads `trees.dismiss`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onRoute, nextTree],
  );
  const promptDetail = prompt
    ? fill(t.verify.side[prompt.tree.side], {
        distance: words.formatDistance(Math.round(prompt.distance)),
      })
    : "";
  const photograph = (treeId?: string) => {
    void Haptics.selectionAsync();
    trees.dismiss();
    router.push({
      pathname: "/contribute",
      params: treeId ? { tree: treeId } : {},
    });
  };

  useWalkActivity(
    here.status === "found"
      ? {
          instruction,
          countdown,
          symbol: turnSymbol(step),
          time: words.formatDuration(seconds),
          detail,
          distance: prompt
            ? words.formatDistance(Math.round(prompt.distance))
            : progress.arrived
              ? ""
              : words.formatDistance(progress.toStep),
          rtl: DIRECTION === "rtl",
          prompt: prompt ? t.verify.stop.title : "",
          promptDetail,
          promptAction: prompt ? t.verify.stop.photograph : "",
          promptUrl: prompt
            ? `greenpath://contribute?tree=${encodeURIComponent(prompt.tree.tree.id)}`
            : "",
        }
      : null,
    progress.arrived,
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <MapView
        lines={lines}
        markers={markers}
        fit={route.geometry.coordinates}
        user={here.status === "found" ? [here.point.lng, here.point.lat] : null}
        userLabel={
          here.status === "found" && !progress.arrived
            ? fill(t.screens.navigate.left, {
                distance: words.formatDistance(remaining),
              })
            : null
        }
        verify={verify}
        follow={here.status === "found"}
        // Turn-by-turn tilts the map, as walking directions do.
        solid
        padding={{
          top: insets.top + 130,
          bottom: insets.bottom + panelHeight + 30,
        }}
      />

      <StatusBarBlur />
      <MapControls
        credits
        style={{
          position: "absolute",
          bottom: insets.bottom + 8 + panelHeight + 12,
          right: 12 + sideInsets(insets).right,
        }}
      />
      {/* The turn: the Figma's light pane (Ready for dev 1058:809), as
          light glass, its words brown. */}
      <BrandGlass
        tone="light"
        style={[
          styles.banner,
          {
            top: insets.top + 8,
            left: 12 + sides.left,
            right: 12 + sides.right,
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        <SymbolView
          name={turnSymbol(step)}
          size={40}
          tintColor={colors.tint}
          weight="semibold"
          style={styles.turnIcon}
        />
        <View style={styles.instruction}>
          {countdown ? <Text style={styles.countdown}>{countdown}</Text> : null}
          <Text style={styles.turn} accessibilityRole="header">
            {instruction}
          </Text>
          {next && step.kind !== "depart" ? (
            <Text style={styles.then}>
              {fill(t.screens.navigate.then, { step: words.formatStep(next) })}
            </Text>
          ) : null}
        </View>
      </BrandGlass>

      {prompt ? (
        <BrandGlass
          style={[
            styles.prompt,
            {
              bottom: insets.bottom + 8 + panelHeight + 12,
              left: 12 + sides.left,
              right: 12 + sides.right + 64,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          {/* "עץ לאימות" (Figma "Ready for dev", 1058:685): the tree, why
              it matters, and checking it in yellow; "not now" is the ×. */}
          <View style={styles.row}>
            {/* The tree to photograph, as the map marks the next one. */}
            <TreeBadge
              size="medium"
              selected
              stamp={stampFor({
                latin: prompt.tree.tree.species_en,
                genus: prompt.tree.tree.genus,
                hebrew: prompt.tree.tree.species_he,
              })}
            />
            <View style={styles.numbers}>
              <Text style={styles.promptTitle}>{t.verify.stop.title}</Text>
              <Text style={styles.detail}>{promptDetail}</Text>
            </View>
            <GlassButton
              icon="xmark"
              accessibilityLabel={t.verify.stop.later}
              onPress={trees.dismiss}
            />
          </View>
          <Text style={styles.promptBody}>{t.verify.stop.body}</Text>
          <GlassButton
            icon="camera.fill"
            tone="sun"
            label={t.verify.stop.photograph}
            onPress={() => photograph(prompt.tree.tree.id)}
          />
        </BrandGlass>
      ) : null}

      <BrandGlass
        style={[
          styles.panel,
          {
            bottom: insets.bottom + 8,
            left: 12 + sides.left,
            right: 12 + sides.right,
          },
        ]}
        onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)}
      >
        {here.status === "denied" || here.status === "unavailable" ? (
          <Text style={styles.alert}>
            {here.status === "denied"
              ? t.map.locationDenied
              : t.map.locationUnavailable}
          </Text>
        ) : here.status === "asking" ? (
          <View style={styles.row}>
            <ActivityIndicator />
            <Text style={styles.detail}>{t.screens.navigate.locating}</Text>
          </View>
        ) : null}

        {off.off && !progress.arrived ? (
          <View style={styles.offRoute}>
            <Text style={styles.alert}>
              {found.isError
                ? t.screens.navigate.rerouteFailed
                : t.screens.navigate.offRoute}
            </Text>
            <GlassButton
              icon="arrow.triangle.turn.up.right.diamond"
              label={
                found.isFetching
                  ? t.screens.navigate.rerouting
                  : t.screens.navigate.reroute
              }
              onPress={() => {
                if (here.status !== "found") return;
                setReroute(
                  rerouteRequest(state, here.point, progress.remaining),
                );
              }}
            />
          </View>
        ) : reroute && found.isFetching ? (
          <View style={styles.row}>
            <ActivityIndicator />
            <Text style={styles.detail}>{t.screens.navigate.rerouting}</Text>
          </View>
        ) : null}

        <WalkPanel
          seconds={seconds}
          remaining={remaining}
          total={line.total}
          shade={ahead?.shade ?? route.shade}
          arrived={progress.arrived}
          loop={route.kind === "loop"}
          onFinish={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            router.dismissAll();
          }}
        />
      </BrandGlass>
    </View>
  );
}

/** A tap as the person nears each turn, and a success tap at the end. */
function useBuzzAtTurns(
  current: number,
  step: Step,
  toStep: number,
  arrived: boolean,
) {
  const buzzed = useRef<number | null>(null);
  useEffect(() => {
    if (arrived) {
      if (buzzed.current !== -1) {
        buzzed.current = -1;
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
      }
      return;
    }
    if (step.kind !== "turn" || toStep > BUZZ_M || buzzed.current === current)
      return;
    buzzed.current = current;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  }, [current, step.kind, toStep, arrived]);
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  body: { color: colors.label, fontSize: 17, textAlign: "center" },
  banner: {
    position: "absolute",
    left: 12,
    right: 12,
    borderRadius: radii.floating,
    borderCurve: "continuous",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  turnIcon: { width: 48, height: 48 },
  instruction: { flex: 1, gap: 2 },
  countdown: {
    color: colors.tint,
    fontSize: 17,
    fontWeight: "600",
    textAlign: "left",
  },
  turn: {
    color: colors.tint,
    fontSize: 26,
    fontWeight: "700",
    textAlign: "left",
  },
  then: { color: colors.tint, opacity: 0.7, fontSize: 15, textAlign: "left" },
  panel: {
    position: "absolute",
    left: 12,
    right: 12,
    borderRadius: radii.floating,
    borderCurve: "continuous",
    padding: 16,
    gap: 12,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  numbers: { flex: 1, gap: 2 },
  detail: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  alert: {
    color: colors.danger,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "left",
  },
  offRoute: { gap: 8, alignItems: "flex-start" },
  prompt: {
    position: "absolute",
    borderRadius: radii.floating,
    borderCurve: "continuous",
    padding: 14,
    gap: 12,
  },
  promptBody: {
    color: colors.secondaryLabel,
    fontSize: 15,
    textAlign: "left",
  },
  promptTitle: {
    color: colors.label,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "left",
  },
});
