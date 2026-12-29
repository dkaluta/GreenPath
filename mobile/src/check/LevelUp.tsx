import { RANKS, rankFor } from "@client/features/collection/progress";
import { StatusBar } from "expo-status-bar";
import {
  Image,
  ScrollView,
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
 * "עלית שלב!" (Figma 1762:30416 to 1762:30531), the web's LevelUpPage: the
 * tree just checked moved the person up a stage of growth. The stage's tree
 * turning inside a ring filled a fifth for each stage, what the tree is now,
 * how many trees they have checked, their points, and how far the next stage
 * is. The first two stages and the last three are laid out a little
 * differently, as the Figma has them.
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
  const early = rank.level <= 2;
  // In the middle of a sentence, so in small letters.
  const name = t.progress.ranks[rank.key].toLocaleLowerCase(LANG);
  const [before = "", after = ""] = (
    rank.level === 1 ? t.levelUp.first : t.levelUp.now
  ).split("{rank}");
  const checked = fill(plural(t.levelUp.checked, trees), {
    points: formatNumber(points),
  });
  const toNext = rank.next
    ? plural(t.levelUp.toNext, rank.next.checks)
    : t.progress.top;
  const why = <Text style={styles.why}>{t.levelUp.why}</Text>;
  const next = <Text style={[styles.line, styles.medium]}>{toNext}</Text>;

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
            styles.box,
            compact
              ? { marginVertical: 12, paddingVertical: 10 }
              : { marginTop: 22, marginBottom: 24, minHeight: 81 },
          ]}
        >
          <Text style={[styles.line, !early && styles.medium]}>{checked}</Text>
          {early ? next : why}
        </View>
        {early ? why : next}
      </ScrollView>

      <View
        style={[
          styles.actions,
          { paddingBottom: Math.max(compact ? 10 : 28, insets.bottom) },
        ]}
      >
        <PaneButton
          label={t.summary.toCollection}
          height={compact ? 48 : 54}
          onPress={onGarden}
        />
        <QuietButton label={t.actions.backToMap} onPress={onBack} />
      </View>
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
  box: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: paneColors.ink,
    borderRadius: 14,
    borderCurve: "continuous",
  },
  line: {
    color: paneColors.ink,
    fontSize: 18,
    lineHeight: 21,
    textAlign: "center",
  },
  why: {
    maxWidth: 264,
    color: paneColors.ink,
    fontSize: 14,
    lineHeight: 17,
    textAlign: "center",
  },
  actions: { gap: 6, paddingTop: 12, paddingHorizontal: 18 },
});
