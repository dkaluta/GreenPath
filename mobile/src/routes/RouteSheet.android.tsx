import type { Route } from "@shared/schemas/route";
import { directions } from "@client/features/routes/directions";
import type { DescribedRoute } from "@client/features/routes/words";
import { Host, LoadingIndicator } from "@expo/ui/jetpack-compose";
import { size } from "@expo/ui/jetpack-compose/modifiers";
import type { PresentationDetent } from "@expo/ui/swift-ui/modifiers";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/theme/type";
import { fill, LANG, t } from "@/lib/i18n";
import {
  accessNoteLine,
  routeAccessNotes,
} from "@client/features/access/words";
import { words } from "@/lib/words";
import { turnSymbol } from "@/navigation/symbols";
import { m3, shape } from "@/android/m3";
import { MapSheet } from "@/android/MapSheet";

/*
 * Android's RouteSheet (Figma "Android · M3 Expressive", route choice
 * 1066:10). Over the map at the top, where the walk starts and ends as a
 * connected field group: the start on a light field, the end on a brown
 * one. At the bottom, a standard sheet with the routes as a single-select
 * list: the chosen one full round in the route's yellow, the others in a
 * connected group, then the main button. Tapping the chosen route opens
 * its turns, at full height.
 */

/** The sheet's height with the routes, where it opens, in dp. */
export const SHEET_LOW = 360;
/** Pulled down: the handle and the title. */
const SHEET_MIN = 96;

export type SheetState =
  | { kind: "loading"; text: string }
  | { kind: "error"; text: string; onRetry?: () => void }
  | {
      kind: "routes";
      options: DescribedRoute[];
      selected: Route | undefined;
      onChoose: (route: Route) => void;
      shadeHour: number | null;
      /** The short route against the chosen one, for comparison only. */
      comparison?: string | null;
    };

export type Ends = {
  from: string;
  to: string | null;
};

export function RouteSheet({
  title,
  ends,
  presented,
  state,
  free,
  onClose,
  onDismiss,
  onGo,
  onShare,
  gentle,
  onDetentChange,
  onTopChange,
}: {
  title: string;
  ends: Ends;
  presented: boolean;
  state: SheetState;
  free: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  onGo: () => void;
  onShare?: () => void;
  /**
   * Step-free routes for strollers and walkers (hills "gentle"): the
   * switch, and whether it is on.
   */
  gentle?: { on: boolean; onChange: (on: boolean) => void };
  onDetentChange?: (detent: PresentationDetent) => void;
  onTopChange?: (y: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const detents = [
    SHEET_MIN + insets.bottom,
    SHEET_LOW + insets.bottom,
    Math.round(height * 0.88),
  ];
  const [index, setIndex] = useState(1);
  const [details, setDetails] = useState(false);
  const change = (next: number) => {
    setIndex(next);
    onDetentChange?.({ height: detents[next] });
    if (next < 2) setDetails(false);
  };
  const option =
    state.kind === "routes"
      ? state.options.find((o) => o.route === state.selected)
      : undefined;

  return (
    <>
      <EndsGroup ends={ends} top={insets.top + 8} onClose={onClose} />
      <MapSheet
        detents={detents}
        index={index}
        onIndexChange={change}
        presented={presented}
        onDismiss={onDismiss}
        onTopChange={onTopChange}
        color={m3.surface}
        handleColor={m3.outline}
      >
        <View style={styles.header}>
          {details ? (
            <IconButton
              icon="chevron.backward"
              label={t.nav.back}
              onPress={() => change(1)}
            />
          ) : null}
          <Text
            style={styles.title}
            numberOfLines={2}
            accessibilityRole="header"
          >
            {details ? t.directions.title : title}
          </Text>
          {onShare && !details ? (
            <IconButton
              icon="square.and.arrow.up"
              label={t.route.share}
              onPress={onShare}
            />
          ) : null}
        </View>
        {details && option ? (
          <Details
            option={option}
            shadeHour={state.kind === "routes" ? state.shadeHour : null}
            ends={ends}
            bottom={insets.bottom}
          />
        ) : null}
        {!details && index > 0 && gentle ? (
          <View style={styles.gentle}>
            <View style={styles.gentleRow}>
              <Text style={styles.body}>{t.hills.gentle}</Text>
              <Switch
                value={gentle.on}
                onValueChange={gentle.onChange}
                accessibilityLabel={t.hills.gentle}
                trackColor={{ true: m3.pane }}
              />
            </View>
            {gentle.on ? (
              <Text style={styles.muted}>{t.hills.gentleHint}</Text>
            ) : null}
          </View>
        ) : null}
        {details ? null : index === 0 ? null : state.kind === "loading" ? (
          <View style={styles.center}>
            <Host matchContents>
              <LoadingIndicator color={m3.pane} modifiers={[size(64, 64)]} />
            </Host>
            <Text style={styles.muted}>{state.text}</Text>
          </View>
        ) : state.kind === "error" ? (
          <View style={styles.center}>
            <SymbolView name="sun.max" size={40} tintColor={m3.onSurface} />
            <Text style={styles.body}>{state.text}</Text>
            {state.onRetry ? (
              <Pressable
                onPress={state.onRetry}
                accessibilityRole="button"
                style={styles.tonal}
              >
                <Text style={styles.tonalText}>{t.route.retry}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <RouteList
            options={state.options}
            selected={state.selected}
            shadeHour={state.shadeHour}
            comparison={state.comparison ?? null}
            free={free}
            onChoose={state.onChoose}
            onGo={onGo}
            onOpen={() => {
              change(2);
              setDetails(true);
            }}
          />
        )}
      </MapSheet>
    </>
  );
}

/** Where the walk starts and ends, as the Figma's connected fields. */
function EndsGroup({
  ends,
  top,
  onClose,
}: {
  ends: Ends;
  top: number;
  onClose: () => void;
}) {
  return (
    <View style={[styles.ends, { top }]}>
      <View style={[styles.field, styles.fromField]}>
        <View style={styles.dot}>
          <View style={styles.dotCenter} />
        </View>
        <Text style={styles.fromText} numberOfLines={1}>
          {ends.from}
        </Text>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t.map.sheetClose}
          android_ripple={{ borderless: true, radius: 20 }}
          hitSlop={8}
        >
          <SymbolView name="xmark" size={22} tintColor={m3.onLight} />
        </Pressable>
      </View>
      <View style={[styles.field, styles.toField]}>
        <SymbolView
          name={
            ends.to
              ? "mappin.circle.fill"
              : "arrow.counterclockwise.circle.fill"
          }
          size={22}
          tintColor={m3.onPaneAccent}
        />
        <Text style={styles.toText} numberOfLines={2}>
          {ends.to ?? t.directions.arriveLoop}
        </Text>
      </View>
    </View>
  );
}

function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ borderless: true, radius: 24 }}
      style={styles.iconButton}
    >
      <SymbolView name={icon} size={24} tintColor={m3.onSurface} />
    </Pressable>
  );
}

