import { rankFor } from "@client/features/collection/progress";
import { awardSteps, type Step } from "@client/features/points/steps";
import type { Award } from "@shared/schemas/points";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { fill, t } from "@/lib/i18n";
import { formatNumber, plural } from "@/lib/numbers";
import { Text } from "@/theme/type";

/** How long each line waits for the one before it. */
const STEP_MS = 550;

/** The card's colours: brown with yellow on it, a rare tree's the reverse. */
export type CardColors = { mark: string; onMark: string; words: string };

function label({ key }: Step) {
  if (key === "rare") return t.points.rare;
  if (key === "box") return t.points.box;
  return t.points.parts[key];
}

function amount({ key, adds }: Step) {
  if (key === "rare") return "×2";
  return adds === null ? "" : `+${formatNumber(adds)}`;
}

/**
 * What a check was worth, on the thanks card: the web's
 * client/features/points/Score.tsx. The base first, then each bonus on its
 * own line, with the sum growing under them, and last how far the person's
 * tree is from its next stage. Nobody sees any of it before checking, so
 * this is where the surprise is. All at once under Reduce Motion; VoiceOver
 * hears the sum once, at the end.
 */
export function Score({
  award,
  colors,
  compact = false,
}: {
  award: Award;
  colors: CardColors;
  /** On a short screen: closer set. */
  compact?: boolean;
}) {
  const steps = awardSteps(award);
  const still = useReducedMotion();
  const [reached, setReached] = useState(1);
  const shown = still ? steps.length : Math.min(reached, steps.length);
  const done = shown >= steps.length;

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setReached((n) => n + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [done, shown]);

  const rank = rankFor(award.total);
  const before = Math.min(
    rank.progress,
    rankFor(award.total - award.points).progress,
  );
  const progress = useSharedValue(still ? rank.progress : before);
  useEffect(() => {
    progress.value = still
      ? rank.progress
      : withTiming(done ? rank.progress : before, { duration: 600 });
  }, [progress, still, done, rank.progress, before]);
  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const ink = { color: colors.words };
  if (award.blocked)
    return (
      <Text style={[styles.blocked, ink]}>
        {t.points.blocked[award.blocked]}
      </Text>
    );

  const sum = fill(t.points.now, {
    count: formatNumber(steps[shown - 1]?.sum ?? 0),
  });
  return (
    <View style={styles.score}>
      <View style={{ marginTop: compact ? 8 : 12 }}>
        {steps.map((step, i) =>
          i < shown ? (
            <Animated.View
              key={step.key}
              entering={still ? undefined : FadeInDown.duration(220)}
              accessible
              style={styles.step}
            >
              <Text style={[styles.stepText, ink]}>{label(step)}</Text>
              <Text style={[styles.stepText, styles.amount, ink]}>
                {amount(step)}
              </Text>
            </Animated.View>
          ) : (
            // Every line keeps its place, so the card does not grow.
            <View
              key={`${step.key}-waiting`}
              style={[styles.step, styles.waiting]}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
            >
              <Text style={styles.stepText}>{label(step)}</Text>
            </View>
          ),
        )}
      </View>
      <Plate colors={colors} live={done}>
        {sum}
      </Plate>
      <View style={styles.stage}>
        <View
          style={styles.track}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={plural(t.progress.points, award.total)}
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(rank.progress * 100),
          }}
        >
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colors.words, opacity: 0.25 },
            ]}
          />
          <Animated.View
            style={[styles.bar, { backgroundColor: colors.mark }, bar]}
          />
        </View>
        <Text style={[styles.next, ink]}>
          {rank.next
            ? fill(plural(t.points.toNext, rank.next.checks), {
                rank: t.progress.ranks[rank.next.key],
              })
            : t.progress.top}
        </Text>
      </View>
    </View>
  );
}

/** The points on a small plate (Figma 1860:2421). */
export function Plate({
  colors,
  live = false,
  children,
}: {
  colors: CardColors;
  /** Read out: the sum, once it is whole. */
  live?: boolean;
  children: string;
}) {
  return (
    <View
      style={[styles.plate, { backgroundColor: colors.mark }]}
      accessible
      accessibilityLiveRegion={live ? "polite" : "none"}
    >
      <Text style={[styles.plateText, { color: colors.onMark }]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  score: { alignSelf: "stretch" },
  step: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  waiting: { opacity: 0 },
  stepText: { flexShrink: 1, fontSize: 16, lineHeight: 24, textAlign: "left" },
  amount: {
    flexShrink: 0,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    writingDirection: "ltr",
  },
  plate: {
    alignSelf: "center",
    marginTop: 10,
    paddingHorizontal: 20,
    paddingVertical: 7,
    borderRadius: 8,
    borderCurve: "continuous",
  },
  plateText: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  stage: { marginTop: 14, gap: 6 },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  bar: { height: 6, borderRadius: 3 },
  next: { fontSize: 14, lineHeight: 18, textAlign: "center" },
  blocked: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 20,
    textAlign: "center",
  },
});
