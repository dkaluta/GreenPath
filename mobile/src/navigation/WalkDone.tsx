import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { BrandGlass } from "@/components/Brand";
import { GlassButton } from "@/components/GlassButton";
import { fill, LANG, t } from "@/lib/i18n";
import { words } from "@/lib/words";
import { glassPalette, radii } from "@/theme/colors";
import { Text } from "@/theme/type";
import {
  shadeReportLines,
  type ShadeReport,
} from "@client/features/walks/shadeWords";

/** What a walk came to, from when it started until "finish". */
export type WalkResult = {
  /** Metres walked along the route. */
  meters: number;
  /** Minutes on the way. */
  minutes: number;
  /** Trees photographed on the way. */
  trees: number;
  /** The shade of the walk taken, beside the planned route's. */
  shade?: ShadeReport;
};

const plain = new Intl.NumberFormat(LANG);
const percent = new Intl.NumberFormat(LANG, {
  style: "percent",
  maximumFractionDigits: 0,
});

/**
 * The end of a walk, as the web's (client/pages/summary/SummaryPage.tsx):
 * a small brown card over the map rather than a screen of its own. A walk
 * can end anywhere, so it says the walk is over, not that they arrived:
 * the distance and time walked, the trees photographed, back to the map,
 * or on to the garden.
 */
export function WalkDone({
  result,
  style,
}: {
  result: WalkResult;
  style: object;
}) {
  const distance = words.formatWalkValue("meters", Math.round(result.meters));
  const minutes = words.formatWalkValue(
    "minutes",
    Math.max(1, Math.round(result.minutes)),
  );
  const trees = result.trees
    ? fill(result.trees === 1 ? t.summary.trees.one : t.summary.trees.other, {
        count: plain.format(result.trees),
      })
    : t.summary.noTrees;

  // The walk's own shade, as the web's summary: the share walked, then the
  // plan's and how much of the walk was measured.
  const shade = result.shade;
  const shadeLines = shade ? shadeReportLines(LANG, t, shade) : [];

  function leave(then?: "/collection") {
    void Haptics.selectionAsync();
    router.dismissAll();
    if (then) router.push(then);
  }

  return (
    <BrandGlass style={[styles.card, style]} accessibilityLiveRegion="polite">
      <Text style={styles.title} accessibilityRole="header">
        {t.summary.title}
      </Text>
      <View style={styles.stats}>
        <Stat value={distance.number} label={distance.unit} />
        <Stat value={minutes.number} label={minutes.unit} />
        {shade ? (
          <Stat
            value={shade.walked === null ? "–" : percent.format(shade.walked)}
            label={t.summary.shade}
          />
        ) : (
          <Stat
            value={plain.format(result.trees)}
            label={t.summary.treesUnit}
          />
        )}
      </View>
      {shadeLines.map((line) => (
        <Text key={line} style={styles.shadeLine}>
          {line}
        </Text>
      ))}
      <Text style={styles.trees}>{trees}</Text>
      <GlassButton
        tone="sun"
        label={t.actions.backToMap}
        onPress={() => leave()}
      />
      <GlassButton
        label={t.summary.toCollection}
        onPress={() => leave("/collection")}
      />
    </BrandGlass>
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
  card: {
    position: "absolute",
    borderRadius: radii.floating,
    borderCurve: "continuous",
    padding: 18,
    gap: 12,
  },
  // The Figma's title on its brown: 30 pt, its yellow.
  title: {
    color: glassPalette.tint,
    fontSize: 30,
    fontWeight: "500",
    textAlign: "left",
  },
  stats: {
    flexDirection: "row",
    paddingVertical: 8,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: "rgba(245, 245, 245, 0.1)",
  },
  stat: { flex: 1, alignItems: "center" },
  value: {
    color: glassPalette.text,
    fontSize: 24,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  label: { color: glassPalette.text, opacity: 0.7, fontSize: 13 },
  trees: { color: glassPalette.text, fontSize: 17, textAlign: "left" },
  shadeLine: {
    color: glassPalette.text,
    opacity: 0.7,
    fontSize: 14,
    textAlign: "left",
  },
});
