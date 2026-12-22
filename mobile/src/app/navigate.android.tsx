import { rerouteRequest } from "@client/features/routes/navigation";
import { stampFor } from "@client/features/map/markerIcons";
import { Host, LoadingIndicator } from "@expo/ui/jetpack-compose";
import { size } from "@expo/ui/jetpack-compose/modifiers";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState, useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/theme/type";
import { TreeBadge } from "@/components/Brand";
import { GlassButton } from "@/components/GlassButton";
import { MapControls } from "@/components/MapControls.android";
import { fill, t } from "@/lib/i18n";
import { sideInsets } from "@/lib/insets";
import { words } from "@/lib/words";
import { MapView } from "@/map/MapView";
import { takeHandOff, type WalkState } from "@/navigation/handoff";
import { turnSymbol } from "@/navigation/symbols";
import { useGuidance } from "@/navigation/useGuidance";
import { WalkPanel } from "@/navigation/WalkPanel";
import { m3, shape } from "@/android/m3";
import { ExpressiveShape } from "@/android/ExpressiveShape";
import { setMap3D } from "@client/features/map/view3d";

/**
 * Navigation on Android (Figma "Android · M3 Expressive", navigation and
 * verify 1066:11). The guidance is the iOS screen's (useGuidance); the
 * layout is Material's: the turn on a light banner with the arrow in a
 * brown cookie, a brown floating toolbar (end, map menu, 2D/3D, credits)
 * over a brown bottom sheet that holds either the tree to verify, with
 * the main button in yellow, or the time and distance left.
 */
