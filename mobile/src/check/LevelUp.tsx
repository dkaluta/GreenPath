import stage1 from "@client/features/collection/growth/stage-1.json";
import stage2 from "@client/features/collection/growth/stage-2.json";
import stage3 from "@client/features/collection/growth/stage-3.json";
import stage4 from "@client/features/collection/growth/stage-4.json";
import stage5 from "@client/features/collection/growth/stage-5.json";
import { RANKS, rankFor } from "@client/features/collection/progress";
import type { TreeMesh } from "@client/features/collection/turningTree";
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
import { TurningTree } from "./TurningTree";

// Made by scripts/growing-tree.ts. Metro bundles pictures only through
// require().
/* eslint-disable @typescript-eslint/no-require-imports */
const STAGES: { tree: TreeMesh; arc: ImageRequireSource }[] = [
  {
    tree: stage1,
    arc: require("../../assets/growth/arc-1.png") as ImageRequireSource,
  },
  {
    tree: stage2,
    arc: require("../../assets/growth/arc-2.png") as ImageRequireSource,
  },
  {
    tree: stage3,
    arc: require("../../assets/growth/arc-3.png") as ImageRequireSource,
  },
  {
    tree: stage4,
    arc: require("../../assets/growth/arc-4.png") as ImageRequireSource,
  },
  {
    tree: stage5,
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
  const compact = height < 640;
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
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
      >
        <Gap full={123} least={insets.top + 12} />
        <Ring level={rank.level} side={Math.min(230, height * 0.27)} />
        <Gap full={42} />
        <View style={styles.stage}>
          <Text style={styles.stageText}>
            {fill(t.levelUp.stage, {
              level: formatNumber(rank.level),
              total: formatNumber(total),
            })}
          </Text>
        </View>
        <Gap full={29} />
        <Text style={styles.title} accessibilityRole="header">
          {t.levelUp.title}
        </Text>
        <Text style={styles.now}>
          {before}
          <Text style={styles.medium}>{name}</Text>
          {after}
        </Text>

        <Gap full={42} />
        <View style={styles.columns}>
          <Figure
            value={rank.next?.checks ?? points}
            label={
              rank.next
                ? plural(t.levelUp.toNext, rank.next.checks)
                : t.levelUp.total
            }
          />
          <Figure value={trees} label={plural(t.levelUp.added, trees)} />
        </View>
        <Gap full={53} least={4} />
      </ScrollView>

      <View
        style={[
          styles.actions,
          { paddingBottom: Math.max(compact ? 10 : 27, insets.bottom) },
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

/**
 * A gap, `full` on the Figma's phone. The height left over is shared among
 * them by what each has over its `least`, so a taller or shorter phone keeps
 * the same balance.
 */
function Gap({ full, least = 10 }: { full: number; least?: number }) {
  return (
    // Yoga adds the share to minHeight, and leaves out flexBasis.
    <View style={{ flexGrow: full - least, minHeight: least }} />
  );
}

/** A number over what it counts, read out as one. */
function Figure({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.column} accessible>
      <Text style={styles.number}>{formatNumber(value)}</Text>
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
      <TurningTree
        mesh={stage.tree}
        color={paneColors.brown}
        still={still}
        style={{
          position: "absolute",
          top: (side - tree) / 2,
          left: (side - tree) / 2,
          width: tree,
          height: tree,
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

/**
 * The Figma's 31 for its 34px type. iPhones cut a letter to its line, so the
 * line is 38, and the 7 more come off the margins.
 */
const BIG_LINE = { lineHeight: 38, marginVertical: -3.5 };

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paneColors.sky },
  content: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 18,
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
    color: paneColors.ink,
    fontSize: 34,
    ...BIG_LINE,
    fontWeight: "500",
    textAlign: "center",
  },
  now: {
    marginTop: 4,
    color: paneColors.ink,
    fontSize: 18,
    lineHeight: 20,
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
  column: { flex: 1, maxWidth: 166, alignItems: "center", gap: 5 },
  number: {
    color: paneColors.ink,
    fontSize: 34,
    ...BIG_LINE,
    fontWeight: "500",
  },
  line: {
    color: paneColors.ink,
    fontSize: 18,
    lineHeight: 20,
    textAlign: "center",
    // Android cuts the last line's g and p to the line: room for them, which
    // takes none from the layout.
    paddingBottom: 4,
    marginBottom: -4,
  },
  why: {
    alignSelf: "center",
    marginBottom: 10,
    maxWidth: 250,
    color: paneColors.ink,
    fontSize: 14,
    lineHeight: 16,
    textAlign: "center",
  },
  actions: { gap: 6, paddingTop: 12, paddingHorizontal: 18 },
});
