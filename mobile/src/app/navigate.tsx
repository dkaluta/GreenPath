import { rerouteRequest } from "@client/features/routes/navigation";
import { stampFor } from "@client/features/map/markerIcons";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  NO_WALK_SHADE,
  onNewRoute as walkOnNewRoute,
  walkShadeCoverage,
  walkShadeShare,
  type WalkShade,
} from "@client/features/walks/walkShade";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Text } from "@/theme/type";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandGlass, TreeBadge } from "@/components/Brand";
import { GlassButton } from "@/components/GlassButton";
import { MapControls } from "@/components/MapControls";
import { fill, t } from "@/lib/i18n";
import { sideInsets } from "@/lib/insets";
import { words } from "@/lib/words";
import { MapView } from "@/map/MapView";
import { takeHandOff, type WalkState } from "@/navigation/handoff";
import { turnSymbol } from "@/navigation/symbols";
import { useGuidance } from "@/navigation/useGuidance";
import { readReported } from "@/navigation/reported";
import { openReportSheet } from "@/navigation/reportSheet";
import { WalkDone, type WalkResult } from "@/navigation/WalkDone";
import { WalkPanel } from "@/navigation/WalkPanel";
import { colors, radii } from "@/theme/colors";
import { setMap3D } from "@client/features/map/view3d";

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
  // Navigation opens flat (2D); the map's 2D/3D button tilts it.
  useEffect(() => setMap3D(false), []);
  const [state, setState] = useState<WalkState | null>(takeHandOff);
  const [generation, setGeneration] = useState(0);
  // The walk actually taken, across new routes from here, and the share of
  // shade of the route chosen, for the card at the end.
  const walkedRef = useRef<WalkShade>(NO_WALK_SHADE);
  const [planned] = useState(() => state?.route.shade ?? null);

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
      walkedRef={walkedRef}
      planned={planned}
      onNewRoute={(next) => {
        walkedRef.current = walkOnNewRoute(walkedRef.current);
        setState(next);
        setGeneration((n) => n + 1);
      }}
    />
  );
}

function Navigation({
  state,
  walkedRef,
  planned,
  onNewRoute,
}: {
  state: WalkState;
  walkedRef: MutableRefObject<WalkShade>;
  planned: number | null;
  onNewRoute: (state: WalkState) => void;
}) {
  const insets = useSafeAreaInsets();
  const sides = sideInsets(insets);
  const [panelHeight, setPanelHeight] = useState(120);
  // For the card at the end: when the walk began, and the trees already
  // reported from this phone then, so the new ones can be counted.
  const [startedAt] = useState(Date.now);
  const [reportedBefore] = useState(() => readReported().size);
  const [done, setDone] = useState<WalkResult | null>(null);
  const {
    route,
    line,
    here,
    progress,
    step,
    next,
    off,
    ahead,
    lines,
    markers,
    found,
    reroute,
    setReroute,
    remaining,
    seconds,
    moment,
    instruction,
    countdown,
    prompt,
    promptDetail,
    dismissPrompt,
    verify,
    photograph,
    voice,
  } = useGuidance(state, onNewRoute, walkedRef);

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
        padding={{
          top: insets.top + 130,
          bottom: insets.bottom + panelHeight + 30,
        }}
      />

      <MapControls
        credits
        voice={
          voice.available ? { on: voice.on, onToggle: voice.toggle } : undefined
        }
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
        {/* Figma 2865 (full flow): the turn in a yellow disc. */}
        <View style={styles.turnBadge}>
          <SymbolView
            name={turnSymbol(step)}
            size={24}
            tintColor={colors.onSun}
            weight="semibold"
            style={styles.turnIcon}
          />
        </View>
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

      {done ? (
        <WalkDone
          result={done}
          style={{
            bottom: insets.bottom + 8,
            left: 12 + sides.left,
            right: 12 + sides.right,
          }}
        />
      ) : null}

      {prompt && !done ? (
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
              onPress={dismissPrompt}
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

      {done ? null : (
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
            moment={moment}
            onFinish={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setDone({
                meters: Math.max(0, line.total - remaining),
                minutes: (Date.now() - startedAt) / 60_000,
                trees: Math.max(0, readReported().size - reportedBefore),
                shade: {
                  walked: walkShadeShare(walkedRef.current),
                  planned,
                  coverage: walkShadeCoverage(walkedRef.current),
                },
              });
            }}
            onReport={() =>
              openReportSheet(here.status === "found" ? here.point : null)
            }
          />
        </BrandGlass>
      )}
    </View>
  );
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
  turnBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.sun,
  },
  turnIcon: { width: 26, height: 26 },
  instruction: { flex: 1, gap: 2 },
  countdown: {
    color: colors.tint,
    fontSize: 14,
    textAlign: "left",
  },
  turn: {
    color: colors.tint,
    fontSize: 24,
    lineHeight: 31,
    fontWeight: "500",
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
