import type { Route, RouteRequest } from "@shared/schemas/route";
import { directions, type Step } from "@client/features/routes/directions";
import { routeLines } from "@client/features/routes/lines";
import {
  rerouteRequest,
  type NavigationState,
} from "@client/features/routes/navigation";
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
import { GlassView } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import { router, Stack } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "@/components/GlassButton";
import { MapControls } from "@/components/MapControls";
import { StatusBarBlur } from "@/components/StatusBarBlur";
import { getRoutes } from "@/lib/api";
import { DIRECTION, fill, t } from "@/lib/i18n";
import { physicalRight, sideInsets } from "@/lib/insets";
import { words } from "@/lib/words";
import { useLocation } from "@/map/location";
import {
  MapView,
  type LngLat,
  type MapLine,
  type MapMarker,
} from "@/map/MapView";
import { takeHandOff } from "@/navigation/handoff";
import { useWalkActivity } from "@/navigation/useWalkActivity";
import { colors } from "@/theme/colors";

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
export default function NavigateScreen() {
  const [state, setState] = useState<NavigationState | null>(takeHandOff);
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
  state: NavigationState;
  onNewRoute: (state: NavigationState) => void;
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

  const lines = useMemo<MapLine[]>(() => {
    if (!snap || !ahead) return routeLines([route], route);
    return [
      {
        id: "walked",
        coordinates: walkedPart(line, snap),
        kind: "plain",
        dimmed: true,
      },
      ...routeLines([ahead.route], ahead.route),
    ];
  }, [route, line, snap, ahead]);
  const markers = useMemo<MapMarker[]>(
    () =>
      route.kind === "loop"
        ? []
        : [
            {
              id: "destination",
              position: route.geometry.coordinates.at(-1)!,
              kind: "destination",
            },
          ],
    [route],
  );

  useBuzzAtTurns(progress.current, step, progress.toStep, progress.arrived);

  const found = useQuery({
    queryKey: ["reroute", reroute],
    queryFn: ({ signal }) => getRoutes(reroute!, signal),
    enabled: reroute !== null,
  });
  useEffect(() => {
    const routes = found.data?.routes;
    if (!routes || !reroute) return;
    const same: Route = routes.find((r) => r.kind === route.kind) ?? routes[0];
    onNewRoute({
      route: same,
      request: reroute.kind === "destination" ? reroute : state.request,
    });
  }, [found.data, reroute, route.kind, state.request, onNewRoute]);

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
  useWalkActivity(
    here.status === "found"
      ? {
          instruction,
          countdown,
          symbol: turnSymbol(step),
          time: words.formatDuration(seconds),
          detail,
          distance: progress.arrived
            ? ""
            : words.formatDistance(progress.toStep),
          rtl: DIRECTION === "rtl",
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
        showsUser
        follow={here.status === "found"}
        padding={{ top: insets.top + 130, bottom: insets.bottom + 150 }}
      />

      <StatusBarBlur />
      <MapControls
        style={{
          position: "absolute",
          bottom: insets.bottom + 8 + panelHeight + 12,
          ...physicalRight(insets, 12),
        }}
      />
      <GlassView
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
          tintColor={colors.label}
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
      </GlassView>

      <GlassView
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

        <View style={styles.row}>
          {progress.arrived ? (
            <View style={styles.numbers} />
          ) : (
            <View style={styles.numbers}>
              <Text style={styles.time}>{words.formatDuration(seconds)}</Text>
              <Text style={styles.detail}>{detail}</Text>
            </View>
          )}
          <GlassButton
            label={t.actions.finish}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.dismissAll();
            }}
          />
        </View>
      </GlassView>
    </View>
  );
}

/**
 * The SF Symbol for a step. Turn arrows show a real-world direction, so
 * they never flip in right to left (see "Three languages" in
 * docs/00-product.markdown).
 */
function turnSymbol(step: Step): SFSymbol {
  switch (step.kind) {
    case "depart":
      return "figure.walk";
    case "arrive":
      return step.loop
        ? "arrow.trianglehead.counterclockwise"
        : "mappin.and.ellipse";
    case "turn":
      return {
        left: "arrow.turn.up.left",
        right: "arrow.turn.up.right",
        slightLeft: "arrow.up.left",
        slightRight: "arrow.up.right",
        sharpLeft: "arrow.down.left",
        sharpRight: "arrow.down.right",
      }[step.turn] as SFSymbol;
  }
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
    borderRadius: 28,
    borderCurve: "continuous",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  turnIcon: { width: 48, height: 48 },
  instruction: { flex: 1, gap: 2 },
  countdown: {
    color: colors.secondaryLabel,
    fontSize: 17,
    fontWeight: "600",
    textAlign: "left",
  },
  turn: {
    color: colors.label,
    fontSize: 26,
    fontWeight: "700",
    textAlign: "left",
  },
  then: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  panel: {
    position: "absolute",
    left: 12,
    right: 12,
    borderRadius: 28,
    borderCurve: "continuous",
    padding: 16,
    gap: 12,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  numbers: { flex: 1, gap: 2 },
  time: {
    color: colors.label,
    fontSize: 28,
    fontWeight: "700",
    textAlign: "left",
  },
  detail: { color: colors.secondaryLabel, fontSize: 15, textAlign: "left" },
  alert: {
    color: colors.danger,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "left",
  },
  offRoute: { gap: 8, alignItems: "flex-start" },
});
