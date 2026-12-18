import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/theme/type";
import { GlassButton } from "@/components/GlassButton";
import { fill, LANG, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { colors } from "@/theme/colors";

const twoDigits = new Intl.NumberFormat(LANG, { minimumIntegerDigits: 2 });
const percent = new Intl.NumberFormat(LANG, {
  style: "percent",
  maximumFractionDigits: 0,
});

/** "14:32", in the language's digits, without leaning on Hermes's dates. */
function formatClock(date: Date) {
  return `${twoDigits.format(date.getHours())}:${twoDigits.format(date.getMinutes())}`;
}

/** The clock time, rendered again each minute so the arrival stays right when standing still. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * The card at the bottom of navigation, as Apple Maps lays it out: when
 * you get there, the minutes and the distance left, each a big number
 * over a small word; a bar of how much of the walk is behind you and the
 * shade ahead; and the red button that ends the walk. On arriving, the
 * numbers give way to "you've arrived".
 */
export function WalkPanel({
  seconds,
  remaining,
  total,
  shade,
  arrived,
  loop,
  moment,
  onFinish,
  onReport,
}: {
  /** Walking time left. */
  seconds: number;
  /** Metres left, and of the whole route. */
  remaining: number;
  total: number;
  /** Share of the way ahead in shade, 0 to 1. */
  shade: number;
  arrived: boolean;
  /** A loop arrives back at its start. */
  loop: boolean;
  /** A small line under the numbers: "100 m to the next tree". */
  moment?: string | null;
  onFinish: () => void;
  /** Tell about a tree here: photograph it (the report-a-tree screen). */
  onReport?: () => void;
}) {
  const now = useNow();

  if (arrived) {
    return (
      <View style={styles.row}>
        <SymbolView
          name="checkmark.circle.fill"
          size={34}
          tintColor={colors.leaf}
          style={styles.arrivedIcon}
        />
        <Text style={styles.arrived} accessibilityRole="header">
          {loop ? t.directions.arriveLoop : t.directions.arrive}
        </Text>
        <GlassButton label={t.actions.finish} onPress={onFinish} />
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
        <View style={styles.buttons}>
          {onReport ? (
            <GlassButton
              icon="camera.fill"
              label={t.actions.report}
              onPress={onReport}
            />
          ) : null}
          <GlassButton
            tone="danger"
            label={t.actions.finish}
            onPress={onFinish}
          />
        </View>
      </View>

      {moment ? (
        <Text style={styles.moment} accessibilityLiveRegion="polite">
          {moment}
        </Text>
      ) : null}

      <View style={styles.progressRow}>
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
          <View style={[styles.bar, { width: `${walked * 100}%` }]} />
        </View>
        <View style={styles.shade}>
          <SymbolView
            name="tree.fill"
            size={14}
            tintColor={colors.leaf}
            style={styles.shadeIcon}
          />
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
  buttons: { gap: 8 },
  panel: { gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  stats: { flex: 1, flexDirection: "row", gap: 4 },
  stat: { flex: 1, alignItems: "center", gap: 0 },
  value: {
    color: colors.label,
    fontSize: 26,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  label: { color: colors.secondaryLabel, fontSize: 13, fontWeight: "500" },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.fill,
    overflow: "hidden",
  },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.leaf },
  shade: { flexDirection: "row", alignItems: "center", gap: 4 },
  shadeIcon: { width: 16, height: 16 },
  shadeText: { color: colors.secondaryLabel, fontSize: 13, fontWeight: "600" },
  // "left" is the start side: React Native swaps it in right-to-left.
  moment: {
    color: colors.label,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "left",
  },
  arrivedIcon: { width: 36, height: 36 },
  arrived: {
    flex: 1,
    color: colors.label,
    fontSize: 24,
    fontWeight: "700",
    textAlign: "left",
  },
});
