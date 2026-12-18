import { Host, LinearWavyProgressIndicator } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/theme/type";
import { GlassButton } from "@/components/GlassButton";
import { fill, LANG, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { m3 } from "@/android/m3";

/*
 * Android's WalkPanel, on navigation's brown sheet: the arrival time and
 * what is left in big off-white numbers, a wavy progress bar (Material 3
 * Expressive) of the walk behind you with the shade ahead, and the red
 * button that ends the walk.
 */

const twoDigits = new Intl.NumberFormat(LANG, { minimumIntegerDigits: 2 });
const percent = new Intl.NumberFormat(LANG, {
  style: "percent",
  maximumFractionDigits: 0,
});

function formatClock(date: Date) {
  return `${twoDigits.format(date.getHours())}:${twoDigits.format(date.getMinutes())}`;
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function WalkPanel({
  seconds,
  remaining,
  total,
  shade,
  arrived,
  loop,
  moment,
  onFinish,
}: {
  seconds: number;
  remaining: number;
  total: number;
  shade: number;
  arrived: boolean;
  loop: boolean;
  /** A small line under the numbers: "100 m to the next tree". */
  moment?: string | null;
  onFinish: () => void;
}) {
  const now = useNow();

  if (arrived) {
    return (
      <View style={styles.row}>
        <SymbolView
          name="checkmark.circle.fill"
          size={34}
          tintColor={m3.onPaneAccent}
        />
        <Text style={styles.arrived} accessibilityRole="header">
          {loop ? t.directions.arriveLoop : t.directions.arrive}
        </Text>
        <GlassButton tone="sun" label={t.actions.finish} onPress={onFinish} />
      </View>
    );
  }

  const minutes = words.formatWalkValue(
    "minutes",
    Math.max(1, Math.round(seconds / 60)),
  );
  const distance = words.formatWalkValue(
    "meters",
    remaining < 1000 ? Math.round(remaining / 10) * 10 : remaining,
  );
  const walked =
    total > 0 ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0;

  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <View style={styles.stats}>
          <Stat
            value={formatClock(new Date(now + seconds * 1000))}
            label={t.screens.navigate.arrival}
          />
          <Stat value={minutes.number} label={minutes.unit} />
          <Stat value={distance.number} label={distance.unit} />
        </View>
        <GlassButton
          tone="danger"
          label={t.actions.finish}
          onPress={onFinish}
        />
      </View>
      {moment ? (
        <Text style={styles.moment} accessibilityLiveRegion="polite">
          {moment}
        </Text>
      ) : null}
      <View style={styles.row}>
        <View
          style={styles.track}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={fill(t.screens.navigate.walked, {
            percent: percent.format(walked),
          })}
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(walked * 100),
          }}
        >
          <Host matchContents={{ vertical: true }} style={styles.host}>
            <LinearWavyProgressIndicator
              progress={walked}
              color={m3.onPaneAccent}
              trackColor="rgba(245, 245, 245, 0.25)"
              modifiers={[fillMaxWidth()]}
            />
          </Host>
        </View>
        <View style={styles.shade}>
          <SymbolView name="tree.fill" size={16} tintColor={m3.onPaneAccent} />
          <Text style={styles.shadeText}>{words.formatShade(shade)}</Text>
        </View>
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View
      style={styles.stat}
      accessible
      accessibilityLabel={`${value} ${label}`}
    >
      <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  stats: { flex: 1, flexDirection: "row", gap: 4 },
  stat: { flex: 1, alignItems: "center" },
  value: {
    color: m3.onPane,
    fontSize: 26,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  label: { color: m3.onPaneMuted, fontSize: 13 },
  track: { flex: 1, justifyContent: "center" },
  host: { width: "100%" },
  shade: { flexDirection: "row", alignItems: "center", gap: 4 },
  shadeText: { color: m3.onPane, fontSize: 14, fontWeight: "600" },
  // "left" is the start side: React Native swaps it in right-to-left.
  moment: {
    color: m3.onPaneAccent,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "left",
  },
  arrived: {
    flex: 1,
    color: m3.onPaneAccent,
    fontSize: 24,
    fontWeight: "600",
    textAlign: "left",
  },
});