function RouteList({
  options,
  selected,
  shadeHour,
  comparison,
  free,
  onChoose,
  onGo,
  onOpen,
}: {
  options: DescribedRoute[];
  selected: Route | undefined;
  shadeHour: number | null;
  comparison: string | null;
  free: boolean;
  onChoose: (route: Route) => void;
  onGo: () => void;
  onOpen: () => void;
}) {
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {options.map((o, i) => {
        const chosen = o.route === selected;
        // A connected group: round where a row meets the sheet or the
        // chosen route, nearly square where two rows meet.
        const above = i > 0 && options[i - 1].route !== selected;
        const below =
          i < options.length - 1 && options[i + 1].route !== selected;
        const radius = chosen
          ? { borderRadius: shape.sheet }
          : {
              borderTopLeftRadius: above ? 4 : shape.card,
              borderTopRightRadius: above ? 4 : shape.card,
              borderBottomLeftRadius: below ? 4 : shape.card,
              borderBottomRightRadius: below ? 4 : shape.card,
            };
        const shade = words.formatShade(o.route.shade, shadeHour);
        const time = words.formatDuration(o.route.duration_s);
        return (
          <Pressable
            key={o.route.id}
            onPress={() => (chosen ? onOpen() : onChoose(o.route))}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            accessibilityLabel={`${t.route.names[o.name]}, ${shade}, ${time}, ${words.formatSunny(o.route)}`}
            android_ripple={{ color: "rgba(88, 69, 55, 0.12)" }}
            style={[
              styles.row,
              radius,
              { backgroundColor: chosen ? m3.sun : "#ffffff" },
            ]}
          >
            <View style={styles.radio}>
              {chosen ? <View style={styles.radioDot} /> : null}
            </View>
            <Text
              style={[styles.rowName, chosen && styles.rowNameChosen]}
              numberOfLines={1}
            >
              {t.route.names[o.name]}
            </Text>
            <SymbolView name="leaf.fill" size={16} tintColor={m3.onSurface} />
            <Text style={styles.rowValue}>{shade}</Text>
            <SymbolView name="clock.fill" size={16} tintColor={m3.onSurface} />
            <Text style={styles.rowValue}>{time}</Text>
          </Pressable>
        );
      })}
      {/* The short route, thin and grey on the map, in one line. */}
      {comparison ? (
        <Text style={[styles.muted, styles.comparison]}>{comparison}</Text>
      ) : null}
      <Pressable
        onPress={onGo}
        accessibilityRole="button"
        android_ripple={{ color: "rgba(88, 69, 55, 0.16)" }}
        style={styles.go}
      >
        <SymbolView name="figure.walk" size={22} tintColor={m3.onAction} />
        <Text style={styles.goText}>{free ? t.route.goLoop : t.route.go}</Text>
      </Pressable>
    </View>
  );
}

