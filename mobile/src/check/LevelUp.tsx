import { RANKS, rankFor } from "@client/features/collection/progress";
import { SITE_URL } from "@shared/app";
import { StatusBar } from "expo-status-bar";
import {
  Image,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageRequireSource,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fill, LANG, t } from "@/lib/i18n";
import { formatNumber, plural } from "@/lib/numbers";
import { paneColors } from "@/theme/colors";
import { Text } from "@/theme/type";
import { PaneButton, QuietButton } from "./PaneButton";

// Made by scripts/growing-tree.ts. Metro bundles pictures only through
// require().
/* eslint-disable @typescript-eslint/no-require-imports */
const STAGES = [
  {
    tree: require("../../assets/growth/tree-1.gif") as ImageRequireSource,
    still:
      require("../../assets/growth/tree-1-still.png") as ImageRequireSource,
    arc: require("../../assets/growth/arc-1.png") as ImageRequireSource,
  },
  {
    tree: require("../../assets/growth/tree-2.gif") as ImageRequireSource,
    still:
      require("../../assets/growth/tree-2-still.png") as ImageRequireSource,
    arc: require("../../assets/growth/arc-2.png") as ImageRequireSource,
  },
  {
    tree: require("../../assets/growth/tree-3.gif") as ImageRequireSource,
    still:
      require("../../assets/growth/tree-3-still.png") as ImageRequireSource,
    arc: require("../../assets/growth/arc-3.png") as ImageRequireSource,
  },
  {
    tree: require("../../assets/growth/tree-4.gif") as ImageRequireSource,
    still:
      require("../../assets/growth/tree-4-still.png") as ImageRequireSource,
    arc: require("../../assets/growth/arc-4.png") as ImageRequireSource,
  },
  {
    tree: require("../../assets/growth/tree-5.gif") as ImageRequireSource,
    still:
      require("../../assets/growth/tree-5-still.png") as ImageRequireSource,
    arc: require("../../assets/growth/arc-5.png") as ImageRequireSource,
  },
];
/* eslint-enable @typescript-eslint/no-require-imports */

/** Their trees and points, with the check that moved them up. */
export type Grown = { trees: number; points: number };

/**
 * "עלית שלב!" (in the Figma's full flow, 1762:27980), the web's LevelUpPage:
 * the tree just checked moved the person up a stage of growth. The stage's
 * tree turning inside a ring filled a fifth for each stage, what the tree is
 * now, the points to the next stage and the trees they have checked. At the
 * top, with no next stage, their points stand in for the first number.
 */
export function LevelUp({
  grown: { trees, points },
  onGarden,
  onBack,
}: {
  grown: Grown;
  onGarden: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 704;
  const rank = rankFor(points);
  const total = RANKS.length;
  // In the middle of a sentence, so in small letters.
  const name = t.progress.ranks[rank.key].toLocaleLowerCase(LANG);
  const [before = "", after = ""] = (
    rank.level === 1 ? t.levelUp.first : t.levelUp.now
  ).split("{rank}");
  const share = () =>
    // One message: Android's share sheet takes no separate link.
    void Share.share({
      message: `${fill(t.levelUp.shareText, { rank: name })} ${SITE_URL}`,
    });

  return (
    <View style={styles.page}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            // The Figma's 76 under the status bar, less on a short phone.
            paddingTop:
              insets.top + Math.min(76, Math.max(16, height * 0.14 - 72)),
          },
        ]}
        alwaysBounceVertical={false}
      >
        <Ring
          level={rank.level}
          side={Math.min(230, height * (compact ? 0.24 : 0.27))}
        />
        <View style={[styles.stage, { marginTop: compact ? 12 : 22 }]}>
          <Text style={styles.stageText}>
            {fill(t.levelUp.stage, {
              level: formatNumber(rank.level),
              total: formatNumber(total),
            })}
          </Text>
        </View>
        <Text
          style={[styles.title, compact && styles.titleCompact]}
          accessibilityRole="header"
        >
          {t.levelUp.title}
        </Text>
        <Text style={styles.now}>
          {before}
          <Text style={[styles.now, styles.medium]}>{name}</Text>
          {after}
        </Text>

        <View
          style={[
            styles.columns,
            { marginTop: compact ? 14 : 28, marginBottom: compact ? 8 : 24 },
          ]}
        >
          <Figure
            value={rank.next?.remaining ?? points}
            label={rank.next ? t.levelUp.toNext : t.levelUp.total}
            compact={compact}
          />
          <Figure
            value={trees}
            label={plural(t.levelUp.added, trees)}
            compact={compact}
          />
        </View>
      </ScrollView>

      <View
        style={[
          styles.actions,
          { paddingBottom: Math.max(compact ? 10 : 28, insets.bottom) },
        ]}
      >
        <Text style={styles.why}>{t.levelUp.why}</Text>
        <PaneButton
          label={t.summary.toCollection}
          height={compact ? 48 : 54}
          onPress={onGarden}
        />
        <View style={styles.columns}>
          <QuietButton
            label={t.levelUp.share}
            onPress={share}
            style={styles.column}
          />
          <QuietButton
            label={t.actions.backToMap}
            onPress={onBack}
            style={styles.column}
          />
        </View>
      </View>
    </View>
  );
}

