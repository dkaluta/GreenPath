import type { Award } from "@shared/schemas/points";
import { useEffect, useState } from "react";
import { t } from "../../lib/i18n";
import { useMediaQuery } from "../../lib/useMediaQuery";
import { rankFor } from "../collection/progress";
import { fill, formatNumber, plural } from "../walks/format";
import styles from "./Score.module.css";
import { awardSteps, type Step } from "./steps";

/** How long each line waits for the one before it. */
const STEP_MS = 550;

function label({ key }: Step) {
  if (key === "rare") return t.points.rare;
  if (key === "box") return t.points.box;
  if (key === "story") return t.points.boxStory;
  return t.points.parts[key];
}

function amount({ key, adds }: Step) {
  if (key === "rare") return "×2";
  return adds === null ? "" : `+${formatNumber(adds)}`;
}

/**
 * What a check was worth, on the thanks card: the base first, then each
 * bonus on its own line, with the sum growing under them, and last how far
 * the person's tree is from its next stage. Nobody sees any of it before
 * checking, so this is where the surprise is. All at once for people who
 * ask for less motion; screen readers hear the sum once, at the end.
 */
export function Score({ award }: { award: Award }) {
  const steps = awardSteps(award);
  const still = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [reached, setReached] = useState(1);
  const shown = still ? steps.length : Math.min(reached, steps.length);
  const done = shown >= steps.length;

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setReached((n) => n + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [done, shown]);

  if (award.blocked)
    return <p className={styles.blocked}>{t.points.blocked[award.blocked]}</p>;

  const rank = rankFor(award.total);
  const sum = fill(t.points.now, {
    count: formatNumber(steps[shown - 1]?.sum ?? 0),
  });

  return (
    <div className={styles.score}>
      <ul className={styles.steps}>
        {steps.map((step, i) => (
          // Every line keeps its place, so the card does not grow.
          <li key={step.key} className={i < shown ? styles.in : styles.waiting}>
            <span>{label(step)}</span>
            <span className={styles.amount} dir="ltr">
              {amount(step)}
            </span>
          </li>
        ))}
      </ul>
      <p className={styles.sum} aria-hidden="true">
        {sum}
      </p>
      <p role="status" className={styles.spoken}>
        {done ? sum : null}
      </p>
      <div className={styles.stage}>
        <progress
          className={styles.bar}
          max={1}
          value={
            done
              ? rank.progress
              : Math.min(
                  rank.progress,
                  rankFor(award.total - award.points).progress,
                )
          }
          aria-label={plural(t.progress.points, award.total)}
        />
        <p>
          {rank.next
            ? fill(plural(t.points.toNext, rank.next.checks), {
                rank: t.progress.ranks[rank.next.key],
              })
            : t.progress.top}
        </p>
      </div>
    </div>
  );
}