function Details({
  option,
  shadeHour,
  ends,
  bottom,
}: {
  option: DescribedRoute;
  shadeHour: number | null;
  ends: Ends;
  bottom: number;
}) {
  const { route } = option;
  const steps = useMemo(() => directions(route), [route]);
  return (
    <ScrollView
      contentContainerStyle={[styles.details, { paddingBottom: bottom + 24 }]}
    >
      <View style={styles.summary}>
        <Text style={styles.summaryTitle}>
          {fill(t.route.details.joined, {
            a: words.formatDuration(route.duration_s),
            b: words.formatDistance(route.distance_m),
          })}
        </Text>
        <Text style={styles.muted}>
          {words.formatGentle(route) ??
            words.formatClimb(route.ascent_m, route.descent_m)}
        </Text>
        <Text style={styles.leaf}>
          {fill(t.route.details.joined, {
            a: t.route.names[option.name],
            b: words.formatShade(route.shade, shadeHour),
          })}
        </Text>
        {/* The amber stretches on the map, and the longest of them. */}
        <Text style={styles.muted}>{words.formatSunny(route)}</Text>
        {/* Step-free: what people said about the pavement by the way,
            each marked on the map at its tree. */}
        {routeAccessNotes(route).map((note) => (
          <Text key={`${note.tree_id}:${note.phrase}`} style={styles.access}>
            {accessNoteLine(t, note, LANG)}
          </Text>
        ))}
      </View>
      <View style={styles.steps}>
        <View style={styles.step}>
          <SymbolView
            name="location.circle.fill"
            size={26}
            tintColor={m3.leaf}
          />
          <Text style={styles.stepTitle}>{ends.from}</Text>
        </View>
        {steps.map((step, i) => {
          const before = i > 0 ? steps[i - 1] : null;
          return (
            <View key={i} style={styles.step}>
              <SymbolView
                name={
                  step.kind === "arrive" && !step.loop
                    ? "mappin.circle.fill"
                    : turnSymbol(step)
                }
                size={26}
                tintColor={m3.onSurface}
              />
              <View style={styles.stepText}>
                {before ? (
                  <Text style={styles.stepTitle}>
                    {words.formatDistance(before.distance_m)}
                  </Text>
                ) : null}
                <Text style={before ? styles.muted : styles.stepTitle}>
                  {step.kind === "arrive" && ends.to
                    ? `${words.formatStep(step)} · ${ends.to}`
                    : words.formatStep(step)}
                </Text>
                {before && before.distance_m > 0 ? (
                  <Text style={styles.leafSmall}>
                    {words.formatShade(before.shade)}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  gentle: { paddingHorizontal: 16, paddingBottom: 8, gap: 4 },
  gentleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  ends: { position: "absolute", start: 16, end: 16, gap: 2 },
  field: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    elevation: 2,
  },
  fromField: {
    backgroundColor: m3.light,
    borderTopLeftRadius: shape.card,
    borderTopRightRadius: shape.card,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  toField: {
    backgroundColor: m3.pane,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: shape.card,
    borderBottomRightRadius: shape.card,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: m3.sun,
    alignItems: "center",
    justifyContent: "center",
  },
  dotCenter: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: m3.onLight,
  },
  fromText: { flex: 1, color: m3.onLight, fontSize: 16, textAlign: "left" },
  toText: { flex: 1, color: m3.onPane, fontSize: 16, textAlign: "left" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  title: {
    flex: 1,
    color: m3.onSurface,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "500",
    textAlign: "left",
    paddingHorizontal: 8,
  },
  iconButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 24,
  },
  body: { color: m3.onSurface, fontSize: 16, textAlign: "center" },
  muted: { color: m3.onSurfaceVariant, fontSize: 14, textAlign: "left" },
  access: { color: m3.onSurface, fontSize: 14, textAlign: "left" },
  comparison: { marginTop: 10, paddingHorizontal: 4 },
  tonal: {
    backgroundColor: m3.surfaceHigh,
    borderRadius: shape.full,
    paddingHorizontal: 24,
    height: 40,
    justifyContent: "center",
  },
  tonalText: { color: m3.onSurface, fontSize: 14, fontWeight: "600" },
  list: { paddingHorizontal: 16, paddingTop: 4, gap: 2 },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: m3.onSurface,
    alignItems: "center",
    justifyContent: "center",
    marginEnd: 8,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: m3.onSurface,
  },
  rowName: {
    flex: 1,
    color: m3.onSurface,
    fontSize: 16,
    textAlign: "left",
  },
  rowNameChosen: { fontWeight: "600" },
  rowValue: { color: m3.onSurface, fontSize: 14, marginEnd: 6 },
  go: {
    marginTop: 14,
    height: 56,
    borderRadius: shape.full,
    backgroundColor: m3.action,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    overflow: "hidden",
  },
  goText: { color: m3.onAction, fontSize: 16, fontWeight: "600" },
  details: { paddingHorizontal: 24, gap: 20 },
  summary: { gap: 4 },
  summaryTitle: {
    color: m3.onSurface,
    fontSize: 22,
    fontWeight: "500",
    textAlign: "left",
  },
  leaf: { color: m3.leaf, fontSize: 14, textAlign: "left" },
  leafSmall: { color: m3.leaf, fontSize: 13, textAlign: "left" },
  steps: { gap: 18 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 16 },
  stepText: { flex: 1, gap: 2 },
  stepTitle: {
    color: m3.onSurface,
    fontSize: 16,
    fontWeight: "500",
    textAlign: "left",
  },
});