/** A number over what it counts, read out as one. */
function Figure({
  value,
  label,
  compact,
}: {
  value: number;
  label: string;
  compact: boolean;
}) {
  return (
    <View style={styles.column} accessible>
      <Text style={[styles.number, compact && styles.numberCompact]}>
        {formatNumber(value)}
      </Text>
      <Text style={styles.line}>{label}</Text>
    </View>
  );
}

/** The stage's tree turning in a ring, a fifth of it for each stage. */
function Ring({ level, side }: { level: number; side: number }) {
  const still = useReducedMotion();
  const stage = STAGES[level - 1]!;
  const tree = side * 0.9;
  return (
    <View style={{ width: side, height: side }} accessible={false}>
      <View
        style={[
          StyleSheet.absoluteFill,
          styles.disc,
          { borderRadius: side / 2, borderWidth: (side * 11.5) / 230 },
        ]}
      />
      <Image
        source={still ? stage.still : stage.tree}
        fadeDuration={0}
        accessibilityIgnoresInvertColors
        style={{
          position: "absolute",
          top: (side - tree) / 2,
          left: (side - tree) / 2,
          width: tree,
          height: tree,
          // Its corners would cover the ring.
          borderRadius: tree / 2,
        }}
      />
      <Image
        source={stage.arc}
        fadeDuration={0}
        accessibilityIgnoresInvertColors
        style={{
          position: "absolute",
          width: side,
          height: side,
          tintColor: paneColors.brown,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paneColors.sky },
  content: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  disc: { backgroundColor: paneColors.disc, borderColor: paneColors.light },
  stage: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 8,
    borderCurve: "continuous",
    backgroundColor: paneColors.brown,
  },
  stageText: { color: paneColors.sun, fontSize: 18, lineHeight: 22 },
  title: {
    marginTop: 24,
    color: paneColors.ink,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "500",
    textAlign: "center",
  },
  titleCompact: { marginTop: 10, fontSize: 28, lineHeight: 32 },
  now: {
    color: paneColors.ink,
    fontSize: 18,
    lineHeight: 22,
    textAlign: "center",
  },
  medium: { fontWeight: "500" },
  // Two columns, as wide apart as the Figma's; the quiet buttons lie under
  // the numbers.
  columns: {
    alignSelf: "stretch",
    flexDirection: "row",
    justifyContent: "center",
  },
  column: { flex: 1, maxWidth: 166, alignItems: "center", gap: 6 },
  number: {
    color: paneColors.ink,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "500",
  },
  numberCompact: { fontSize: 28, lineHeight: 32 },
  line: {
    color: paneColors.ink,
    fontSize: 18,
    lineHeight: 21,
    textAlign: "center",
  },
  why: {
    alignSelf: "center",
    marginBottom: 10,
    maxWidth: 264,
    color: paneColors.ink,
    fontSize: 14,
    lineHeight: 17,
    textAlign: "center",
  },
  actions: { gap: 6, paddingTop: 12, paddingHorizontal: 18 },
});
