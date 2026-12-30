import { Link, Navigate, useLocation } from "react-router";
import { GrowingTree } from "../../features/collection/GrowingTree";
import { RANKS, rankFor } from "../../features/collection/progress";
import { afterCheck } from "../../features/routes/keptRoute";
import { fill, formatNumber, plural } from "../../features/walks/format";
import { LANG } from "../../lib/config";
import { t } from "../../lib/i18n";
import styles from "./LevelUpPage.module.css";

/** Splits a line around its rank, which the Figma sets in medium. */
function withRank(line: string, rank: string) {
  const [before = "", after = ""] = line.split("{rank}");
  return (
    <>
      {before}
      <strong>{rank}</strong>
      {after}
    </>
  );
}

/** What the thanks card passes on: their trees and points now. */
export type LevelUpState = { trees: number; points: number };

/**
 * Figma 1762:30416 to 1762:30531, "עלית שלב!": the tree just checked moved
 * the person up a stage of growth. The stage's tree turning inside a ring
 * filled a fifth for each stage, what the tree is now, then two numbers side
 * by side: the checks to the next stage and the trees added (1959:2600).
 *
 *   navigate("/navigate/level", { state: { trees: 15, points: 210 } })
 */
export default function LevelUpPage() {
  const state = useLocation().state as Partial<LevelUpState> | null;
  const back = afterCheck();
  if (!state?.trees || !state.points) return <Navigate to={back} replace />;

  const rank = rankFor(state.points);
  const total = RANKS.length;
  // In the middle of a sentence, so in small letters.
  const name = t.progress.ranks[rank.key].toLocaleLowerCase(LANG);
  const r = 108.5;
  const length = 2 * Math.PI * r;

  return (
    <main className={styles.page} aria-labelledby="level-title">
      <div className={styles.ring}>
        <svg viewBox="0 0 230 230" className={styles.track} aria-hidden="true">
          <circle cx="115" cy="115" r={r} />
          <circle
            className={styles.arc}
            cx="115"
            cy="115"
            r={r}
            strokeDasharray={length}
            strokeDashoffset={length * (1 - rank.level / total)}
          />
        </svg>
        <GrowingTree level={rank.level} className={styles.tree} />
      </div>

      <p className={styles.stage}>
        {fill(t.levelUp.stage, {
          level: formatNumber(rank.level),
          total: formatNumber(total),
        })}
      </p>
      <h1 id="level-title" className={styles.title}>
        {t.levelUp.title}
      </h1>
      <p className={styles.now}>
        {withRank(rank.level === 1 ? t.levelUp.first : t.levelUp.now, name)}
      </p>

      <dl className={styles.stats}>
        {rank.next ? (
          <div>
            <dt>{plural(t.levelUp.toNext, rank.next.checks)}</dt>
            <dd>{formatNumber(rank.next.checks)}</dd>
          </div>
        ) : null}
        <div>
          <dt>{plural(t.levelUp.added, state.trees)}</dt>
          <dd>{formatNumber(state.trees)}</dd>
        </div>
      </dl>
      {rank.next ? null : <p className={styles.top}>{t.progress.top}</p>}

      <p className={styles.why}>{t.levelUp.why}</p>

      <div className={styles.actions}>
        <Link to="/garden" className={styles.primary}>
          {t.summary.toCollection}
        </Link>
        <Link to={back} replace className={styles.quiet}>
          {t.actions.backToMap}
          <span aria-hidden="true"> &gt;</span>
        </Link>
      </div>
    </main>
  );
}
