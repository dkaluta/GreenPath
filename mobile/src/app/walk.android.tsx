import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/theme/type";
import { LANG, t } from "@/lib/i18n";
import { walkParam } from "@/lib/params";
import { useAreaChallenges } from "@/routes/useAreaChallenges";
import { words } from "@/lib/words";
import { m3, shape } from "@/android/m3";

const UNITS: { unit: WalkUnit; icon: SFSymbol }[] = [
  { unit: "minutes", icon: "clock" },
  { unit: "meters", icon: "ruler" },
  { unit: "steps", icon: "shoeprints.fill" },
];

/**
 * Walk setup on Android, in the sheet the stack presents (formSheet), as
 * the web and the iPhone draw it: one brown pane, the question in yellow;
 * time, distance or steps as an M3 Expressive connected button group (the
 * unchosen ones yellow on raised brown, the chosen one full round in the
 * yellow); the length large and light between round − and + on raised
 * brown; where it starts on a light field; and a large filled button. The
 * limits are the web's.
 */
export default function WalkSetup() {
  const insets = useSafeAreaInsets();
  const [unit, setUnit] = useState<WalkUnit>("minutes");
  const [value, setValue] = useState<number>(WALK_LIMITS.minutes.initial);
  const limits = WALK_LIMITS[unit];
  const shown = words.formatWalkValue(unit, value);
  // An area already mapped: a reason to walk it again.
  const area = useAreaChallenges();
  const canLess = value - limits.step >= limits.min;
  const canMore = value + limits.step <= limits.max;

  const step = (direction: 1 | -1) => {
    const next = value + direction * limits.step;
    if (next < limits.min || next > limits.max) return;
    void Haptics.selectionAsync();
    setValue(next);
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text style={styles.title} accessibilityRole="header">
            {t.screens.walk.title}
          </Text>
          <Text style={styles.subtitle}>{t.walk.question}</Text>
        </View>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t.map.sheetClose}
          android_ripple={{ borderless: true, radius: 24 }}
          style={styles.close}
        >
          <SymbolView name="xmark" size={24} tintColor={m3.onPane} />
        </Pressable>
      </View>

      <View style={styles.group} accessibilityRole="radiogroup">
        {UNITS.map(({ unit: u, icon }, i) => {
          const chosen = u === unit;
          const first = i === 0;
          const last = i === UNITS.length - 1;
          return (
            <Pressable
              key={u}
              onPress={() => {
                void Haptics.selectionAsync();
                setUnit(u);
                setValue(WALK_LIMITS[u].initial);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen }}
              android_ripple={{ color: "rgba(245, 245, 245, 0.12)" }}
              style={[
                styles.segment,
                chosen
                  ? { backgroundColor: m3.sun, borderRadius: shape.full }
                  : {
                      backgroundColor: m3.paneRaised,
                      borderTopStartRadius: first ? shape.full : 8,
                      borderBottomStartRadius: first ? shape.full : 8,
                      borderTopEndRadius: last ? shape.full : 8,
                      borderBottomEndRadius: last ? shape.full : 8,
                    },
              ]}
            >
              <SymbolView
                name={icon}
                size={20}
                tintColor={chosen ? m3.onSun : m3.onPaneAccent}
              />
              <Text
                style={[
                  styles.segmentText,
                  { color: chosen ? m3.onSun : m3.onPaneAccent },
                ]}
              >
                {t.walk.units[u]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.stepper}>
        <RoundButton
          icon="minus"
          label={t.walk.decrease}
          enabled={canLess}
          onPress={() => step(-1)}
        />
        <View style={styles.value} accessible accessibilityLiveRegion="polite">
          <Text style={styles.number}>{shown.number}</Text>
          <Text style={styles.unit}>{shown.unit}</Text>
        </View>
        <RoundButton
          icon="plus"
          label={t.walk.increase}
          enabled={canMore}
          onPress={() => step(1)}
        />
      </View>

      <View style={styles.from}>
        <SymbolView name="location.fill" size={20} tintColor={m3.onLight} />
        <Text style={styles.fromText}>
          {t.walk.startFrom}
          {LANG === "he" ? "" : " "}
          <Text style={styles.fromStrong}>{t.walk.yourLocation}</Text>
        </Text>
      </View>

      <Pressable
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.replace({
            pathname: "/route",
            params: { walk: walkParam({ unit, value }) },
          });
        }}
        accessibilityRole="button"
        android_ripple={{ color: "rgba(88, 69, 55, 0.16)" }}
        style={styles.go}
      >
        <SymbolView name="figure.walk" size={26} tintColor={m3.onAction} />
        <Text style={styles.goText}>{t.walk.findRoute}</Text>
      </Pressable>

      {area ? (
        <View style={styles.area}>
          <Text style={styles.areaTitle} accessibilityRole="header">
            {area.title}
          </Text>
          <Text style={styles.areaBody}>{area.body}</Text>
          {area.items.map((item) => (
            <View key={item.key} style={styles.areaItem}>
              <View style={styles.areaRow}>
                <Text style={styles.areaName}>{item.title}</Text>
                <Text style={styles.areaCount}>{item.progress}</Text>
              </View>
              <Text style={styles.areaBody}>{item.body}</Text>
              <View
                style={styles.areaTrack}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={`${item.title}: ${item.progress}`}
                accessibilityValue={{ min: 0, max: item.goal, now: item.done }}
              >
                <View
                  style={[
                    styles.areaBar,
                    { width: `${(item.done / item.goal) * 100}%` },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function RoundButton({
  icon,
  label,
  enabled,
  onPress,
}: {
  icon: SFSymbol;
  label: string;
  enabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      android_ripple={{ borderless: true, radius: 28 }}
      style={[styles.round, !enabled && styles.disabled]}
    >
      <SymbolView name={icon} size={24} tintColor={m3.onPaneAccent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: m3.pane,
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 22,
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  titles: { flex: 1, gap: 4 },
  title: {
    color: m3.onPaneAccent,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "500",
    textAlign: "left",
  },
  subtitle: { color: m3.onPaneMuted, fontSize: 16, textAlign: "left" },
  close: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  group: { flexDirection: "row", gap: 2 },
  segment: {
    flex: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    overflow: "hidden",
  },
  segmentText: { fontSize: 14, fontWeight: "600" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  round: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: m3.paneRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.38 },
  value: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  number: { color: m3.onPane, fontSize: 45, fontWeight: "500" },
  unit: { color: m3.onPaneMuted, fontSize: 20 },
  // The start: a light field, brown words.
  from: {
    minHeight: 56,
    borderRadius: shape.full,
    backgroundColor: m3.light,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  fromText: {
    flex: 1,
    color: m3.onLightMuted,
    fontSize: 16,
    textAlign: "left",
  },
  fromStrong: { color: m3.onLight, fontWeight: "600" },
  // M3 Expressive's large filled button.
  go: {
    height: 72,
    borderRadius: shape.full,
    backgroundColor: m3.action,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    overflow: "hidden",
  },
  goText: { color: m3.onAction, fontSize: 20, fontWeight: "600" },
  // An area already mapped. "left" is the start side in right-to-left.
  area: { gap: 10 },
  areaTitle: {
    color: m3.onPaneAccent,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "left",
  },
  areaBody: { color: m3.onPaneMuted, fontSize: 14, textAlign: "left" },
  areaItem: { gap: 4 },
  areaRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  areaName: {
    flex: 1,
    color: m3.onPane,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "left",
  },
  areaCount: { color: m3.onPaneMuted, fontSize: 14 },
  areaTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: m3.paneRaised,
    overflow: "hidden",
  },
  areaBar: { height: 6, borderRadius: 3, backgroundColor: m3.onPaneAccent },
});
