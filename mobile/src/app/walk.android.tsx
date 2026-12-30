import { WALK_LIMITS, type WalkUnit } from "@shared/schemas/route";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useEffect, useState } from "react";
import {
  keepWalkChoices,
  readWalkChoices,
} from "@client/features/routes/walkChoices";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/theme/type";
import { t } from "@/lib/i18n";
import { walkParam } from "@/lib/params";
import { useAreaChallenges } from "@/routes/useAreaChallenges";
import { words } from "@/lib/words";
import { m3, shape } from "@/android/m3";
import { skyPalette as sky } from "@/theme/colors";

/** Time or distance, as Figma 4178 offers them. */
const UNITS: WalkUnit[] = ["minutes", "meters"];

/**
 * Walk setup on Android as the web draws it (client/features/routes/
 * WalkSetup.tsx; Figma 4178, full flow, and שפה גרפית 1482:4618), made
 * M3 Expressive, in the sheet the stack presents (formSheet): one sky
 * pane, "אורך ההליכה" in brown; time or distance as a connected button
 * group in the title's row (the unchosen one on the light field, the
 * chosen one full round in sage); the length large and brown between brown keys with the yellow
 * chevrons (‹ less, › more, mirrored in right to left as the web's are);
 * the accessible-route switch (hills=gentle) and where it starts as
 * outlined cards; and a large filled brown button with yellow words. The
 * limits are the web's.
 */