export default function NavigateScreen() {
  // Navigation opens flat (2D); the map's 2D/3D button tilts it.
  useEffect(() => setMap3D(false), []);
  const [state, setState] = useState<WalkState | null>(takeHandOff);
  const [generation, setGeneration] = useState(0);

  if (!state) {
    return (
      <View style={[styles.screen, styles.empty]}>
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={styles.emptyText}>{t.screens.navigate.noRoute}</Text>
        <GlassButton
          tone="sun"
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

function Navigation({
  state,
  onNewRoute,
}: {
  state: WalkState;
  onNewRoute: (state: WalkState) => void;
}) {
  const insets = useSafeAreaInsets();
  const sides = sideInsets(insets);
  const [sheetHeight, setSheetHeight] = useState(180);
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
  } = useGuidance(state, onNewRoute);

  const finish = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.dismissAll();
  };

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
        padding={{ top: insets.top + 130, bottom: sheetHeight + 90 }}
      />

      {/* The turn: a light banner, the arrow in a brown cookie. */}
      <View
        style={[
          styles.banner,
          {
            top: insets.top + 8,
            left: 16 + sides.left,
            right: 16 + sides.right,
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        {/* Figma 2865 (full flow): the turn on yellow, in M3's cookie. */}
        <ExpressiveShape shape="Cookie7Sided" size={52} color={m3.sun}>
          <SymbolView name={turnSymbol(step)} size={26} tintColor={m3.onSun} />
        </ExpressiveShape>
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
      </View>

      <MapControls
        credits
        voice={
          voice.available ? { on: voice.on, onToggle: voice.toggle } : undefined
        }
        onEnd={finish}
        style={{
          position: "absolute",
          bottom: sheetHeight + 16,
          right: 16 + sides.right,
        }}
      />

      {/* The brown sheet: the tree to verify, or the walk. */}
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}
        onLayout={(event) => setSheetHeight(event.nativeEvent.layout.height)}
      >
        <View style={styles.handle} />
        {here.status === "denied" || here.status === "unavailable" ? (
          <Text style={styles.alert}>
            {here.status === "denied"
              ? t.map.locationDenied
              : t.map.locationUnavailable}
          </Text>
        ) : here.status === "asking" ? (
          <Busy text={t.screens.navigate.locating} />
        ) : null}

        {off.off && !progress.arrived ? (
          <View style={styles.offRoute}>
            <Text style={styles.alert}>
              {found.isError
                ? t.screens.navigate.rerouteFailed
                : t.screens.navigate.offRoute}
            </Text>
            <GlassButton
              tone="sun"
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
          <Busy text={t.screens.navigate.rerouting} />
        ) : null}

        {prompt ? (
          <View style={styles.prompt} accessibilityLiveRegion="polite">
            <View style={styles.promptRow}>
              <View style={styles.promptText}>
                <Text style={styles.promptTitle} accessibilityRole="header">
                  {t.verify.stop.title}
                </Text>
                <Text style={styles.promptBody}>
                  {`${t.verify.stop.body} ${promptDetail}`}
                </Text>
              </View>
              {/* The tree, as the map marks the next one, in a sunny shape. */}
              <ExpressiveShape shape="Sunny" size={64} color={m3.sun}>
                <TreeBadge
                  size="medium"
                  selected
                  stamp={stampFor({
                    latin: prompt.tree.tree.species_en,
                    genus: prompt.tree.tree.genus,
                    hebrew: prompt.tree.tree.species_he,
                  })}
                />
              </ExpressiveShape>
            </View>
            <View style={styles.promptActions}>
              <GlassButton
                tone="sun"
                icon="camera.fill"
                label={t.verify.stop.photograph}
                onPress={() => photograph(prompt.tree.tree.id)}
                style={styles.grow}
              />
              <Pressable
                onPress={dismissPrompt}
                accessibilityRole="button"
                android_ripple={{ color: "rgba(245, 245, 245, 0.12)" }}
                style={styles.later}
              >
                <Text style={styles.laterText}>{t.verify.stop.later}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <WalkPanel
            seconds={seconds}
            remaining={remaining}
            total={line.total}
            shade={ahead?.shade ?? route.shade}
            arrived={progress.arrived}
            loop={route.kind === "loop"}
            moment={moment}
            onFinish={finish}
          />
        )}
      </View>
    </View>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <View style={styles.busy}>
      <Host matchContents>
        <LoadingIndicator color={m3.onPaneAccent} modifiers={[size(36, 36)]} />
      </Host>
      <Text style={styles.promptBody}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
    backgroundColor: m3.pane,
  },
  emptyText: { color: m3.onPane, fontSize: 16, textAlign: "center" },
  banner: {
    position: "absolute",
    borderRadius: shape.sheet,
    backgroundColor: m3.light,
    paddingVertical: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    elevation: 3,
  },
  instruction: { flex: 1, gap: 2 },
  countdown: { color: m3.onLightMuted, fontSize: 14, textAlign: "left" },
  // The Figma's 24/31.
  turn: {
    color: m3.onLight,
    fontSize: 24,
    lineHeight: 31,
    fontWeight: "500",
    textAlign: "left",
  },
  then: { color: m3.onLightMuted, fontSize: 14, textAlign: "left" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: m3.pane,
    borderTopLeftRadius: shape.sheet,
    borderTopRightRadius: shape.sheet,
    paddingHorizontal: 24,
    gap: 16,
    elevation: 4,
  },
  handle: {
    alignSelf: "center",
    width: 32,
    height: 4,
    borderRadius: 2,
    marginTop: 10,
    backgroundColor: "rgba(245, 245, 245, 0.4)",
  },
  alert: {
    color: "#ffb4ab",
    fontSize: 15,
    fontWeight: "600",
    textAlign: "left",
  },
  offRoute: { gap: 10, alignItems: "flex-start" },
  busy: { flexDirection: "row", alignItems: "center", gap: 12 },
  prompt: { gap: 18 },
  promptRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  promptText: { flex: 1, gap: 6 },
  // Headline small, emphasized: 24/32.
  promptTitle: {
    color: m3.onPaneAccent,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "500",
    textAlign: "left",
  },
  promptBody: {
    color: m3.onPane,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "left",
  },
  promptActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1 },
  later: {
    height: 52,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: shape.full,
  },
  laterText: { color: m3.onPane, fontSize: 16, fontWeight: "600" },
});