export default function WalkSetup() {
  const insets = useSafeAreaInsets();
  // As they left it, each unit with its own length.
  const [kept] = useState(readWalkChoices);
  const [unit, setUnit] = useState(kept.unit);
  const [values, setValues] = useState(kept.values);
  const [stepFree, setStepFree] = useState(kept.stepFree);
  useEffect(
    () => keepWalkChoices({ unit, values, stepFree }),
    [unit, values, stepFree],
  );
  const value = values[unit];
  const toggleStepFree = (on: boolean) => {
    void Haptics.selectionAsync();
    setStepFree(on);
  };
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
    setValues({ ...values, [unit]: next });
  };

  return (
    // Scrolls when a large font scale makes it taller than the sheet.
    <ScrollView
      style={styles.sheet}
      contentContainerStyle={[
        styles.screen,
        { paddingBottom: insets.bottom + 16 },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text style={styles.title} accessibilityRole="header">
            {t.walk.length}
          </Text>
        </View>
        <View style={styles.group} accessibilityRole="radiogroup">
          {UNITS.map((u, i) => {
            const chosen = u === unit;
            const first = i === 0;
            const last = i === UNITS.length - 1;
            return (
              <Pressable
                key={u}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setUnit(u);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                android_ripple={{ color: "rgba(88, 69, 51, 0.12)" }}
                style={[
                  styles.segment,
                  chosen
                    ? { backgroundColor: sky.chosen, borderRadius: shape.full }
                    : {
                        backgroundColor: sky.field,
                        borderTopStartRadius: first ? shape.full : 8,
                        borderBottomStartRadius: first ? shape.full : 8,
                        borderTopEndRadius: last ? shape.full : 8,
                        borderBottomEndRadius: last ? shape.full : 8,
                      },
                ]}
              >
                <Text style={[styles.segmentText, { color: sky.ink }]}>
                  {t.walk.units[u]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t.map.sheetClose}
          android_ripple={{ borderless: true, radius: 24 }}
          style={styles.close}
        >
          <SymbolView name="xmark" size={24} tintColor={sky.ink} />
        </Pressable>
      </View>

      <View style={styles.stepper}>
        <RoundButton
          icon="chevron.backward"
          label={t.walk.decrease}
          enabled={canLess}
          onPress={() => step(-1)}
        />
        <View style={styles.value} accessible accessibilityLiveRegion="polite">
          <Text style={styles.number}>{shown.number}</Text>
          <Text style={styles.unit}>{shown.unit}</Text>
        </View>
        <RoundButton
          icon="chevron.forward"
          label={t.walk.increase}
          enabled={canMore}
          onPress={() => step(1)}
        />
      </View>

      {/* Figma 4178's "מסלול נגיש": no stairs or steep climbs. */}
      <Pressable
        onPress={() => toggleStepFree(!stepFree)}
        accessibilityRole="switch"
        accessibilityState={{ checked: stepFree }}
        android_ripple={{ color: "rgba(88, 69, 51, 0.12)" }}
        style={styles.access}
      >
        <View style={styles.accessText}>
          <Text style={styles.accessTitle}>{t.walk.stepFree.title}</Text>
          <Text style={styles.accessBody}>{t.walk.stepFree.body}</Text>
        </View>
        <Switch
          value={stepFree}
          onValueChange={toggleStepFree}
          trackColor={{ false: sky.field, true: sky.leaf }}
          thumbColor={stepFree ? m3.light : sky.ink}
          importantForAccessibility="no"
        />
      </Pressable>

      <View style={styles.from}>
        <SymbolView name="location.fill" size={20} tintColor={sky.ink} />
        <View style={styles.fromTexts}>
          <Text style={styles.fromText}>{t.walk.startPoint}</Text>
          <Text style={[styles.fromText, styles.fromStrong]}>
            {t.walk.currentLocation}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.replace({
            pathname: "/route",
            params: {
              walk: walkParam({ unit, value }),
              ...(stepFree ? { hills: "gentle" } : {}),
            },
          });
        }}
        accessibilityRole="button"
        android_ripple={{ color: "rgba(241, 245, 141, 0.16)" }}
        style={styles.go}
      >
        <SymbolView name="figure.walk" size={26} tintColor={sky.onInk} />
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
    </ScrollView>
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
      android_ripple={{ color: "rgba(241, 245, 141, 0.16)" }}
      style={[styles.round, !enabled && styles.disabled]}
    >
      <SymbolView name={icon} size={24} tintColor={sky.onInk} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: m3.sky },
  screen: {
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 22,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  titles: { flex: 1, gap: 4 },
  title: {
    color: sky.ink,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "500",
    textAlign: "left",
  },
  close: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  group: { flexDirection: "row", gap: 2 },
  // Two segments in the title's row, as the web's 62 x 42, at 48dp.
  segment: {
    minWidth: 68,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    overflow: "hidden",
  },
  segmentText: { fontSize: 16, fontWeight: "500" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  // The web's brown keys: 75 x 66, corners 14.
  round: {
    width: 75,
    height: 66,
    borderRadius: 14,
    backgroundColor: sky.ink,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.38 },
  value: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  number: { color: sky.ink, fontSize: 45, fontWeight: "500" },
  unit: { color: sky.muted, fontSize: 20 },
  // The start: an outlined row, as the Figma's.
  from: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: sky.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  fromTexts: { flex: 1, paddingVertical: 8 },
  fromText: {
    color: sky.muted,
    fontSize: 16,
    textAlign: "left",
  },
  fromStrong: { color: sky.ink, fontWeight: "600" },
  // The accessible route: an outlined row with the switch at its end.
  access: {
    minHeight: 72,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: sky.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    overflow: "hidden",
  },
  accessText: { flex: 1, gap: 2 },
  accessTitle: {
    color: sky.ink,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "left",
  },
  accessBody: { color: sky.muted, fontSize: 14, textAlign: "left" },
  // M3 Expressive's large filled button.
  go: {
    height: 72,
    borderRadius: shape.full,
    backgroundColor: sky.ink,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    overflow: "hidden",
  },
  goText: { color: sky.onInk, fontSize: 20, fontWeight: "600" },
  // An area already mapped. "left" is the start side in right-to-left.
  area: { gap: 10 },
  areaTitle: {
    color: sky.ink,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "left",
  },
  areaBody: { color: sky.muted, fontSize: 14, textAlign: "left" },
  areaItem: { gap: 4 },
  areaRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  areaName: {
    flex: 1,
    color: sky.ink,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "left",
  },
  areaCount: { color: sky.muted, fontSize: 14 },
  areaTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: sky.field,
    overflow: "hidden",
  },
  areaBar: { height: 6, borderRadius: 3, backgroundColor: sky.leaf },
});
